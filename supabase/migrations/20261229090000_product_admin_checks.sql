-- 管理者が、新しく公開した商品を確認し、気づいた点を生産者に伝える(Issue #466。FR-349〜FR-352、FR-136)。
-- 表示の誤りは、公開した直後に見つけるのが、いちばん被害が小さい。公開は止めず、管理者があとから確認する。
-- テキストの誤りや説明の不足は、公開停止(20261227150000_product_hides.sql)の理由にならないため、公開停止とは別に、
-- 公開したまま、気づいた点を伝える手段を持つ。修正するかどうかは、生産者が決める。
-- データを持つのは「商品と送料」である(SYS-035)。

-- 管理者が商品を確認した記録。行があれば、確認済みである。商品ごとに1件で、確認したあとに生産者が商品を変えても、消さない
-- (もう一度は、確認を求めない)。
-- 商品の表(products)に列を足さないのは、商品の行は、生産者と購入者が読めるためである。確認したことは、管理者の画面にだけ示す。
-- この表は、管理者だけが、下の関数で読む。書き込みは、下の2つの関数(確認する、気づいた点を伝える)だけが行う。
create table public.product_admin_checks (
  product_id uuid primary key references public.products (id),
  checked_by_admin_id uuid not null references public.admins (id),
  checked_at timestamptz not null default now()
);

alter table public.product_admin_checks enable row level security;
grant select on public.product_admin_checks to service_role;

-- 管理者が生産者に伝えた、気づいた点の記録。伝えたことと、終えたことの、1回ごと。
-- 操作した管理者は、メールアドレスではなく、管理者(ENT-025)の1件を指す(AUTH-036)。
-- body は、管理者が入れた内容である。長さは、Next.js のアプリの確かめ(src/modules/product/product-check.ts)と同じにする(SYS-017)。
-- product_name は、伝えたときの商品の名前である。通知を送り直しても同じ文面にするため、記録に残す(IF-105)。
-- notification_id は、この記録で送った通知(ENT-023)である。
-- closed_at と closed_by_admin_id は、管理者が「確認した」を押して終えた日時と、その管理者である。終えるまでは、空である。
-- 終えていない記録は、商品ごとに1件までにする(生産者の画面に示す内容を、1つにするため)。
-- 書き込みは、下の2つの関数(伝える、終える)だけが行う。
create table public.product_admin_notes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  producer_id uuid not null references public.producers (id),
  body text not null
    constraint product_admin_notes_body_check
      check (btrim(body) = body and char_length(body) between 1 and 500 and body !~ '\r'),
  product_name text not null,
  sent_by_admin_id uuid not null references public.admins (id),
  sent_at timestamptz not null default now(),
  notification_id uuid not null
    constraint product_admin_notes_notification_id_key unique
    references public.sent_notifications (id),
  closed_at timestamptz,
  closed_by_admin_id uuid references public.admins (id),
  constraint product_admin_notes_closed_check
    check ((closed_at is null) = (closed_by_admin_id is null))
);

create unique index product_admin_notes_open_key
  on public.product_admin_notes (product_id) where closed_at is null;

create index product_admin_notes_product_idx
  on public.product_admin_notes (product_id, sent_at desc);

create index product_admin_notes_producer_open_idx
  on public.product_admin_notes (producer_id) where closed_at is null;

alter table public.product_admin_notes enable row level security;
grant select on public.product_admin_notes to service_role;

-- 生産者は、自分の商品の、終えていない記録の、内容と日時を読める(生産者の画面に、内容を示すため)。
-- 操作した管理者と、終えた記録は、生産者に読ませない。管理者は、下の関数で読む。
grant select (id, product_id, producer_id, body, sent_at, closed_at) on public.product_admin_notes to authenticated;

create policy product_admin_notes_select_own on public.product_admin_notes
  for select
  to authenticated
  using (closed_at is null and producer_id = (select private.producer_current_producer_id()));

-- 送った通知(ENT-023)に、気づいた点を伝える通知を足す。宛先は、生産者である。中身(商品の名前、内容)は、通知の id で、上の記録から読む。
alter table public.sent_notifications
  drop constraint sent_notifications_kind_check,
  add constraint sent_notifications_kind_check
    check (kind in (
      'registration_confirmation', 'already_registered', 'password_reset', 'member_registration_refused',
      'second_factor_enrollment', 'second_factor_registered', 'second_factor_removed', 'producer_invitation',
      'producer_stripe_requirements', 'second_factor_all_removed', 'producer_page_hidden', 'producer_page_unhidden',
      'product_hidden', 'product_unhidden', 'product_admin_note'
    )),
  drop constraint sent_notifications_kind_recipient_check,
  add constraint sent_notifications_kind_recipient_check check (
    (kind in ('registration_confirmation', 'password_reset', 'second_factor_enrollment', 'producer_invitation')
      and recipient_link_id is not null)
    or (kind = 'already_registered' and recipient_member_id is not null)
    or (kind = 'member_registration_refused' and recipient_admin_id is not null)
    or (kind in ('second_factor_registered', 'second_factor_removed', 'second_factor_all_removed')
      and (recipient_member_id is not null or recipient_admin_id is not null))
    or (kind in (
        'producer_stripe_requirements', 'producer_page_hidden', 'producer_page_unhidden',
        'product_hidden', 'product_unhidden', 'product_admin_note'
      )
      and recipient_producer_id is not null)
  );

-- 気づいた点を伝える関数が返す値。notification_ids は、記録した通知の id である(ないときは空の並び)。
create type public.product_admin_note_result as (
  status text,
  notification_ids uuid[]
);

-- 管理者が、商品を確認済みにする。
-- Next.js のアプリが、リクエストごとの検証(AUTH-030)のあと、シークレットキーで呼ぶ(AUTH-041)。
-- (1) この画面が、ログインを終えた、外されていない管理者であることを確かめる(producer_lock_signed_in_admin)。
--     オーナーとスタッフの両方を通す。
-- (2) 確認できるのは、公開したことのある商品だけである。下書きは、購入者に見えたことがないため、確認しない。
-- (3) すでに確認済みのときは、何も変えない。続けて2回呼ばれても、記録は1件で、最初に確認した管理者と日時が残る。
-- 返す値: checked(確認済みにした)、already_checked(すでに確認済み)、not_found(記録にない商品)、
-- not_published(下書き)、rejected(この画面が、ログインを終えた管理者でない)。
-- 管理者だけの表を書くため、定義した者(postgres)の権限で動かす。
create function public.product_admin_check(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_product_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_status text;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return 'rejected';
  end if;

  select status into v_status
  from public.products
  where id = p_product_id
  for update;
  if not found then
    return 'not_found';
  end if;

  if v_status = 'draft' then
    return 'not_published';
  end if;

  insert into public.product_admin_checks (product_id, checked_by_admin_id)
  values (p_product_id, v_admin_id)
  on conflict (product_id) do nothing;
  if not found then
    return 'already_checked';
  end if;

  return 'checked';
end;
$$;

revoke execute on function public.product_admin_check(uuid, uuid, uuid) from public;
grant execute on function public.product_admin_check(uuid, uuid, uuid) to service_role;

-- 内容の形を確かめる。前後に空白がなく、1〜500文字で、CR を含まない(表の決まりと同じ)。
create function private.product_admin_note_body_is_valid(p_body text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_body is not null
    and btrim(p_body) = p_body
    and char_length(p_body) between 1 and 500
    and p_body !~ '\r';
$$;

revoke execute on function private.product_admin_note_body_is_valid(text) from public;

-- 管理者が、商品について気づいた点を、生産者に伝える。商品は、公開のまま変えない。
-- 呼び方と、(1) は、確認済みにする関数と同じである。
-- 記録、通知、確認済みの記録を、この関数1つで書く(SYS-022)。片方だけが書かれると、生産者の画面に内容が出ているのに
-- 通知が届かない、という状態になるためである。
-- (2) 内容の形を確かめる。
-- (3) 商品の行を押さえる。生産者の保存、管理者の公開停止と、同じ行を押さえ、同時に動いても、片方が終わるのを待たせる。
-- (4) 伝えられるのは、購入者に表示されている商品だけである。下書きと、生産者が非公開にした商品(not_published)、
--     管理者が公開停止にしている商品(hidden。公開停止の理由で伝えるため)、役割が外れた生産者の商品(removed)には、伝えない。
-- (5) 終えていない記録がある商品には、伝えない(already_open)。生産者の画面に示す内容を、1つにするためである。
--     続けて2回呼ばれても、記録と通知は1件だけになる。
-- (6) 通知と記録を作る。まだ確認済みでない商品は、確認済みにする(内容を見たうえで伝えているため)。
-- 返す値: status は sent(伝えた)、already_open、invalid_body(内容の形が違う)、not_found、not_published、hidden、removed、rejected。
create function public.product_admin_send_note(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_product_id uuid,
  p_body text
)
returns public.product_admin_note_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_product public.products%rowtype;
  v_notification_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return row('rejected', '{}')::public.product_admin_note_result;
  end if;

  if not private.product_admin_note_body_is_valid(p_body) then
    return row('invalid_body', '{}')::public.product_admin_note_result;
  end if;

  select * into v_product
  from public.products
  where id = p_product_id
  for update;
  if not found then
    return row('not_found', '{}')::public.product_admin_note_result;
  end if;

  if v_product.status <> 'published' then
    return row('not_published', '{}')::public.product_admin_note_result;
  end if;

  if v_product.hidden_at is not null then
    return row('hidden', '{}')::public.product_admin_note_result;
  end if;

  if exists (select 1 from public.producers where id = v_product.producer_id and removed_at is not null) then
    return row('removed', '{}')::public.product_admin_note_result;
  end if;

  if exists (
    select 1 from public.product_admin_notes where product_id = p_product_id and closed_at is null
  ) then
    return row('already_open', '{}')::public.product_admin_note_result;
  end if;

  v_notification_id := gen_random_uuid();
  insert into public.sent_notifications (id, kind, recipient_producer_id)
  values (v_notification_id, 'product_admin_note', v_product.producer_id);

  insert into public.product_admin_notes (
    product_id, producer_id, body, product_name, sent_by_admin_id, notification_id
  )
  values (
    p_product_id, v_product.producer_id, p_body, v_product.name, v_admin_id, v_notification_id
  );

  insert into public.product_admin_checks (product_id, checked_by_admin_id)
  values (p_product_id, v_admin_id)
  on conflict (product_id) do nothing;

  return row('sent', array[v_notification_id])::public.product_admin_note_result;
end;
$$;

revoke execute on function public.product_admin_send_note(uuid, uuid, uuid, text) from public;
grant execute on function public.product_admin_send_note(uuid, uuid, uuid, text) to service_role;

-- 管理者が、伝えた気づいた点を終える(「確認した」)。生産者の画面の案内は、終えた記録を読めないため、消える。
-- 生産者が修正しなかったときも、同じ操作で終える。商品は変えない。通知はしない。
-- 呼び方と、(1) は、確認済みにする関数と同じである。商品の行を押さえ、伝える関数と、同時に動いても、片方が終わるのを待たせる。
-- 公開停止の商品、生産者が非公開にした商品、役割が外れた生産者の商品の記録も、終えられる(記録を残したままにしないため)。
-- 終えるのは、p_note_id の記録(管理者の画面が示していた記録)だけである。商品の、終えていない記録を終える形にしない。
-- 管理者が画面を開いている間に、ほかの管理者が、その記録を終えて、同じ商品に新しく伝えたとき、
-- 画面に示していない新しい記録を終えないためである(終えると、生産者が読む前に、生産者の画面の案内が消える)。
-- 返す値: closed(終えた)、not_open(その記録は、この商品の終えていない記録でない。すでに終えた記録、ほかの商品の記録、
-- 記録にない id)、not_found(記録にない商品)、rejected。
create function public.product_admin_close_note(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_product_id uuid,
  p_note_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return 'rejected';
  end if;

  perform 1
  from public.products
  where id = p_product_id
  for update;
  if not found then
    return 'not_found';
  end if;

  update public.product_admin_notes
  set closed_at = now(),
      closed_by_admin_id = v_admin_id
  where id = p_note_id
    and product_id = p_product_id
    and closed_at is null;
  if not found then
    return 'not_open';
  end if;

  return 'closed';
end;
$$;

revoke execute on function public.product_admin_close_note(uuid, uuid, uuid, uuid) from public;
grant execute on function public.product_admin_close_note(uuid, uuid, uuid, uuid) to service_role;

-- 新しく公開した商品のうち、管理者がまだ確認していないものを、公開した日時の古い順に返す(SCR-049)。
-- 並べるのは、購入者に表示されている商品だけである。生産者が非公開にしている商品、管理者が公開停止にしている商品、
-- 役割が外れた生産者の商品は、並べない(購入者に表示されたときに、並ぶ)。
-- producer_name は、生産者の表示名で、ないときは、特定商取引法に基づく表記の氏名(名称)である。
-- 管理者だけが読める。Next.js のアプリが、その人のログインの状態で呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、行を返さない。
-- 管理者だけの表を読むため、定義した者(postgres)の権限で動かす。
create function public.product_admin_list_unchecked(p_limit integer, p_offset integer)
returns table (
  id uuid,
  producer_id uuid,
  producer_name text,
  name text,
  photo_path text,
  sales_stopped boolean,
  stock integer,
  published_at timestamptz,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.producer_id, coalesce(pp.display_name, pp.seller_name), p.name, p.photo_paths[1],
    p.sales_stopped, p.stock, p.published_at, count(*) over ()
  from public.products p
  join public.producers pr on pr.id = p.producer_id
  left join public.producer_profiles pp on pp.producer_id = p.producer_id
  where private.account_current_admin_id() is not null
    and p.status = 'published'
    and p.hidden_at is null
    and pr.removed_at is null
    and not exists (select 1 from public.product_admin_checks c where c.product_id = p.id)
  order by p.published_at, p.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke execute on function public.product_admin_list_unchecked(integer, integer) from public;
grant execute on function public.product_admin_list_unchecked(integer, integer) to authenticated;

-- 気づいた点を伝えて、まだ終えていない商品を返す(SCR-049)。生産者が、伝えたあとに商品を変えた商品を先に、
-- その中では変えた日時の新しい順に、残りは伝えた日時の古い順に並べる。
-- edited_at は、伝えたあとに、生産者が商品を変えた日時である(変えていないときは空)。
-- p_only_edited が true のときは、伝えたあとに生産者が商品を変えた商品だけを返す(ダッシュボードの件数から開いたとき。
-- product_admin_count_checks の notes_edited と同じ条件)。
-- 公開停止の商品、生産者が非公開にした商品、役割が外れた生産者の商品の記録も返す(管理者が終えられるようにするため)。
-- 管理者だけが読める(上の関数と同じ)。
create function public.product_admin_list_open_notes(p_only_edited boolean, p_limit integer, p_offset integer)
returns table (
  id uuid,
  producer_id uuid,
  producer_name text,
  producer_removed boolean,
  name text,
  photo_path text,
  status text,
  sales_stopped boolean,
  stock integer,
  hidden_at timestamptz,
  body text,
  sent_at timestamptz,
  edited_at timestamptz,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.producer_id, coalesce(pp.display_name, pp.seller_name), pr.removed_at is not null,
    p.name, p.photo_paths[1], p.status, p.sales_stopped, p.stock, p.hidden_at,
    n.body, n.sent_at,
    case when p.updated_at > n.sent_at then p.updated_at end,
    count(*) over ()
  from public.product_admin_notes n
  join public.products p on p.id = n.product_id
  join public.producers pr on pr.id = p.producer_id
  left join public.producer_profiles pp on pp.producer_id = p.producer_id
  where private.account_current_admin_id() is not null
    and n.closed_at is null
    and (not coalesce(p_only_edited, false) or p.updated_at > n.sent_at)
  order by
    case when p.updated_at > n.sent_at then p.updated_at end desc nulls last,
    n.sent_at,
    n.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke execute on function public.product_admin_list_open_notes(boolean, integer, integer) from public;
grant execute on function public.product_admin_list_open_notes(boolean, integer, integer) to authenticated;

-- 商品の、確認した記録と、気づいた点の記録を返す(商品の詳細。SCR-049)。
-- 確認した記録は kind が check、気づいた点の記録は note である。気づいた点の記録を、伝えた日時の新しい順に並べ、
-- 確認した記録を最後に置く。
-- note_id は、気づいた点の記録の id である(確認した記録では空)。終える関数(product_admin_close_note)に渡す。
-- edited_at は、終えていない記録で、伝えたあとに、生産者が商品を変えた日時である(それ以外は空)。
-- 管理者のメールアドレスは、管理者の Supabase の認証のアカウントのものである。アカウントが消えているとき(外したスタッフ。AUTH-035)は、空である。
-- 管理者だけが読める(上の関数と同じ)。記録、管理者、Supabase の認証のアカウントの表を読むため、定義した者(postgres)の権限で動かす。
create function public.product_admin_list_check_records(p_product_id uuid)
returns table (
  kind text,
  note_id uuid,
  recorded_at timestamptz,
  recorded_by_email text,
  body text,
  closed_at timestamptz,
  closed_by_email text,
  edited_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.kind, r.note_id, r.recorded_at, r.recorded_by_email, r.body, r.closed_at, r.closed_by_email, r.edited_at
  from (
    select
      'note' as kind, n.id as note_id, n.sent_at as recorded_at, su.email::text as recorded_by_email, n.body,
      n.closed_at, cu.email::text as closed_by_email,
      case when n.closed_at is null and p.updated_at > n.sent_at then p.updated_at end as edited_at,
      0 as position, n.id
    from public.product_admin_notes n
    join public.products p on p.id = n.product_id
    join public.admins sa on sa.id = n.sent_by_admin_id
    left join auth.users su on su.id = sa.auth_user_id
    left join public.admins ca on ca.id = n.closed_by_admin_id
    left join auth.users cu on cu.id = ca.auth_user_id
    where n.product_id = p_product_id
    union all
    select
      'check', null::uuid, c.checked_at, u.email::text, null, null, null, null, 1, c.product_id
    from public.product_admin_checks c
    join public.admins a on a.id = c.checked_by_admin_id
    left join auth.users u on u.id = a.auth_user_id
    where c.product_id = p_product_id
  ) r
  where private.account_current_admin_id() is not null
  order by r.position, r.recorded_at desc, r.id;
$$;

revoke execute on function public.product_admin_list_check_records(uuid) from public;
grant execute on function public.product_admin_list_check_records(uuid) to authenticated;

-- ダッシュボード(SCR-046)の「対応が必要なもの」に示す件数(FR-136)。
-- unchecked は、新しく公開した商品のうち、まだ確認していないものの数である(product_admin_list_unchecked と同じ条件)。
-- notes_edited は、気づいた点を伝えて、まだ終えていない商品のうち、伝えたあとに生産者が商品を変えたものの数である。
-- 管理者だけが読める。ログインを終えた管理者でないときは、どちらも 0 を返す。
create function public.product_admin_count_checks()
returns table (
  unchecked bigint,
  notes_edited bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (
      select count(*)
      from public.products p
      join public.producers pr on pr.id = p.producer_id
      where private.account_current_admin_id() is not null
        and p.status = 'published'
        and p.hidden_at is null
        and pr.removed_at is null
        and not exists (select 1 from public.product_admin_checks c where c.product_id = p.id)
    ),
    (
      select count(*)
      from public.product_admin_notes n
      join public.products p on p.id = n.product_id
      where private.account_current_admin_id() is not null
        and n.closed_at is null
        and p.updated_at > n.sent_at
    );
$$;

revoke execute on function public.product_admin_count_checks() from public;
grant execute on function public.product_admin_count_checks() to authenticated;
