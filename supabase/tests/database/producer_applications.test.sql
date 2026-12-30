-- 出店の申し込み(Issue #434)の表と関数を確かめる。
-- ログインしている人のリクエストは、ロールを authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(86);

-- 表と関数の権限(AUTH-039〜AUTH-041、TST-036)。
select ok(
  bool_and(
    not has_table_privilege(r, 'public.producer_applications', 'select, insert, update, delete, truncate')
    and not has_any_column_privilege(r, 'public.producer_applications', 'select, insert, update')
  ),
  '申し込みの表は、anon、authenticated、service_role のどれからも、読み書きできない'
)
from unnest(array['anon', 'authenticated', 'service_role']) r;
select ok(
  (select relrowsecurity from pg_class where oid = 'public.producer_applications'::regclass)
  and not exists (select 1 from pg_policy where polrelid = 'public.producer_applications'::regclass),
  '申し込みの表は、RLS が有効で、行を通すポリシーがない'
);
select ok(
  bool_and(
    has_function_privilege('service_role', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
  ),
  '申し込む関数、招待を送る関数、招待しない関数、削除する関数は、service_role だけが呼べる(ブラウザから直接呼べない)'
)
from unnest(array[
  'public.producer_submit_application(text, text, text, text)',
  'public.producer_invite_applicant(uuid, uuid, uuid, uuid, bytea, timestamptz, uuid)',
  'public.producer_decline_application(uuid, uuid, uuid)',
  'public.producer_delete_expired_applications(integer)'
]::regprocedure[]) f;
select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '管理者が読む関数は、authenticated だけが呼べる'
)
from unnest(array[
  'public.producer_list_open_applications()',
  'public.producer_list_handled_applications()',
  'public.producer_count_open_applications()'
]::regprocedure[]) f;
select ok(
  bool_and(
    not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '中で使う関数は、どのロールからも呼べない'
)
from unnest(array[
  'private.producer_application_delete_from(timestamptz, timestamptz)',
  'private.producer_lock_application(uuid)'
]::regprocedure[]) f;

-- 用意: オーナー O(ログインを終えた a1、ログインの途中 a2)、スタッフ S(b1)、外したスタッフ R(c1)、会員 M(d1)、生産者 P(e1)。
delete from public.login_sessions;
delete from public.producer_applications;
delete from public.producer_page_hide_records;
delete from public.producer_fee_rate_changes;
delete from public.producer_stripe_notices;
delete from public.sent_notifications;
delete from public.second_factor_removals;
delete from public.expiring_links;
delete from public.products;
delete from public.producers;
delete from public.producer_invitations;
delete from public.members;
delete from public.admins;
delete from auth.mfa_factors;
delete from auth.sessions;
delete from auth.users;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.com'),
  ('00000000-0000-0000-0000-0000000000b1', 'staff@example.com'),
  ('00000000-0000-0000-0000-0000000000c1', 'removed@example.com'),
  ('00000000-0000-0000-0000-0000000000d1', 'member@example.com'),
  ('00000000-0000-0000-0000-0000000000e1', 'producer@example.com');
insert into public.admins (id, auth_user_id, role, removed_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'owner', null),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b1', 'staff', null),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c1', 'staff', now());
insert into public.members (id, auth_user_id, terms_agreed_at) values
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1', now()),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e1', now());
insert into public.producer_invitations (id, email, invited_by_admin_id, accepted_at) values
  ('20000000-0000-0000-0000-000000000001', null, '00000000-0000-0000-0000-0000000000a2', now());
insert into public.producers (id, member_id, invitation_id, terms_agreed_at) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000e2',
   '20000000-0000-0000-0000-000000000001', now());
insert into auth.sessions (id, user_id, aal) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'aal1'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'aal1'),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now()),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', null),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', now()),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', now()),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', null),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', now());

-- 申し込む道具。確かめる欄だけを変えて呼ぶ。
create function pg_temp.submit(
  p_email text, p_name text default '見本 太郎', p_shop text default '見本商店', p_items text default 'コーヒー豆'
) returns text language sql as $$
  select public.producer_submit_application(p_name, p_shop, p_email, p_items)
$$;
-- 申し込みを、日時を決めて直接置く道具。店の名前で見分ける。
create function pg_temp.add(p_shop text, p_applied_at timestamptz, p_result text default null, p_handled_at timestamptz default null)
returns void language sql as $$
  insert into public.producer_applications (
    applicant_name, shop_name, email, items, applied_at, result, handled_at, handled_by_admin_id, invitation_id
  )
  values (
    '見本 太郎', p_shop, p_shop || '@example.com', 'コーヒー豆', p_applied_at, p_result, p_handled_at,
    case when p_result is not null then '00000000-0000-0000-0000-0000000000a2'::uuid end,
    case when p_result = 'invited' then '20000000-0000-0000-0000-000000000001'::uuid end
  );
$$;
create function pg_temp.aid(p_shop text) returns uuid language sql stable security definer as $$
  select coalesce(
    (select id from public.producer_applications where shop_name = p_shop order by applied_at desc limit 1),
    '99999999-0000-0000-0000-000000000000'
  )
$$;
-- 管理者の操作。p_session はセッションの末尾2文字。アカウントは、セッションの持ち主にする。p_link は、リンクと通知の番号。
create function pg_temp.invite(p_session text, p_shop text, p_link integer) returns text language sql as $$
  select public.producer_invite_applicant(
    s.id, s.user_id, pg_temp.aid(p_shop), ('40000000-0000-0000-0000-' || lpad(p_link::text, 12, '0'))::uuid,
    decode(lpad(p_link::text, 4, '0'), 'hex'), now() + interval '1 hour',
    ('50000000-0000-0000-0000-' || lpad(p_link::text, 12, '0'))::uuid
  )
  from auth.sessions s
  where s.id = ('10000000-0000-0000-0000-0000000000' || p_session)::uuid;
$$;
create function pg_temp.decline(p_session text, p_shop text) returns text language sql as $$
  select public.producer_decline_application(s.id, s.user_id, pg_temp.aid(p_shop))
  from auth.sessions s
  where s.id = ('10000000-0000-0000-0000-0000000000' || p_session)::uuid;
$$;
create function pg_temp.act(p_session text) returns void language sql security definer as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', s.user_id, 'session_id', s.id, 'role', 'authenticated', 'aal', s.aal
  )::text, true)
  from auth.sessions s
  where s.id = ('10000000-0000-0000-0000-0000000000' || p_session)::uuid;
$$;
-- 管理者が読む3つの関数の結果(店の名前の並びと件数)を、1つの文字列で返す道具。
create function pg_temp.seen() returns text language sql as $$
  select coalesce((
      select string_agg(l.shop_name, ',' order by l.n)
      from (select shop_name, row_number() over () as n from public.producer_list_open_applications()) l
    ), '')
    || ' / ' || coalesce((
      select string_agg(l.shop_name, ',' order by l.n)
      from (select shop_name, row_number() over () as n from public.producer_list_handled_applications()) l
    ), '')
    || ' / ' || public.producer_count_open_applications();
$$;
create function pg_temp.row_count() returns integer language sql stable security definer as $$
  select count(*)::integer from public.producer_applications
$$;

-- 店の名前が again の申し込みを、渡した形に変える書き込みが、表の check で断られるかを返す。
create function pg_temp.refused(p_change text) returns boolean language plpgsql as $$
begin
  execute format('update public.producer_applications set %s where shop_name = %L', p_change, 'again');
  return false;
exception when check_violation then
  return true;
end;
$$;

-- 申し込む: 欄の形。
select is(pg_temp.submit(null), 'invalid', 'メールアドレスがない申し込みは、受け付けない');
select is(pg_temp.submit('  '), 'invalid', 'メールアドレスが空白だけの申し込みは、受け付けない');
select is(pg_temp.submit('example.com'), 'invalid', '@ のないメールアドレスは、受け付けない');
select is(pg_temp.submit(repeat('a', 243) || '@example.com'), 'invalid', '255文字のメールアドレスは、受け付けない');
select is(pg_temp.submit('a@example.com', p_name => null), 'invalid', '名前がない申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_name => ''), 'invalid', '名前が空の申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_name => ' 見本'), 'invalid', '名前の前に空白がある申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_name => repeat('あ', 51)), 'invalid', '名前が51文字の申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_name => E'見本\n太郎'), 'invalid', '名前に改行がある申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_shop => null), 'invalid', '店の名前か仕事の内容がない申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_shop => ''), 'invalid', '店の名前か仕事の内容が空の申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_shop => '見本 '), 'invalid', '店の名前の後ろに空白がある申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_shop => repeat('あ', 51)), 'invalid', '店の名前が51文字の申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_shop => E'見本\n商店'), 'invalid', '店の名前に改行がある申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_items => null), 'invalid', '商品やサービスがない申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_items => ''), 'invalid', '商品やサービスが空の申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_items => ' 豆'), 'invalid', '商品やサービスの前に空白がある申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_items => repeat('あ', 501)), 'invalid', '商品やサービスが501文字の申し込みは、受け付けない');
select is(pg_temp.submit('a@example.com', p_items => E'豆\r\n野菜'), 'invalid', '商品やサービスに CR がある申し込みは、受け付けない');
select is(pg_temp.row_count(), 0, '断ったときは、保存しない');

-- 申し込む: 保存する中身。アカウント、会員、招待、通知は作らない。
select is(
  pg_temp.submit(' First@Example.com ', repeat('な', 50), repeat('店', 50), E'豆\n' || repeat('あ', 498)), 'accepted',
  '長さの上限までの欄と、改行のある商品やサービスで、申し込める'
);
select row_eq(
  $$select applicant_name, shop_name, email, items, applied_at = now(), result, handled_at, handled_by_admin_id, invitation_id
    from public.producer_applications$$,
  row(repeat('な', 50), repeat('店', 50), 'first@example.com'::text, E'豆\n' || repeat('あ', 498), true, null::text,
    null::timestamptz, null::uuid, null::uuid),
  '4つの欄と届いた日時を、まだ対応していない申し込みとして保存する。メールアドレスは、小文字にそろえ、前後の空白を除く'
);
select row_eq(
  $$select (select count(*) from auth.users), (select count(*) from public.members), (select count(*) from public.producers),
      (select count(*) from public.producer_invitations), (select count(*) from public.sent_notifications)$$,
  row(5::bigint, 2::bigint, 1::bigint, 1::bigint, 0::bigint),
  '申し込みでは、アカウント、会員、生産者、招待、通知のどれも作らない'
);
select is(pg_temp.submit(repeat('a', 242) || '@example.com'), 'accepted', '254文字のメールアドレスで、申し込める');

-- 同じメールアドレスの、まだ対応していない申し込みは、1件だけにする。
select is(pg_temp.submit('FIRST@example.com', p_shop => '2回目'), 'accepted', '同じメールアドレスの2回目にも、同じ値を返す');
select row_eq(
  $$select count(*), min(shop_name) from public.producer_applications where email = 'first@example.com'$$,
  row(1::bigint, repeat('店', 50)), '2回目は保存せず、1回目の中身も変えない'
);

-- 24時間に受け付けるのは、サイト全体で50件までである。
delete from public.producer_applications;
select pg_temp.add('old', now() - interval '24 hours');
select pg_temp.add('full' || n, now() - interval '23 hours 59 minutes') from generate_series(1, 48) n;
select pg_temp.add('done', now() - interval '1 hour', 'declined', now());
select is(
  pg_temp.submit('fifty@example.com'), 'accepted',
  '24時間に49件(対応した申し込みを含み、ちょうど24時間前の申し込みを含まない)のときは、50件目を受け付ける'
);
select is(pg_temp.submit('over@example.com'), 'closed', '51件目は、受け付けない');
select is(
  pg_temp.submit('fifty@example.com'), 'closed',
  '上限に達している間は、すでに申し込みのあるメールアドレスにも、同じ値を返す(申し込みがあるかを教えない)'
);
select is(pg_temp.row_count(), 51, '断ったときは、保存しない(24時間より前の1件と、50件)');
update public.producer_applications set applied_at = now() - interval '24 hours' where shop_name = 'full1';
select is(pg_temp.submit('over@example.com'), 'accepted', '24時間たった申し込みは数えないため、また受け付ける');

-- 管理者が読む。まだ対応していない申し込みは古い順、対応した申し込みは対応した日時の新しい順である。
delete from public.producer_applications;
select pg_temp.add('second', now() - interval '1 day');
select pg_temp.add('first', now() - interval '2 days');
select pg_temp.add('done1', now() - interval '4 days', 'declined', now() - interval '3 days');
select pg_temp.add('done2', now() - interval '5 days', 'invited', now() - interval '1 day');
do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = pg_my_temp_schema() loop
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
set local role authenticated;
select pg_temp.act('a1');
select is(pg_temp.seen(), 'first,second / done2,done1 / 2', 'オーナーは、まだ対応していない申し込み、対応した申し込み、件数を読める');
select pg_temp.act('b1');
select is(pg_temp.seen(), 'first,second / done2,done1 / 2', 'スタッフも、同じものを読める');
select row_eq(
  $$select applicant_name, shop_name, email, items, applied_at from public.producer_list_open_applications() limit 1$$,
  row('見本 太郎'::text, 'first'::text, 'first@example.com'::text, 'コーヒー豆'::text, now() - interval '2 days'),
  'まだ対応していない申し込みの、4つの欄と届いた日時を返す'
);
select row_eq(
  $$select applicant_name, email, items, applied_at, result, handled_at from public.producer_list_handled_applications() limit 1$$,
  row('見本 太郎'::text, 'done2@example.com'::text, 'コーヒー豆'::text, now() - interval '5 days', 'invited'::text, now() - interval '1 day'),
  '対応した申し込みの、欄、結果、対応した日時を返す'
);
select pg_temp.act('a2');
select is(pg_temp.seen(), ' /  / 0', 'ログインの途中の管理者は、読めない');
select pg_temp.act('c1');
select is(pg_temp.seen(), ' /  / 0', '外したスタッフは、読めない');
select pg_temp.act('d1');
select is(pg_temp.seen(), ' /  / 0', '会員は、読めない');
select pg_temp.act('e1');
select is(pg_temp.seen(), ' /  / 0', '生産者は、読めない');
select set_config('request.jwt.claims', '{}', true);
select is(pg_temp.seen(), ' /  / 0', 'ログインの状態がないリクエストは、読めない');
reset role;

-- 招待を送る: 断るとき。申し込みは変えない。
select is(pg_temp.invite('a2', 'first', 1), 'rejected', 'ログインの途中の管理者は、招待を送れない');
select is(pg_temp.invite('c1', 'first', 1), 'rejected', '外したスタッフは、招待を送れない');
select is(pg_temp.invite('e1', 'first', 1), 'rejected', '生産者は、招待を送れない');
select is(pg_temp.invite('e1', 'nothing', 1), 'rejected', '管理者でない人には、申し込みがあるかを教えない');
select is(pg_temp.invite('a1', 'nothing', 1), 'not_found', '記録にない申し込みには、招待を送れない');
select is(pg_temp.invite('a1', 'done1', 1), 'already_handled', '招待しないとした申し込みには、招待を送れない');
select pg_temp.add('staff', now());
select pg_temp.add('producer', now());
select is(pg_temp.invite('a1', 'staff', 1), 'admin_email', '管理者のメールアドレスには、招待を送らない(FR-004)');
select is(pg_temp.invite('a1', 'producer', 1), 'already_producer', '生産者の会員のメールアドレスには、招待を送らない(ENT-005)');
select row_eq(
  $$select (select count(*) from public.producer_applications where result is null),
      (select count(*) from public.producer_invitations), (select count(*) from public.expiring_links),
      (select count(*) from public.sent_notifications)$$,
  row(4::bigint, 1::bigint, 0::bigint, 0::bigint),
  '断ったときは、申し込みを変えず、招待、リンク、通知のどれも作らない'
);

-- 招待を送る: 招待の作成と、申し込みを対応済みにする書き込みを、一緒に行う。
select is(pg_temp.invite('b1', 'first', 1), 'sent', '管理者は、申し込んだ人に招待を送れる(FR-001)');
select row_eq(
  $$select a.result, a.handled_at = now(), a.handled_by_admin_id, i.email, i.invited_by_admin_id, l.id, n.id, n.kind
    from public.producer_applications a
    join public.producer_invitations i on i.id = a.invitation_id
    join public.expiring_links l on l.producer_invitation_id = i.id
    join public.sent_notifications n on n.recipient_link_id = l.id
    where a.shop_name = 'first'$$,
  row('invited'::text, true, '00000000-0000-0000-0000-0000000000b2'::uuid, 'first@example.com'::text,
    '00000000-0000-0000-0000-0000000000b2'::uuid, '40000000-0000-0000-0000-000000000001'::uuid,
    '50000000-0000-0000-0000-000000000001'::uuid, 'producer_invitation'::text),
  '申し込みに、結果、日時、管理者、送った招待を書く。招待は、申し込みのメールアドレスに、リンクと通知と一緒に作る'
);
select is(
  (select count(*)::integer from public.producer_applications where result is null), 3, 'ほかの申し込みは、変えない'
);
select is(pg_temp.invite('a1', 'first', 2), 'already_handled', '招待を送った申し込みには、もう一度は送れない');
select is(pg_temp.decline('a1', 'first'), 'already_handled', '招待を送った申し込みは、招待しないに変えられない');
select is((select count(*)::integer from public.expiring_links), 1, '断ったときは、新しいリンクを作らない');

-- 「森びと管理」のフォームから、先に招待を送っていたときは、その招待を使う(送り直しになる。FR-219)。
select is(
  public.producer_send_invitation('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    'second@example.com', '40000000-0000-0000-0000-000000000003', '\x03', now() + interval '1 hour',
    '50000000-0000-0000-0000-000000000003'),
  'sent', '用意: 申し込んだ人に、招待のフォームから、先に招待を送る'
);
select is(pg_temp.invite('a1', 'second', 4), 'sent', '先に招待を送ったメールアドレスの申し込みにも、招待を送れる');
select row_eq(
  $$select count(distinct i.id), count(l.id), count(l.id) filter (where l.revoked_at is null), bool_and(a.invitation_id = i.id)
    from public.producer_invitations i
    join public.expiring_links l on l.producer_invitation_id = i.id
    cross join (select invitation_id from public.producer_applications where shop_name = 'second') a
    where i.email = 'second@example.com'$$,
  row(1::bigint, 2::bigint, 1::bigint, true),
  '招待は1件のままで、新しいリンクだけが使え、申し込みは、その招待を指す'
);

-- 招待しない。
select is(pg_temp.decline('a2', 'staff'), 'rejected', 'ログインの途中の管理者は、招待しないを選べない');
select is(pg_temp.decline('d1', 'staff'), 'rejected', '会員は、招待しないを選べない');
select is(pg_temp.decline('a1', 'nothing'), 'not_found', '記録にない申し込みは、招待しないにできない');
select is(pg_temp.decline('a1', 'staff'), 'declined', '管理者は、招待しないを選べる');
select row_eq(
  $$select a.result, a.handled_at = now(), a.handled_by_admin_id, a.invitation_id,
      (select count(*) from public.sent_notifications), (select count(*) from public.producer_applications where result is null)
    from public.producer_applications a where a.shop_name = 'staff'$$,
  row('declined'::text, true, '00000000-0000-0000-0000-0000000000a2'::uuid, null::uuid, 3::bigint, 1::bigint),
  '結果、日時、管理者を書き、通知は作らず、ほかの申し込みは変えない'
);
select is(pg_temp.submit('staff@example.com', p_shop => 'again'), 'accepted', '対応したあとは、同じメールアドレスで、もう一度申し込める');
select is(
  (select count(*)::integer from public.producer_applications where email = 'staff@example.com'), 2, '対応した申し込みとは別の1件になる'
);

-- 表の決まり(関数を通さない書き込みも、断る)。
select ok(
  pg_temp.refused($$result = 'later', handled_at = now(), handled_by_admin_id = '00000000-0000-0000-0000-0000000000a2'$$),
  '表も、決めていない結果を断る'
);
select ok(
  (
    select bool_and(pg_temp.refused(change))
    from unnest(array[
      $$applicant_name = ''$$, $$applicant_name = ' 名'$$, $$applicant_name = repeat('あ', 51)$$, $$applicant_name = E'名\n前'$$,
      $$shop_name = ''$$, $$shop_name = ' 店'$$, $$shop_name = repeat('あ', 51)$$, $$shop_name = E'店\n名'$$,
      $$email = 'Again@example.com'$$, $$email = ' a@example.com'$$, $$email = 'example.com'$$,
      $$email = repeat('a', 243) || '@example.com'$$,
      $$items = ''$$, $$items = ' 豆'$$, $$items = repeat('あ', 501)$$, $$items = E'豆\r'$$
    ]) change
  ),
  '表も、4つの欄の、形の違う値を断る'
);
select ok(
  (
    select bool_and(pg_temp.refused(change))
    from unnest(array[
      $$result = 'declined'$$, $$handled_at = now()$$, $$handled_by_admin_id = '00000000-0000-0000-0000-0000000000a2'$$,
      $$result = 'declined', handled_at = now()$$,
      $$result = 'declined', handled_by_admin_id = '00000000-0000-0000-0000-0000000000a2'$$,
      $$result = 'invited', handled_at = now(), handled_by_admin_id = '00000000-0000-0000-0000-0000000000a2'$$,
      $$result = 'declined', handled_at = now(), handled_by_admin_id = '00000000-0000-0000-0000-0000000000a2',
        invitation_id = '20000000-0000-0000-0000-000000000001'$$,
      $$invitation_id = '20000000-0000-0000-0000-000000000001'$$
    ]) change
  ),
  '結果、日時、管理者は一緒にだけ値を持ち、招待は、招待を送ったときだけ持つ'
);
select throws_ok(
  $$select pg_temp.add('staff', now())$$, '23505', null, '表も、同じメールアドレスの、まだ対応していない2件目を断る'
);

-- 残す期間。対応した申し込みは、対応した日の翌日から数えて30日、まだ対応していない申し込みは、届いた日の翌日から数えて1年。
select row_eq(
  $$select
      private.producer_application_delete_from('2026-12-01T00:00:00+09:00', '2026-12-31T00:00:00+09:00'),
      private.producer_application_delete_from('2026-12-01T00:00:00+09:00', '2026-12-31T23:59:59+09:00')$$,
  row('2027-01-31T00:00:00+09:00'::timestamptz, '2027-01-31T00:00:00+09:00'::timestamptz),
  '12月31日に対応した申し込みは、時刻に関わらず、1月30日まで残し、1月31日の0時(日本時間)から削除する'
);
select row_eq(
  $$select
      private.producer_application_delete_from('2026-12-31T00:00:00+09:00', null),
      private.producer_application_delete_from('2026-12-31T23:59:59+09:00', null),
      private.producer_application_delete_from('2027-06-01T12:00:00+09:00', null),
      private.producer_application_delete_from('2028-02-29T12:00:00+09:00', null)$$,
  row('2028-01-01T00:00:00+09:00'::timestamptz, '2028-01-01T00:00:00+09:00'::timestamptz, '2028-06-02T00:00:00+09:00'::timestamptz,
    '2029-03-01T00:00:00+09:00'::timestamptz),
  '2026年12月31日に届いた申し込みは、2027年12月31日まで残し、2028年1月1日の0時(日本時間)から削除する。うるう年をまたいでも、同じ日付で数える'
);

-- 残す期間を過ぎた申し込みは、削除の処理が動く前でも、削除されたものとして扱う(NFR-023)。
delete from public.producer_applications;
create function pg_temp.days_ago(p_days integer) returns timestamptz language sql stable as $$
  select ((now() at time zone 'Asia/Tokyo')::date - p_days + time '23:59:59') at time zone 'Asia/Tokyo'
$$;
select pg_temp.add('oldopen', pg_temp.days_ago(368));
select pg_temp.add('oldopen2', pg_temp.days_ago(367));
select pg_temp.add('open', pg_temp.days_ago(364));
select pg_temp.add('olddone', pg_temp.days_ago(33), 'declined', pg_temp.days_ago(31));
select pg_temp.add('done', pg_temp.days_ago(364), 'invited', pg_temp.days_ago(30));
set local role authenticated;
select pg_temp.act('a1');
select is(pg_temp.seen(), 'open / done / 1', '残す期間を過ぎた申し込みは、一覧にも件数にも入らない');
reset role;
select is(pg_temp.invite('a1', 'oldopen', 5), 'not_found', '残す期間を過ぎた申し込みには、招待を送れない');
select is(pg_temp.decline('a1', 'olddone'), 'not_found', '残す期間を過ぎた申し込みは、対応したものも、ないものとして扱う');
select is(pg_temp.submit('oldopen2@example.com', p_shop => 'renewed'), 'accepted', '残す期間を過ぎた申し込みと同じメールアドレスで、申し込める');
select is(
  (select string_agg(shop_name, ',' order by shop_name) from public.producer_applications),
  'done,olddone,oldopen,open,renewed', '同じメールアドレスの、残す期間を過ぎた申し込みは消え、新しい申し込みを保存する。ほかは消さない'
);

-- 削除する。
select is(public.producer_delete_expired_applications(1), 1, '1回に削除するのは、渡した件数までである');
select is(public.producer_delete_expired_applications(100), 1, '残りは、次の回に削除する');
select is(
  (select string_agg(shop_name, ',' order by shop_name) from public.producer_applications),
  'done,open,renewed', '残す期間を過ぎた申し込みだけを、行ごと削除する'
);
select is(public.producer_delete_expired_applications(100), 0, 'もう一度動いても、何も削除しない');
select is(
  (select count(*)::integer from public.producer_invitations where id = '20000000-0000-0000-0000-000000000001'), 1,
  '招待の記録は、消さない'
);

select * from finish();
rollback;
