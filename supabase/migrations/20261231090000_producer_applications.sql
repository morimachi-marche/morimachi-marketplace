-- 出店の申し込み(Issue #434)で使う表と関数。
-- 出店したい人が、出店の案内のページ(/join)から、ログインせずに申し込む。申し込みでは、アカウントも生産者の役割も作らない。
-- 管理者は、管理者の画面(/admin/producers/applications)で申し込みを読み、招待を送る(FR-001)か、招待しないかを選ぶ。
-- 申し込んだ人にも管理者にも、申し込みのメールは送らない。申し込みから出るメールは、管理者が送る招待だけである。
-- データを持つのは「生産者」である(SYS-034)。

-- 出店の申し込み。1回の申し込みごとに、1件。
-- 4つの欄の長さは、Next.js のアプリの検証と同じにする(SYS-017)。
-- shop_name は、店の名前か、店の名前がない人の仕事の内容(「農作物の販売」など)である。
-- result は、まだ対応していない(空)、招待を送った(invited)、招待しない(declined)のどれかである。
-- 状態遷移は、空 → invited、空 → declined の2つだけで、戻す操作はない。
-- 書き込みは、下の関数だけが行う。どのロールにも、表の権限を付けない。
create table public.producer_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_name text not null
    constraint producer_applications_applicant_name_check
      check (
        btrim(applicant_name) = applicant_name
        and char_length(applicant_name) between 1 and 50
        and applicant_name !~ '[\r\n]'
      ),
  shop_name text not null
    constraint producer_applications_shop_name_check
      check (
        btrim(shop_name) = shop_name
        and char_length(shop_name) between 1 and 50
        and shop_name !~ '[\r\n]'
      ),
  -- 小文字にそろえ、前後の空白を除いた値を持つ(招待(producer_invitations)と同じ形)。
  email text not null
    constraint producer_applications_email_check
      check (email = lower(btrim(email)) and email like '_%@_%' and char_length(email) <= 254),
  items text not null
    constraint producer_applications_items_check
      check (btrim(items) = items and char_length(items) between 1 and 500 and items !~ '\r'),
  applied_at timestamptz not null default now(),
  result text
    constraint producer_applications_result_check check (result in ('invited', 'declined')),
  handled_at timestamptz,
  handled_by_admin_id uuid references public.admins (id),
  -- 送った招待(ENT-006)。同じメールアドレスの、まだ受けられていない招待があるときは、その招待を指す。
  invitation_id uuid references public.producer_invitations (id),
  constraint producer_applications_handled_check
    check (
      (result is null) = (handled_at is null)
      and (result is null) = (handled_by_admin_id is null)
    ),
  constraint producer_applications_invitation_check
    check ((result is not distinct from 'invited') = (invitation_id is not null))
);

-- まだ対応していない申し込みは、1つのメールアドレスに1件だけにする(続けての送信と、二重の送信を1件にする)。
create unique index producer_applications_one_open_idx
  on public.producer_applications (email) where result is null;

create index producer_applications_applied_at_idx on public.producer_applications (applied_at);

alter table public.producer_applications enable row level security;

-- 申し込みを削除する時刻を返す。この時刻になった申し込みは、残す期間を過ぎている。
-- 対応した申し込みは、対応した日の翌日から数えて30日、まだ対応していない申し込みは、届いた日の翌日から数えて1年残す。
-- 日は、日本時間で数える。
create function private.producer_application_delete_from(p_applied_at timestamptz, p_handled_at timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (
    case
      when p_handled_at is not null then (p_handled_at at time zone 'Asia/Tokyo')::date + 30
      else ((p_applied_at at time zone 'Asia/Tokyo')::date + interval '1 year')::date
    end + 1
  )::timestamp at time zone 'Asia/Tokyo';
$$;

revoke execute on function private.producer_application_delete_from(timestamptz, timestamptz) from public;

-- 出店を申し込む。Next.js のアプリが、人のブラウザからの送信かを確かめたあと(AUTH-042)、シークレットキーで呼ぶ(AUTH-041)。
-- anon に付けないのは、bot 判定を通らずに、ブラウザから直接呼ばれることを防ぐためである。
-- (1) 4つの欄の形を確かめる。メールアドレスは、小文字にそろえ、前後の空白を除く。
-- (2) サイト全体のロックを取る。同時に届いても、件数の上限を超えないためである。
-- (3) 24時間に受け付けた申し込みが50件あれば、断る。管理者の一覧が、機械の送信で埋まることを防ぐ。
--     同じメールアドレスの申し込みがあるかより先に確かめる。あとに確かめると、上限に達している間、返る値の違いで、
--     そのメールアドレスの申し込みがあるかが分かるためである。
-- (4) 同じメールアドレスの、残す期間を過ぎた申し込みが、まだ削除されていなければ、ここで削除する。
--     期限どおりに削除されたときと、同じ結果にするためである(NFR-023)。
-- (5) まだ対応していない申し込みが、同じメールアドレスになければ、保存する。あるときは、保存しない。
--     管理者が、その申し込みに対応している途中のときは、終わるのを待つ(on conflict が、一意の索引で待つ)。
-- 返す値: accepted(受け付けた。同じメールアドレスの申し込みがあって、保存しなかったときも、同じ値を返す)、
-- closed(24時間に受け付ける件数に達している)、invalid(欄の形が違う)。
-- 表の権限をどのロールにも付けていないため、定義した者(postgres)の権限で動かす。
create function public.producer_submit_application(
  p_applicant_name text,
  p_shop_name text,
  p_email text,
  p_items text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
begin
  -- 欄が null のときは、条件が null になるため、is not true で断る。
  if (
    btrim(p_applicant_name) = p_applicant_name
    and char_length(p_applicant_name) between 1 and 50
    and p_applicant_name !~ '[\r\n]'
    and btrim(p_shop_name) = p_shop_name
    and char_length(p_shop_name) between 1 and 50
    and p_shop_name !~ '[\r\n]'
    and v_email like '_%@_%'
    and char_length(v_email) <= 254
    and btrim(p_items) = p_items
    and char_length(p_items) between 1 and 500
    and p_items !~ '\r'
  ) is not true then
    return 'invalid';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('producer_applications', 0));

  if (
    select count(*)
    from public.producer_applications
    where applied_at > now() - interval '24 hours'
  ) >= 50 then
    return 'closed';
  end if;

  delete from public.producer_applications
  where email = v_email
    and result is null
    and private.producer_application_delete_from(applied_at, handled_at) <= now();

  insert into public.producer_applications (applicant_name, shop_name, email, items)
  values (p_applicant_name, p_shop_name, v_email, p_items)
  on conflict (email) where result is null do nothing;

  return 'accepted';
end;
$$;

revoke execute on function public.producer_submit_application(text, text, text, text) from public;
grant execute on function public.producer_submit_application(text, text, text, text) to service_role;

-- まだ対応していない申し込みを、届いた日時の古い順に返す。
-- 残す期間を過ぎた申し込みは、まだ削除されていなくても返さない(NFR-023)。
-- 管理者だけが読める。Next.js のアプリが、その人のログインの状態で呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、行を返さない。
create function public.producer_list_open_applications()
returns table (
  application_id uuid,
  applicant_name text,
  shop_name text,
  email text,
  items text,
  applied_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.applicant_name, a.shop_name, a.email, a.items, a.applied_at
  from public.producer_applications a
  where private.account_current_admin_id() is not null
    and a.result is null
    and private.producer_application_delete_from(a.applied_at, a.handled_at) > now()
  order by a.applied_at, a.id;
$$;

revoke execute on function public.producer_list_open_applications() from public;
grant execute on function public.producer_list_open_applications() to authenticated;

-- 対応した申し込みを、対応した日時の新しい順に返す。result は、invited(招待を送った)か、declined(招待しない)である。
-- 残す期間を過ぎた申し込みを返さないことと、読める人は、上の関数と同じである。
create function public.producer_list_handled_applications()
returns table (
  application_id uuid,
  applicant_name text,
  shop_name text,
  email text,
  items text,
  applied_at timestamptz,
  result text,
  handled_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.applicant_name, a.shop_name, a.email, a.items, a.applied_at, a.result, a.handled_at
  from public.producer_applications a
  where private.account_current_admin_id() is not null
    and a.result is not null
    and private.producer_application_delete_from(a.applied_at, a.handled_at) > now()
  order by a.handled_at desc, a.id;
$$;

revoke execute on function public.producer_list_handled_applications() from public;
grant execute on function public.producer_list_handled_applications() to authenticated;

-- ダッシュボード(SCR-046)の「対応が必要なもの」に示す、まだ対応していない申し込みの数(FR-136)。
-- producer_list_open_applications と同じ条件で数える。管理者だけが読める。ログインを終えた管理者でないときは、0 を返す。
create function public.producer_count_open_applications()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.producer_applications a
  where private.account_current_admin_id() is not null
    and a.result is null
    and private.producer_application_delete_from(a.applied_at, a.handled_at) > now();
$$;

revoke execute on function public.producer_count_open_applications() from public;
grant execute on function public.producer_count_open_applications() to authenticated;

-- 申し込みの行を排他で押さえ、管理者が対応できる申し込みかを返す。招待を送る関数と、招待しない関数が使う。
-- 2人の管理者が同時に操作したときは、あとの操作が、ここで先の操作の終わりを待つ。
-- 返す値: open(対応できる)、already_handled(すでに対応した)、not_found(ない。残す期間を過ぎた申し込みを含む。NFR-023)。
create function private.producer_lock_application(p_application_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_application public.producer_applications%rowtype;
begin
  select * into v_application
  from public.producer_applications
  where id = p_application_id
  for update;

  if not found
    or private.producer_application_delete_from(v_application.applied_at, v_application.handled_at) <= now()
  then
    return 'not_found';
  end if;

  if v_application.result is not null then
    return 'already_handled';
  end if;

  return 'open';
end;
$$;

revoke execute on function private.producer_lock_application(uuid) from public;

-- 申し込んだ人に、生産者の招待を送る(FR-001)。Next.js のアプリが、シークレットキーで呼ぶ(AUTH-041)。
-- 招待の作成と、申し込みを対応済みにする書き込みを、1つのトランザクションで行う。どちらかだけが残らないためである。
-- 招待は、「森びと管理」の招待のフォームと同じ関数(producer_send_invitation)で作る。送り先は、申し込みの記録から読み、引数では受け取らない。
-- (1) この画面が、ログインを終えた、外されていない管理者であることを確かめる。
-- (2) 申し込みの行を押さえ、まだ対応していないことを確かめる。
-- (3) 招待を送る。断られたときは、申し込みを変えずに、断られた理由を返す。
-- (4) 申し込みに、結果、日時、管理者、送った招待を書く。
-- 返す値: sent(送る通知を記録した)、admin_email、already_producer(producer_send_invitation と同じ)、
-- already_handled(すでに対応した)、not_found(ない)、rejected(この画面が、ログインを終えた管理者でない)。
create function public.producer_invite_applicant(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_application_id uuid,
  p_link_id uuid,
  p_token_hash bytea,
  p_expires_at timestamptz,
  p_notification_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_status text;
  v_email text;
  v_invitation_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return 'rejected';
  end if;

  v_status := private.producer_lock_application(p_application_id);
  if v_status <> 'open' then
    return v_status;
  end if;

  select email into strict v_email
  from public.producer_applications
  where id = p_application_id;

  v_status := public.producer_send_invitation(
    p_session_id, p_auth_user_id, v_email, p_link_id, p_token_hash, p_expires_at, p_notification_id
  );
  if v_status <> 'sent' then
    return v_status;
  end if;

  -- 送った招待は、いま出したリンクが指す招待である。
  select producer_invitation_id into strict v_invitation_id
  from public.expiring_links
  where id = p_link_id;

  update public.producer_applications
  set result = 'invited',
      handled_at = now(),
      handled_by_admin_id = v_admin_id,
      invitation_id = v_invitation_id
  where id = p_application_id;

  return 'sent';
end;
$$;

revoke execute on function public.producer_invite_applicant(uuid, uuid, uuid, uuid, bytea, timestamptz, uuid) from public;
grant execute on function public.producer_invite_applicant(uuid, uuid, uuid, uuid, bytea, timestamptz, uuid)
  to service_role;

-- 申し込んだ人を招待しないことを記録する。申し込んだ人には、何も送らない。
-- Next.js のアプリが、シークレットキーで呼ぶ(AUTH-041)。
-- 返す値: declined(記録した)、already_handled(すでに対応した)、not_found(ない)、
-- rejected(この画面が、ログインを終えた管理者でない)。
create function public.producer_decline_application(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_application_id uuid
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

  v_status := private.producer_lock_application(p_application_id);
  if v_status <> 'open' then
    return v_status;
  end if;

  update public.producer_applications
  set result = 'declined',
      handled_at = now(),
      handled_by_admin_id = v_admin_id
  where id = p_application_id;

  return 'declined';
end;
$$;

revoke execute on function public.producer_decline_application(uuid, uuid, uuid) from public;
grant execute on function public.producer_decline_application(uuid, uuid, uuid) to service_role;

-- 残す期間を過ぎた申し込みを、行ごと削除し、削除した数を返す。1日1回の定期実行の処理が、シークレットキーで呼ぶ。
-- 行ごと削除するのは、お金にも、措置の記録にも関わらず、招待したことは、招待(ENT-006)に残るためである。
-- p_limit は、1回に削除する件数の上限で、残りは、次の回に回す(OPS-031)。
-- ほかの処理が押さえている行は、待たずに飛ばし、次の回に回す。
create function public.producer_delete_expired_applications(p_limit integer)
returns integer
language sql
security definer
set search_path = ''
as $$
  with expired as (
    select id
    from public.producer_applications
    where private.producer_application_delete_from(applied_at, handled_at) <= now()
    order by applied_at
    limit p_limit
    for update skip locked
  ),
  deleted as (
    delete from public.producer_applications a
    using expired
    where a.id = expired.id
    returning 1
  )
  select count(*)::integer from deleted;
$$;

revoke execute on function public.producer_delete_expired_applications(integer) from public;
grant execute on function public.producer_delete_expired_applications(integer) to service_role;

-- 新しく出店した生産者(出店の案内のページ)。ページを公開している生産者を、生産者の役割が付いた日時の新しい順に返す。
-- 並ぶ人の条件と、カードの中身は、生産者の一覧(producer_list_public。FR-296)と同じ関数で読む。違うのは、並ぶ順だけである。
-- p_limit は、読む件数(1〜100)である。
-- だれでも呼べる。生産者の表(役割が付いた日時)を読むため、定義した者(postgres)の権限で動かす。
-- 役割が付いた日時は、返さない。
create function public.producer_list_public_newest(p_limit integer)
returns table (
  producer_id uuid,
  display_name text,
  offerings text,
  introduction_head text,
  profile_photo_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.producer_id, m.display_name, m.offerings, m.introduction_head, m.profile_photo_path
  from (
    select p.id, p.created_at
    from public.producers p
    where private.producer_page_is_public(p.id)
    order by p.created_at desc, p.id
    limit least(greatest(p_limit, 1), 100)
  ) n
  cross join lateral private.producer_list_public_matching(now(), null, array[n.id], 1, 0) m
  order by n.created_at desc, n.id;
$$;

revoke execute on function public.producer_list_public_newest(integer) from public;
grant execute on function public.producer_list_public_newest(integer) to anon, authenticated;
