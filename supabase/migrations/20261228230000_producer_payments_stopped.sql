-- Stripe が支払いの受け付けを止めている生産者を、管理者のダッシュボードに示す(Issue #484)。
-- 管理者への通知は、管理者の画面に示す(FR-116、FR-136)。生産者には、今までどおり、メールで通知する(FR-260、IF-083)。

-- 支払いの受け付けが、有効から無効に変わった日時(TRN-036)。有効に戻ると、空にする(TRN-035)。
-- 生産者の今の状態(stripe_payments_enabled)だけでは、売上の受け取りの登録をまだ終えていない生産者と、
-- 登録を終えたあとに止まった生産者を見分けられない。どちらも無効のためである。
-- 役割を付けたときは無効で、一度も有効になっていない生産者では、空のままである。
alter table public.producers
  add column stripe_payments_stopped_at timestamptz,
  add constraint producers_stripe_payments_stopped_at_check
    check (not stripe_payments_enabled or stripe_payments_stopped_at is null);

-- Stripe から読み直した生産者のアカウントの状態を書く関数に、止まった日時の書き込みを足す。
-- 引数、返す値、通知の条件は、変えていない(20261205130000_producer_stripe_account_state.sql)。
-- 止まった日時は、有効から無効に変わったときに入れ、無効のままのときは変えず、有効のときは空にする。
-- 役割が外れた生産者でも記録する(数えるときに除く)。
create or replace function public.producer_sync_stripe_account(
  p_producer_id uuid,
  p_expected_version integer,
  p_payments_enabled boolean,
  p_requirements_due boolean,
  p_notification_id uuid,
  p_deadline timestamptz default null,
  p_payouts_enabled boolean default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.producers;
  v_deadline timestamptz := case when p_requirements_due then p_deadline end;
  v_payouts boolean;
  v_notify boolean;
begin
  if p_expected_version is null or p_payments_enabled is null or p_requirements_due is null
     or p_notification_id is null then
    raise exception '版の番号、支払いの受け付け、求めがあるか、知らせの id は、空にできません';
  end if;

  select * into v_old
  from public.producers
  where id = p_producer_id
  for no key update;

  if not found or v_old.stripe_account_id is null then
    return 'not_found';
  end if;

  if v_old.stripe_state_version <> p_expected_version then
    return 'conflict';
  end if;

  v_payouts := coalesce(p_payouts_enabled, v_old.stripe_payouts_enabled);
  v_notify :=
    (p_requirements_due and not v_old.stripe_requirements_due)
    or (p_requirements_due and v_deadline is not null
        and (v_old.stripe_requirements_deadline is null or v_deadline < v_old.stripe_requirements_deadline))
    or (v_old.stripe_payouts_enabled and not v_payouts)
    or (v_old.stripe_payments_enabled and not p_payments_enabled);

  update public.producers
  set stripe_payments_enabled = p_payments_enabled,
      stripe_payments_stopped_at = case
        when p_payments_enabled then null
        when v_old.stripe_payments_enabled then now()
        else v_old.stripe_payments_stopped_at
      end,
      stripe_requirements_due = p_requirements_due,
      stripe_requirements_deadline = v_deadline,
      stripe_payouts_enabled = v_payouts,
      stripe_state_version = v_old.stripe_state_version + 1,
      stripe_checked_at = now()
  where id = p_producer_id;

  if v_notify then
    insert into public.sent_notifications (id, kind, recipient_producer_id)
    values (p_notification_id, 'producer_stripe_requirements', p_producer_id);
    insert into public.producer_stripe_notices (
      notification_id, producer_id, payments_enabled, requirements_due, requirements_deadline, payouts_enabled
    )
    values (p_notification_id, p_producer_id, p_payments_enabled, p_requirements_due, v_deadline, v_payouts);
    return 'notified';
  end if;
  return 'synced';
end;
$$;

-- 管理者のダッシュボード(SCR-046)に示す、Stripe が支払いの受け付けを止めている生産者の数(FR-136)。
-- 数えるのは、支払いの受け付けが有効になったあとに無効になり、役割が外れていない生産者である。
-- 売上の受け取りの登録をまだ終えていない生産者(一度も有効になっていない)と、役割が外れた生産者は数えない。
-- ログインを終えた管理者でないときは、0 を返す。生産者の表を読むため、定義した者(postgres)の権限で動かす。
create function public.producer_count_payments_stopped()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.producers p
  where p.stripe_payments_stopped_at is not null
    and p.removed_at is null
    and private.account_current_admin_id() is not null;
$$;

grant execute on function public.producer_count_payments_stopped() to authenticated;

-- 生産者の一覧(SCR-047)と生産者の詳細(SCR-048)の読み取りに、止まった日時を足す。
-- 返す列を変えるため、作り直す。足した列は最後に置き、前のコードは、足した列を読まないだけで動く。
drop function public.producer_list_producers();

create function public.producer_list_producers()
returns table (
  producer_id uuid,
  email text,
  role_granted_at timestamptz,
  removed_at timestamptz,
  stripe_payments_stopped_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, u.email::text, p.created_at, p.removed_at, p.stripe_payments_stopped_at
  from public.producers p
  join public.members m on m.id = p.member_id
  left join auth.users u on u.id = m.auth_user_id
  where private.account_current_admin_id() is not null
  order by p.created_at desc, p.id;
$$;

grant execute on function public.producer_list_producers() to authenticated;

drop function public.producer_get_detail(uuid);

create function public.producer_get_detail(p_producer_id uuid)
returns table (
  producer_id uuid,
  email text,
  terms_agreed_at timestamptz,
  role_granted_at timestamptz,
  removed_at timestamptz,
  application_fee_percent numeric,
  stripe_account_id text,
  stripe_payments_enabled boolean,
  stripe_requirements_due boolean,
  stripe_requirements_deadline timestamptz,
  stripe_payouts_enabled boolean,
  stripe_checked_at timestamptz,
  viewer_is_owner boolean,
  stripe_payments_stopped_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    u.email::text,
    p.terms_agreed_at,
    p.created_at,
    p.removed_at,
    p.application_fee_percent,
    p.stripe_account_id,
    p.stripe_payments_enabled,
    p.stripe_requirements_due,
    p.stripe_requirements_deadline,
    p.stripe_payouts_enabled,
    p.stripe_checked_at,
    a.role = 'owner',
    p.stripe_payments_stopped_at
  from public.producers p
  join public.members m on m.id = p.member_id
  left join auth.users u on u.id = m.auth_user_id
  join public.admins a on a.id = private.account_current_admin_id()
  where p.id = p_producer_id;
$$;

grant execute on function public.producer_get_detail(uuid) to authenticated;
