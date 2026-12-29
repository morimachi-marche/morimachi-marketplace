-- 生産者が、公開停止の商品と、生産者のページの修正を、管理者に報告できるようにする(Issue #478。FR-353〜FR-356、FR-136)。
-- 公開停止を解除できるのは、管理者だけである(FR-203)。生産者が内容を修正しても、報告する手段がなければ、管理者は気づけず、
-- 生産者は、保存しただけで伝わったのかが分からない。公開停止の間は、生産者の売上が止まる。
-- 公開停止は、問題1件ごとの記録で、1つの商品(1つのページ)が、同時に複数持てる(20261229210000_multiple_hides.sql)。
--   - 生産者の報告は、商品(ページ)ごとに1回の操作である。生産者に、どの公開停止の修正かを選ばせない。
--     報告した日時は、生産者の画面が示していた、解除されていない公開停止の1件ごとに残す。
--   - 管理者は、公開停止の1件ごとに答える。解除するか、修正が済んでいないことを、内容とともに伝える。
--     伝えると、その公開停止の報告は、答えたものになり、生産者は、修正して、もう一度報告できる。
-- 商品と、生産者のページで、同じ作りにする。データを持つのは「商品と送料」と「生産者」である(SYS-035、SYS-034)。

-- 「公開停止にした」記録(公開停止の1件)に、生産者が修正を報告し、管理者がまだ答えていないときの、最後に報告した日時を残す。
-- 報告がないときと、管理者が、修正が済んでいないことを伝えたあとは、空である。解除したあとは、最後の値のまま残す。
alter table public.product_hide_records
  add column fix_reported_at timestamptz,
  add constraint product_hide_records_fix_reported_action_check
    check (fix_reported_at is null or action = 'hidden');

alter table public.producer_page_hide_records
  add column fix_reported_at timestamptz,
  add constraint producer_page_hide_records_fix_reported_action_check
    check (fix_reported_at is null or action = 'hidden');

-- 生産者は、自分の記録の、報告した日時を読める(生産者の画面に、報告したことを示すため)。
grant select (fix_reported_at) on public.product_hide_records to authenticated;
grant select (fix_reported_at) on public.producer_page_hide_records to authenticated;

-- 管理者が、修正が済んでいないことを、生産者に伝えた記録。伝えたことの、1回ごと。公開停止の記録(ENT-012)の一部である。
-- hide_record_id は、伝えた公開停止(「公開停止にした」記録)である。
-- body は、管理者が入れた内容である。長さは、Next.js のアプリの確かめ(src/modules/product/product-hide.ts)と同じにする(SYS-017)。
-- product_name は、伝えたときの商品の名前である。通知を送り直しても同じ文面にするため、記録に残す(IF-105)。
-- fix_reported_at は、管理者が答えた、生産者の報告の日時である。
-- 操作した管理者は、メールアドレスではなく、管理者(ENT-025)の1件を指す(AUTH-036)。
-- 書き込みは、下の関数(product_admin_send_hide_unresolved)だけが行う。
create table public.product_hide_unresolved_notes (
  id uuid primary key default gen_random_uuid(),
  hide_record_id uuid not null references public.product_hide_records (id),
  product_id uuid not null references public.products (id),
  producer_id uuid not null references public.producers (id),
  body text not null
    constraint product_hide_unresolved_notes_body_check
      check (btrim(body) = body and char_length(body) between 1 and 500 and body !~ '\r'),
  product_name text not null,
  fix_reported_at timestamptz not null,
  sent_by_admin_id uuid not null references public.admins (id),
  sent_at timestamptz not null default now(),
  notification_id uuid not null
    constraint product_hide_unresolved_notes_notification_id_key unique
    references public.sent_notifications (id)
);

create index product_hide_unresolved_notes_hide_idx
  on public.product_hide_unresolved_notes (hide_record_id, sent_at desc);

create index product_hide_unresolved_notes_producer_idx
  on public.product_hide_unresolved_notes (producer_id);

alter table public.product_hide_unresolved_notes enable row level security;
grant select on public.product_hide_unresolved_notes to service_role;

-- 生産者は、自分の商品の記録の、内容と日時を読める(生産者の画面に、内容を示すため)。
-- 操作した管理者は、生産者に読ませない(列ごとの権限)。管理者は、下の関数で読む。
grant select (id, hide_record_id, product_id, producer_id, body, sent_at)
  on public.product_hide_unresolved_notes to authenticated;

create policy product_hide_unresolved_notes_select_own on public.product_hide_unresolved_notes
  for select
  to authenticated
  using (producer_id = (select private.producer_current_producer_id()));

-- 生産者のページの公開停止で、同じ記録。公開停止の記録(ENT-037)の一部である。
create table public.producer_page_hide_unresolved_notes (
  id uuid primary key default gen_random_uuid(),
  hide_record_id uuid not null references public.producer_page_hide_records (id),
  producer_id uuid not null references public.producers (id),
  body text not null
    constraint producer_page_hide_unresolved_notes_body_check
      check (btrim(body) = body and char_length(body) between 1 and 500 and body !~ '\r'),
  fix_reported_at timestamptz not null,
  sent_by_admin_id uuid not null references public.admins (id),
  sent_at timestamptz not null default now(),
  notification_id uuid not null
    constraint producer_page_hide_unresolved_notes_notification_id_key unique
    references public.sent_notifications (id)
);

create index producer_page_hide_unresolved_notes_hide_idx
  on public.producer_page_hide_unresolved_notes (hide_record_id, sent_at desc);

create index producer_page_hide_unresolved_notes_producer_idx
  on public.producer_page_hide_unresolved_notes (producer_id);

alter table public.producer_page_hide_unresolved_notes enable row level security;
grant select on public.producer_page_hide_unresolved_notes to service_role;

grant select (id, hide_record_id, producer_id, body, sent_at)
  on public.producer_page_hide_unresolved_notes to authenticated;

create policy producer_page_hide_unresolved_notes_select_own on public.producer_page_hide_unresolved_notes
  for select
  to authenticated
  using (producer_id = (select private.producer_current_producer_id()));

-- 送った通知(ENT-023)に、修正が済んでいないことを伝える通知(IF-113)を足す。宛先は、生産者である。
-- 中身(商品の名前、公開停止の理由、内容)は、通知の id で、上の記録から読む。
alter table public.sent_notifications
  drop constraint sent_notifications_kind_check,
  add constraint sent_notifications_kind_check
    check (kind in (
      'registration_confirmation', 'already_registered', 'password_reset', 'member_registration_refused',
      'second_factor_enrollment', 'second_factor_registered', 'second_factor_removed', 'producer_invitation',
      'producer_stripe_requirements', 'second_factor_all_removed', 'producer_page_hidden', 'producer_page_unhidden',
      'product_hidden', 'product_unhidden', 'product_admin_note',
      'product_hide_unresolved', 'producer_page_hide_unresolved'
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
        'product_hidden', 'product_unhidden', 'product_admin_note',
        'product_hide_unresolved', 'producer_page_hide_unresolved'
      )
      and recipient_producer_id is not null)
  );

-- 生産者が、自分の公開停止の商品の修正を、管理者に報告する(SCR-038。FR-353)。
-- Next.js のアプリが、商品を保存したあとに、その人のログインの状態で呼ぶ。だれの商品かは、ログインの状態から決める。
-- (1) 商品の行を押さえる。管理者の公開停止、解除、修正が済んでいないことを伝える操作と、同じ行を押さえ、同時に動いても、
--     片方が終わるのを待たせる。
-- (2) 報告した日時を残すのは、p_shown_hide_ids(生産者の画面が示していた公開停止)のうち、この商品の、解除されていない
--     公開停止だけである。画面を開いたあとに追加された公開停止には、残さない(生産者が見ていない問題を、修正したと
--     記録しないため)。すでに報告がある公開停止は、日時を新しくする(管理者の画面には、最後に報告した日時を示す)。
-- (3) 管理者には、通知しない。管理者の画面(ダッシュボード、「商品管理」、商品の詳細)に示す(FR-116、FR-136)。
-- 返す値: reported(報告した)、not_hidden(公開停止でないか、示していた公開停止が、すべて解除されている)、
-- not_found(自分の商品にない)、not_producer(ログインを終えた、役割が外れていない生産者でない)。
-- 管理者の操作の記録を書くため、定義した者(postgres)の権限で動かす。
create function public.product_report_hide_fix(
  p_product_id uuid,
  p_shown_hide_ids uuid[]
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_hidden_at timestamptz;
  v_count integer;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  select hidden_at into v_hidden_at
  from public.products
  where id = p_product_id
    and producer_id = v_producer_id
  for update;
  if not found then
    return 'not_found';
  end if;

  if v_hidden_at is null then
    return 'not_hidden';
  end if;

  update public.product_hide_records r
  set fix_reported_at = now()
  where r.product_id = p_product_id
    and r.action = 'hidden'
    and r.id = any (coalesce(p_shown_hide_ids, '{}'))
    and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id);
  get diagnostics v_count = row_count;

  if v_count = 0 then
    return 'not_hidden';
  end if;
  return 'reported';
end;
$$;

revoke execute on function public.product_report_hide_fix(uuid, uuid[]) from public;
grant execute on function public.product_report_hide_fix(uuid, uuid[]) to authenticated;

-- 生産者が、自分の公開停止のページの修正を、管理者に報告する(SCR-039。FR-355)。
-- 上の product_report_hide_fix と同じ作りである。だれのページかは、ログインの状態から決め、引数では受け取らない。
-- 返す値: reported、not_hidden、not_producer。
create function public.producer_report_page_hide_fix(p_shown_hide_ids uuid[])
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_hidden_at timestamptz;
  v_count integer;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  select hidden_at into v_hidden_at
  from public.producer_pages
  where producer_id = v_producer_id
  for update;
  if not found then
    raise exception 'producer_page_missing';
  end if;

  if v_hidden_at is null then
    return 'not_hidden';
  end if;

  update public.producer_page_hide_records r
  set fix_reported_at = now()
  where r.producer_id = v_producer_id
    and r.action = 'hidden'
    and r.id = any (coalesce(p_shown_hide_ids, '{}'))
    and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id);
  get diagnostics v_count = row_count;

  if v_count = 0 then
    return 'not_hidden';
  end if;
  return 'reported';
end;
$$;

revoke execute on function public.producer_report_page_hide_fix(uuid[]) from public;
grant execute on function public.producer_report_page_hide_fix(uuid[]) to authenticated;

-- 管理者が、商品の公開停止の1件について、修正が済んでいないことを、生産者に伝える(SCR-049。FR-354)。公開停止は、解除しない。
-- Next.js のアプリが、リクエストごとの検証(AUTH-030)のあと、シークレットキーで呼ぶ(AUTH-041)。
-- 記録、通知、報告を答えたものにすることを、この関数1つで書く(SYS-022)。
-- (1) この画面が、ログインを終えた、外されていない管理者であることを確かめる。オーナーとスタッフの両方を通す。
-- (2) 内容の形を確かめる(公開停止の理由と同じ形)。
-- (3) 商品の行を押さえる(生産者の報告、管理者の解除と、同じ行)。
-- (4) 伝えられるのは、この商品の、解除されていない公開停止だけである(already_unhidden)。
-- (5) 役割が外れた生産者の商品には、伝えない(removed。生産者は、もう修正できない)。
-- (6) 伝えられるのは、修正の報告がある公開停止だけである(not_reported)。続けて2回呼ばれても、2回目は、報告が
--     答えたものになっているため、記録と通知は1件だけになる。
-- (7) p_fix_reported_at は、管理者の画面が示していた、報告の日時である。今の報告の日時と違うときは、伝えない(report_changed)。
--     管理者が画面を開いたあとに、生産者が、修正して、もう一度報告したとき、管理者が確認していない修正に、
--     済んでいないと答えないためである。
-- (8) 通知と記録を作り、その公開停止の報告を、答えたもの(空)にする。生産者は、修正して、もう一度報告できる。
-- 返す値: status は sent(伝えた)、already_unhidden、not_reported、report_changed、removed、invalid_body、not_found、rejected。
create function public.product_admin_send_hide_unresolved(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_product_id uuid,
  p_hide_record_id uuid,
  p_fix_reported_at timestamptz,
  p_body text
)
returns public.product_hide_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_product public.products%rowtype;
  v_reported_at timestamptz;
  v_notification_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return row('rejected', '{}')::public.product_hide_result;
  end if;

  if not private.product_hide_reason_is_valid(p_body) then
    return row('invalid_body', '{}')::public.product_hide_result;
  end if;

  select * into v_product
  from public.products
  where id = p_product_id
  for update;
  if not found then
    return row('not_found', '{}')::public.product_hide_result;
  end if;

  select r.fix_reported_at into v_reported_at
  from public.product_hide_records r
  where r.id = p_hide_record_id
    and r.product_id = p_product_id
    and r.action = 'hidden'
    and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id);
  if not found then
    return row('already_unhidden', '{}')::public.product_hide_result;
  end if;

  if exists (select 1 from public.producers where id = v_product.producer_id and removed_at is not null) then
    return row('removed', '{}')::public.product_hide_result;
  end if;

  if v_reported_at is null then
    return row('not_reported', '{}')::public.product_hide_result;
  end if;

  if p_fix_reported_at is null or v_reported_at <> p_fix_reported_at then
    return row('report_changed', '{}')::public.product_hide_result;
  end if;

  v_notification_id := gen_random_uuid();
  insert into public.sent_notifications (id, kind, recipient_producer_id)
  values (v_notification_id, 'product_hide_unresolved', v_product.producer_id);

  insert into public.product_hide_unresolved_notes (
    hide_record_id, product_id, producer_id, body, product_name, fix_reported_at, sent_by_admin_id, notification_id
  )
  values (
    p_hide_record_id, p_product_id, v_product.producer_id, p_body, v_product.name, v_reported_at, v_admin_id,
    v_notification_id
  );

  update public.product_hide_records
  set fix_reported_at = null
  where id = p_hide_record_id;

  return row('sent', array[v_notification_id])::public.product_hide_result;
end;
$$;

revoke execute on function public.product_admin_send_hide_unresolved(uuid, uuid, uuid, uuid, timestamptz, text)
  from public;
grant execute on function public.product_admin_send_hide_unresolved(uuid, uuid, uuid, uuid, timestamptz, text)
  to service_role;

-- 管理者が、生産者のページの公開停止の1件について、修正が済んでいないことを、生産者に伝える(SCR-048。FR-356)。
-- 上の product_admin_send_hide_unresolved と同じ作りである。
-- 返す値: status は sent、already_unhidden、not_reported、report_changed、removed、invalid_body、not_found、rejected。
create function public.producer_admin_send_page_hide_unresolved(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_producer_id uuid,
  p_hide_record_id uuid,
  p_fix_reported_at timestamptz,
  p_body text
)
returns public.producer_page_hide_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_reported_at timestamptz;
  v_notification_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return row('rejected', '{}')::public.producer_page_hide_result;
  end if;

  if not private.producer_page_hide_reason_is_valid(p_body) then
    return row('invalid_body', '{}')::public.producer_page_hide_result;
  end if;

  perform 1
  from public.producer_pages
  where producer_id = p_producer_id
  for update;
  if not found then
    return row('not_found', '{}')::public.producer_page_hide_result;
  end if;

  select r.fix_reported_at into v_reported_at
  from public.producer_page_hide_records r
  where r.id = p_hide_record_id
    and r.producer_id = p_producer_id
    and r.action = 'hidden'
    and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id);
  if not found then
    return row('already_unhidden', '{}')::public.producer_page_hide_result;
  end if;

  if exists (select 1 from public.producers where id = p_producer_id and removed_at is not null) then
    return row('removed', '{}')::public.producer_page_hide_result;
  end if;

  if v_reported_at is null then
    return row('not_reported', '{}')::public.producer_page_hide_result;
  end if;

  if p_fix_reported_at is null or v_reported_at <> p_fix_reported_at then
    return row('report_changed', '{}')::public.producer_page_hide_result;
  end if;

  v_notification_id := gen_random_uuid();
  insert into public.sent_notifications (id, kind, recipient_producer_id)
  values (v_notification_id, 'producer_page_hide_unresolved', p_producer_id);

  insert into public.producer_page_hide_unresolved_notes (
    hide_record_id, producer_id, body, fix_reported_at, sent_by_admin_id, notification_id
  )
  values (p_hide_record_id, p_producer_id, p_body, v_reported_at, v_admin_id, v_notification_id);

  update public.producer_page_hide_records
  set fix_reported_at = null
  where id = p_hide_record_id;

  return row('sent', array[v_notification_id])::public.producer_page_hide_result;
end;
$$;

revoke execute on function public.producer_admin_send_page_hide_unresolved(uuid, uuid, uuid, uuid, timestamptz, text)
  from public;
grant execute on function public.producer_admin_send_page_hide_unresolved(uuid, uuid, uuid, uuid, timestamptz, text)
  to service_role;

-- 商品の、解除されていない公開停止を返す関数に、修正の報告と、最後に伝えた「修正が済んでいない」の内容を足す(SCR-049)。
-- fix_reported_at は、生産者が修正を報告し、管理者がまだ答えていないときの、報告した日時である。
-- unresolved_body と unresolved_sent_at は、その公開停止について、管理者が最後に伝えた内容と日時である(ないときは空)。
-- 返す列を変えるため、作り直す。足した列は最後に置く。読める人は、前と同じである(管理者だけ)。
drop function public.product_admin_list_open_hides(uuid[]);

create function public.product_admin_list_open_hides(p_product_ids uuid[])
returns table (
  product_id uuid,
  id uuid,
  reason text,
  changed_at timestamptz,
  fix_reported_at timestamptz,
  unresolved_body text,
  unresolved_sent_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.product_id, r.id, r.reason, r.changed_at, r.fix_reported_at, n.body, n.sent_at
  from public.product_hide_records r
  left join lateral (
    select body, sent_at
    from public.product_hide_unresolved_notes
    where hide_record_id = r.id
    order by sent_at desc, id
    limit 1
  ) n on true
  where r.product_id = any (p_product_ids)
    and r.action = 'hidden'
    and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
    and private.account_current_admin_id() is not null
  order by r.product_id, r.changed_at, r.id;
$$;

revoke execute on function public.product_admin_list_open_hides(uuid[]) from public;
grant execute on function public.product_admin_list_open_hides(uuid[]) to authenticated;

-- 生産者のページで、同じ読み取り(SCR-048)。
drop function public.producer_admin_list_open_page_hides(uuid);

create function public.producer_admin_list_open_page_hides(p_producer_id uuid)
returns table (
  id uuid,
  reason text,
  changed_at timestamptz,
  fix_reported_at timestamptz,
  unresolved_body text,
  unresolved_sent_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.reason, r.changed_at, r.fix_reported_at, n.body, n.sent_at
  from public.producer_page_hide_records r
  left join lateral (
    select body, sent_at
    from public.producer_page_hide_unresolved_notes
    where hide_record_id = r.id
    order by sent_at desc, id
    limit 1
  ) n on true
  where r.producer_id = p_producer_id
    and r.action = 'hidden'
    and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)
    and private.account_current_admin_id() is not null
  order by r.changed_at, r.id;
$$;

revoke execute on function public.producer_admin_list_open_page_hides(uuid) from public;
grant execute on function public.producer_admin_list_open_page_hides(uuid) to authenticated;

-- 修正の報告があった商品を返す(SCR-049)。ダッシュボードの件数から開いたときに、件数に入っている商品だけを並べる
-- (下の product_admin_count_fix_reported と同じ条件)。報告の古い順に並べる(長く待っている生産者を、先に確認するため)。
-- 修正の報告があった商品は、解除されていない公開停止に、管理者がまだ答えていない報告が、1件以上ある商品である。
-- 公開停止の件数ではなく、商品で数える。役割が外れた生産者の商品は、入れない(修正が済んでいないことを、伝えられないため)。
-- 返す列は、product_admin_list と同じである。管理者だけが読める。
create function public.product_admin_list_fix_reported(p_limit integer, p_offset integer)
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
  edited_at timestamptz,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.producer_id, coalesce(pp.display_name, pp.seller_name), false,
    p.name, p.photo_paths[1], p.status, p.sales_stopped, p.stock, p.hidden_at,
    case when p.updated_at > p.hidden_at then p.updated_at end,
    count(*) over ()
  from public.products p
  join public.producers pr on pr.id = p.producer_id
  left join public.producer_profiles pp on pp.producer_id = p.producer_id
  join lateral (
    select min(r.fix_reported_at) as first_reported_at
    from public.product_hide_records r
    where r.product_id = p.id
      and r.action = 'hidden'
      and r.fix_reported_at is not null
      and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
  ) f on f.first_reported_at is not null
  where private.account_current_admin_id() is not null
    and p.hidden_at is not null
    and pr.removed_at is null
  order by f.first_reported_at, p.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke execute on function public.product_admin_list_fix_reported(integer, integer) from public;
grant execute on function public.product_admin_list_fix_reported(integer, integer) to authenticated;

-- ダッシュボード(SCR-046)の「対応が必要なもの」に示す、修正の報告があった商品の数(FR-136)。
-- 公開停止の件数ではなく、管理者がまだ答えていない報告が1件以上ある商品を数える(上の product_admin_list_fix_reported と
-- 同じ条件)。役割が外れた生産者の商品は、数えない。管理者だけが読める。ログインを終えた管理者でないときは、0 を返す。
create function public.product_admin_count_fix_reported()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.products p
  join public.producers pr on pr.id = p.producer_id
  where private.account_current_admin_id() is not null
    and p.hidden_at is not null
    and pr.removed_at is null
    and exists (
      select 1
      from public.product_hide_records r
      where r.product_id = p.id
        and r.action = 'hidden'
        and r.fix_reported_at is not null
        and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
    );
$$;

revoke execute on function public.product_admin_count_fix_reported() from public;
grant execute on function public.product_admin_count_fix_reported() to authenticated;

-- ダッシュボード(SCR-046)の「対応が必要なもの」に示す、ページの修正の報告があった生産者の数(FR-136)。
-- 下の producer_list_producers の page_fix_reported_at が空でない生産者の数と、同じである。役割が外れた生産者は、数えない。
-- 管理者だけが読める。ログインを終えた管理者でないときは、0 を返す。
create function public.producer_count_page_fix_reported()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.producers pr
  where private.account_current_admin_id() is not null
    and pr.removed_at is null
    and exists (
      select 1
      from public.producer_page_hide_records r
      where r.producer_id = pr.id
        and r.action = 'hidden'
        and r.fix_reported_at is not null
        and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)
    );
$$;

revoke execute on function public.producer_count_page_fix_reported() from public;
grant execute on function public.producer_count_page_fix_reported() to authenticated;

-- 生産者の一覧(SCR-047)の読み取りに、ページが公開停止かどうかと、ページの修正の報告を足す。
-- page_hidden は、管理者が、生産者のページを公開停止にしているか。一覧で、ページが公開停止の生産者にだけ、札を示す。
-- page_fix_reported_at は、解除されていない公開停止の、管理者がまだ答えていない報告のうち、最後に報告した日時である
-- (ないときは空)。役割が外れた生産者では、空にする(ダッシュボードの件数と、同じにするため)。
-- 返す列を変えるため、作り直す。足した列は最後に置き、前のコードは、足した列を読まないだけで動く。
drop function public.producer_list_producers();

create function public.producer_list_producers()
returns table (
  producer_id uuid,
  email text,
  role_granted_at timestamptz,
  removed_at timestamptz,
  stripe_payments_stopped_at timestamptz,
  page_hidden boolean,
  page_fix_reported_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, u.email::text, p.created_at, p.removed_at, p.stripe_payments_stopped_at,
    coalesce(pg.hidden_at is not null, false),
    case
      when p.removed_at is null then (
        select max(r.fix_reported_at)
        from public.producer_page_hide_records r
        where r.producer_id = p.id
          and r.action = 'hidden'
          and not exists (select 1 from public.producer_page_hide_records x where x.hidden_record_id = r.id)
      )
    end
  from public.producers p
  join public.members m on m.id = p.member_id
  left join auth.users u on u.id = m.auth_user_id
  left join public.producer_pages pg on pg.producer_id = p.id
  where private.account_current_admin_id() is not null
  order by p.created_at desc, p.id;
$$;

grant execute on function public.producer_list_producers() to authenticated;
