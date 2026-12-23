-- 管理者が、生産者のページを非公開にし、非公開を解く(Issue #420。FR-300〜FR-307)。
-- 生産者のページの画像、紹介の記事、SNS のリンクは、生産者が自由に載せる。内容について苦情を受けたときに、
-- 管理者がそのページを止める手段である。商品と注文は変えない(FR-301)。
-- データを持つのは「生産者」である(SYS-034、SYS-048)。

-- 管理者が非公開にした日時(FR-300)。空なら、非公開にしていない。
-- 書き込みは、下の2つの関数だけが行う。生産者は、自分では解けない(FR-304)。
alter table public.producer_pages
  add column hidden_at timestamptz;

-- 生産者のページを公開しているかを返す(FR-294)。管理者が非公開にしていないことを、条件に足す(FR-301)。
-- ページの情報(producer_pages)と紹介の記事(producer_page_articles)の、だれでも読める行ごとの決まりは、
-- どちらもこの関数を使う。そのため、非公開のページの中身と記事は、その生産者と管理者だけが読める。
create or replace function private.producer_page_is_public(p_producer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.producers p
    join public.producer_profiles pp on pp.producer_id = p.id
    join public.producer_pages pg on pg.producer_id = p.id
    where p.id = p_producer_id
      and p.removed_at is null
      and pg.hidden_at is null
      and pp.display_name is not null
      and pg.introduction is not null
      and pg.offerings is not null
      and pg.cover_photo_path is not null
  );
$$;

-- 生産者のページの非公開の記録(ENT-037。FR-307)。非公開にしたことと、非公開を解いたことの、1回ごと。
-- 操作した管理者は、メールアドレスではなく、管理者(ENT-025)の1件を指す(AUTH-036)。
-- 理由は、この表にだけ置く。読めるのは、その生産者と管理者だけである。
-- 理由の長さは、Next.js のアプリの確かめ(src/modules/producer/page-hide.ts)と同じにする(SYS-017)。
-- missing_fields は、非公開を解いたときに、公開の条件(FR-294)のうち足りなかった項目である。通知(IF-111)を送り直しても
-- 同じ文面にするため、解いた時点の値を残す(IF-105)。そろっていたときは、空の並びである。
-- notification_id は、この記録で送った通知(ENT-023)である。役割が外れた生産者のページの非公開を解いたときは、
-- 通知しないため、空である(FR-306)。
-- 書き込みは、下の2つの関数だけが行う。
create table public.producer_page_hide_records (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references public.producers (id),
  action text not null
    constraint producer_page_hide_records_action_check check (action in ('hidden', 'unhidden')),
  reason text not null
    constraint producer_page_hide_records_reason_check
      check (btrim(reason) = reason and char_length(reason) between 1 and 500 and reason !~ '\r'),
  changed_by_admin_id uuid not null references public.admins (id),
  missing_fields text[]
    constraint producer_page_hide_records_missing_fields_check
      check (missing_fields <@ array['display_name', 'offerings', 'cover_photo', 'introduction']),
  notification_id uuid
    constraint producer_page_hide_records_notification_id_key unique
    references public.sent_notifications (id),
  changed_at timestamptz not null default now(),
  constraint producer_page_hide_records_missing_fields_action_check
    check ((action = 'unhidden') = (missing_fields is not null)),
  constraint producer_page_hide_records_hidden_notification_check
    check (action <> 'hidden' or notification_id is not null)
);

create index producer_page_hide_records_producer_idx
  on public.producer_page_hide_records (producer_id, changed_at desc);

alter table public.producer_page_hide_records enable row level security;
grant select on public.producer_page_hide_records to service_role;

-- 生産者は、自分のページの記録の、理由と日時を読める(SCR-039 に、非公開であることと理由を示すため)。
-- 操作した管理者は、生産者に読ませない(列ごとの権限)。管理者は、下の関数で読む。
grant select (id, producer_id, action, reason, changed_at) on public.producer_page_hide_records to authenticated;

create policy producer_page_hide_records_select_own on public.producer_page_hide_records
  for select
  to authenticated
  using (producer_id = (select private.producer_current_producer_id()));

-- 送った通知(ENT-023)に、生産者のページの非公開と、解いた通知(IF-111)を足す。宛先は、生産者である。
-- 中身(理由、足りない項目)は、通知の id で、上の記録から読む。
alter table public.sent_notifications
  drop constraint sent_notifications_kind_check,
  add constraint sent_notifications_kind_check
    check (kind in (
      'registration_confirmation', 'already_registered', 'password_reset', 'member_registration_refused',
      'second_factor_enrollment', 'second_factor_registered', 'second_factor_removed', 'producer_invitation',
      'producer_stripe_requirements', 'second_factor_all_removed', 'producer_page_hidden', 'producer_page_unhidden'
    )),
  drop constraint sent_notifications_kind_recipient_check,
  add constraint sent_notifications_kind_recipient_check check (
    (kind in ('registration_confirmation', 'password_reset', 'second_factor_enrollment', 'producer_invitation')
      and recipient_link_id is not null)
    or (kind = 'already_registered' and recipient_member_id is not null)
    or (kind = 'member_registration_refused' and recipient_admin_id is not null)
    or (kind in ('second_factor_registered', 'second_factor_removed', 'second_factor_all_removed')
      and (recipient_member_id is not null or recipient_admin_id is not null))
    or (kind in ('producer_stripe_requirements', 'producer_page_hidden', 'producer_page_unhidden')
      and recipient_producer_id is not null)
  );

-- 非公開にする関数と、解く関数が返す値。notification_ids は、記録した通知の id である(ないときは空の並び)。
create type public.producer_page_hide_result as (
  status text,
  notification_ids uuid[]
);

-- 理由の形を確かめる。前後に空白がなく、1〜500文字で、CR を含まない(表の決まりと同じ)。
create function private.producer_page_hide_reason_is_valid(p_reason text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_reason is not null
    and btrim(p_reason) = p_reason
    and char_length(p_reason) between 1 and 500
    and p_reason !~ '\r';
$$;

revoke execute on function private.producer_page_hide_reason_is_valid(text) from public;

-- 管理者が、生産者のページを非公開にする(SCR-048。FR-300〜FR-302、FR-307)。
-- Next.js のアプリが、リクエストごとの検証(AUTH-030)のあと、管理用の鍵で呼ぶ(AUTH-041)。
-- 状態の変更、記録(ENT-037)、通知(IF-111)を、この関数1つで書く(SYS-022)。片方だけが書かれると、
-- 非公開なのに記録がない、理由が生産者に届かない、という状態になるためである。
-- (1) この画面が、ログインを終えた、外されていない管理者であることを確かめる(生産者の招待と同じ関数
--     producer_lock_signed_in_admin を使う)。オーナーとスタッフの両方を通す(FR-300 は「管理者」)。
-- (2) 理由の形を確かめる(FR-300)。
-- (3) 生産者のページの情報の行を押さえる。生産者の保存、紹介の記事の書き込みと、同じ行を最初に押さえ、
--     同時に動いても、互いに待ち合って止まらないようにする。
-- (4) 役割が外れた生産者のページは、開けないため(FR-163)、非公開にしない。役割は、行を押さえたあとに読む。
-- (5) すでに非公開のときは、何も変えず、記録も通知も作らない。続けて2回呼ばれても、記録と通知は1件だけになる。
-- (6) 非公開にした日時を入れ、通知と記録を作る。
-- 返す値: status は hidden(非公開にした)、already_hidden(すでに非公開)、invalid_reason(理由の形が違う)、
-- not_found(記録にない生産者)、removed(役割が外れた生産者)、rejected(この画面が、ログインを終えた管理者でない)。
-- 生産者のページの情報の表と、通知の表を書くため、定義した者(postgres)の権限で動かす。
create function public.producer_admin_hide_page(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_producer_id uuid,
  p_reason text
)
returns public.producer_page_hide_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_hidden_at timestamptz;
  v_notification_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return row('rejected', '{}')::public.producer_page_hide_result;
  end if;

  if not private.producer_page_hide_reason_is_valid(p_reason) then
    return row('invalid_reason', '{}')::public.producer_page_hide_result;
  end if;

  select hidden_at into v_hidden_at
  from public.producer_pages
  where producer_id = p_producer_id
  for update;
  if not found then
    return row('not_found', '{}')::public.producer_page_hide_result;
  end if;

  if exists (select 1 from public.producers where id = p_producer_id and removed_at is not null) then
    return row('removed', '{}')::public.producer_page_hide_result;
  end if;

  if v_hidden_at is not null then
    return row('already_hidden', '{}')::public.producer_page_hide_result;
  end if;

  update public.producer_pages
  set hidden_at = now()
  where producer_id = p_producer_id;

  v_notification_id := gen_random_uuid();
  insert into public.sent_notifications (id, kind, recipient_producer_id)
  values (v_notification_id, 'producer_page_hidden', p_producer_id);

  insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, notification_id)
  values (p_producer_id, 'hidden', p_reason, v_admin_id, v_notification_id);

  return row('hidden', array[v_notification_id])::public.producer_page_hide_result;
end;
$$;

revoke execute on function public.producer_admin_hide_page(uuid, uuid, uuid, text) from public;
grant execute on function public.producer_admin_hide_page(uuid, uuid, uuid, text) to service_role;

-- 管理者が、生産者のページの非公開を解く(SCR-048。FR-304〜FR-307)。呼び方と、(1)〜(3) は、非公開にする関数と同じである。
-- (4) 非公開でないときは、何も変えず、記録も通知も作らない。
-- (5) 非公開にした日時を空にする。生産者が非公開の間に変えた内容は、そのままにする(FR-305)。
-- (6) 公開の条件(FR-294)のうち、足りない項目を読み、記録に残す。足りない項目があるページは、解いても準備中のままである。
-- (7) 役割が外れていない生産者には、通知を作る。役割が外れた生産者には、通知しない(FR-306)。記録は、どちらでも作る(FR-307)。
-- 返す値: status は unhidden(解いた)、not_hidden(非公開でない)、invalid_reason、not_found、rejected。
create function public.producer_admin_unhide_page(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_producer_id uuid,
  p_reason text
)
returns public.producer_page_hide_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_page public.producer_pages%rowtype;
  v_removed boolean;
  v_display_name text;
  v_missing text[];
  v_notification_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return row('rejected', '{}')::public.producer_page_hide_result;
  end if;

  if not private.producer_page_hide_reason_is_valid(p_reason) then
    return row('invalid_reason', '{}')::public.producer_page_hide_result;
  end if;

  select * into v_page
  from public.producer_pages
  where producer_id = p_producer_id
  for update;
  if not found then
    return row('not_found', '{}')::public.producer_page_hide_result;
  end if;

  if v_page.hidden_at is null then
    return row('not_hidden', '{}')::public.producer_page_hide_result;
  end if;

  update public.producer_pages
  set hidden_at = null
  where producer_id = p_producer_id;

  select removed_at is not null into v_removed
  from public.producers
  where id = p_producer_id;

  select display_name into v_display_name
  from public.producer_profiles
  where producer_id = p_producer_id;

  -- 並びは、生産者の情報の画面(SCR-039)の欄の順である。
  v_missing := array_remove(array[
    case when v_display_name is null then 'display_name' end,
    case when v_page.offerings is null then 'offerings' end,
    case when v_page.cover_photo_path is null then 'cover_photo' end,
    case when v_page.introduction is null then 'introduction' end
  ], null);

  if not v_removed then
    v_notification_id := gen_random_uuid();
    insert into public.sent_notifications (id, kind, recipient_producer_id)
    values (v_notification_id, 'producer_page_unhidden', p_producer_id);
  end if;

  insert into public.producer_page_hide_records (
    producer_id, action, reason, changed_by_admin_id, missing_fields, notification_id
  )
  values (p_producer_id, 'unhidden', p_reason, v_admin_id, v_missing, v_notification_id);

  return row(
    'unhidden',
    case when v_notification_id is null then '{}'::uuid[] else array[v_notification_id] end
  )::public.producer_page_hide_result;
end;
$$;

revoke execute on function public.producer_admin_unhide_page(uuid, uuid, uuid, text) from public;
grant execute on function public.producer_admin_unhide_page(uuid, uuid, uuid, text) to service_role;

-- 生産者のページの非公開の記録(ENT-037)を、新しい順に返す(SCR-048、SCR-007。FR-307)。役割が外れた生産者の記録も返す。
-- 操作した管理者のメールアドレスは、管理者の Supabase の認証のアカウントのものである。アカウントが消えているとき
-- (外したスタッフ。AUTH-035)は、空である(率を変えた記録と同じ扱い)。
-- 管理者だけが読める。Next.js のアプリが、その人のログインの状態で呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、行を返さない。
-- 記録、管理者、Supabase の認証のアカウントの表を読むため、定義した者(postgres)の権限で動かす。
create function public.producer_list_page_hide_records(p_producer_id uuid)
returns table (
  changed_at timestamptz,
  action text,
  reason text,
  changed_by_email text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.changed_at, r.action, r.reason, u.email::text
  from public.producer_page_hide_records r
  join public.admins a on a.id = r.changed_by_admin_id
  left join auth.users u on u.id = a.auth_user_id
  where r.producer_id = p_producer_id
    and private.account_current_admin_id() is not null
  order by r.changed_at desc, r.id;
$$;

revoke execute on function public.producer_list_page_hide_records(uuid) from public;
grant execute on function public.producer_list_page_hide_records(uuid) to authenticated;

-- 非公開にしたページの画像を、前の URL で読めなくする(FR-301、TRN-065、SYS-025)。
-- 画像のファイルは、公開の置き場所(producer-photos)に置いてあり、上の行ごとの決まりは効かない。ページを非公開にしても、
-- カバー画像や記事の画像は、SNS で共有された URL などから読めたままになる。そのため、非公開にしたときに、Next.js のアプリが、
-- 画像を新しい名前のファイルにコピーし、下の関数で場所を書き換えてから、前のファイルを消す。
-- コピーしてから書き換え、最後に消す順にするのは、途中で失敗しても、生産者の画像を失わないためである。
-- 途中で終わったときは、5分ごとの処理(OPS-051)が、残りを置き換える。

-- 非公開のページが指す画像のうち、非公開にした日時より前に置かれたもの(公開されていたことがある画像)を返す。
-- 置き換えたあとの画像と、非公開の間に生産者が送った画像は、置かれた日時が非公開にした日時よりあとのため、返さない。
-- p_producer_id を渡すと、その生産者の画像だけを返す(非公開にした直後に呼ぶ)。
-- 定期実行の処理と、非公開にする操作のあとの処理(service_role)だけが呼べる。
-- ファイルの保存の表(storage.objects)を読むため、定義した者(postgres)の権限で動かす。
create function public.producer_list_hidden_page_photos(p_limit integer, p_producer_id uuid default null)
returns table (
  producer_id uuid,
  path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.producer_id, r.path
  from (
    select pg.producer_id, pg.hidden_at, v.path
    from public.producer_pages pg
    cross join lateral (values (pg.cover_photo_path), (pg.profile_photo_path)) v (path)
    where pg.hidden_at is not null
      and v.path is not null
    union
    select pg.producer_id, pg.hidden_at, a.photo_path
    from public.producer_pages pg
    join public.producer_page_articles a on a.producer_id = pg.producer_id
    where pg.hidden_at is not null
  ) r
  join storage.objects o on o.bucket_id = 'producer-photos' and o.name = r.path
  where o.created_at < r.hidden_at
    and (p_producer_id is null or r.producer_id = p_producer_id)
  order by r.producer_id, r.path
  limit greatest(p_limit, 0);
$$;

revoke execute on function public.producer_list_hidden_page_photos(integer, uuid) from public;
grant execute on function public.producer_list_hidden_page_photos(integer, uuid) to service_role;

-- 非公開のページの画像の場所を、コピーした新しいファイルの場所に書き換える。カバー画像、プロフィール画像、紹介の記事の画像のうち、
-- 前の場所を指しているものを、すべて書き換える。画像のほかの中身と、更新した日時は変えない(FR-305)。
-- (1) 生産者のページの情報の行を押さえる(生産者の保存、記事の書き込み、非公開にする操作と解く操作と、同じ行を最初に押さえる)。
-- (2) 非公開でないページは、書き換えない(置き換えの途中で、管理者が非公開を解いたとき)。
-- (3) 新しい場所が、前の場所と違い、置いたばかりのファイルがあることを確かめる。ないファイルを指させないためである。
-- (4) 新しい場所が、その生産者の id の下でないときは、表の決まりで断る。
-- 返す値: replaced(書き換えた)、not_used(前の場所を指す画像がない。置き換えの途中で、生産者が画像を差し替えたとき)、
-- not_hidden(非公開でない)、not_found(記録にない生産者)、new_photo_missing(新しい場所にファイルがない)、invalid(新しい場所の形が違う)。
-- replaced のほかでは、呼んだ側が、コピーした新しいファイルを消す。
-- service_role だけが呼べる。生産者のページの情報の表を書くため、定義した者(postgres)の権限で動かす。
create function public.producer_replace_hidden_page_photo(
  p_producer_id uuid,
  p_old_path text,
  p_new_path text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hidden_at timestamptz;
  v_pages integer;
  v_articles integer;
begin
  select hidden_at into v_hidden_at
  from public.producer_pages
  where producer_id = p_producer_id
  for update;
  if not found then
    return 'not_found';
  end if;

  if v_hidden_at is null then
    return 'not_hidden';
  end if;

  if p_new_path = p_old_path or not private.producer_new_photo_exists(p_new_path) then
    return 'new_photo_missing';
  end if;

  begin
    update public.producer_pages
    set cover_photo_path = case when cover_photo_path = p_old_path then p_new_path else cover_photo_path end,
        profile_photo_path = case when profile_photo_path = p_old_path then p_new_path else profile_photo_path end
    where producer_id = p_producer_id
      and p_old_path in (cover_photo_path, profile_photo_path);
    get diagnostics v_pages = row_count;

    update public.producer_page_articles
    set photo_path = p_new_path
    where producer_id = p_producer_id
      and photo_path = p_old_path;
    get diagnostics v_articles = row_count;
  exception
    when check_violation then
      return 'invalid';
  end;

  if v_pages + v_articles = 0 then
    return 'not_used';
  end if;
  return 'replaced';
end;
$$;

revoke execute on function public.producer_replace_hidden_page_photo(uuid, text, text) from public;
grant execute on function public.producer_replace_hidden_page_photo(uuid, text, text) to service_role;
