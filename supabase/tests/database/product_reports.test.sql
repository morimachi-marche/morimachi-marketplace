-- お客さんが商品を報告し、生産者が答え、答えのない報告を管理者に上げる(Issue #465)の表と関数を確かめる。
-- ログインしている人のリクエストは、ロールを authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(115);

-- 表と関数の権限(AUTH-039〜AUTH-041、TST-036)。
select ok(
  not has_table_privilege('anon', 'public.product_reports', 'select, insert, update, delete')
  and not has_any_column_privilege('anon', 'public.product_reports', 'select, insert, update')
  and not has_table_privilege('authenticated', 'public.product_reports', 'select, insert, update, delete')
  and not has_any_column_privilege('authenticated', 'public.product_reports', 'insert, update'),
  '報告の表は、anon からは読み書きできず、authenticated からは書き込めない'
);
select ok(
  bool_and(has_column_privilege('authenticated', 'public.product_reports', c, 'select')),
  '報告の種類、内容、期限、答えの列は、authenticated が読める(行は、行ごとの決まりで、自分の商品への報告に限る)'
)
from unnest(array[
  'id', 'product_id', 'producer_id', 'kind', 'body', 'reported_at', 'answer_due_on', 'answer', 'answer_reason', 'answered_at'
]) c;
select ok(
  bool_and(not has_column_privilege('authenticated', 'public.product_reports', c, 'select')),
  '報告した会員、通知、対応済みにした管理者と日時、商品の名前の写しの列は、authenticated から読めない'
)
from unnest(array['reporter_member_id', 'notification_id', 'closed_at', 'closed_by_admin_id', 'product_name']) c;
select ok(
  has_table_privilege('service_role', 'public.product_reports', 'select')
  and not has_table_privilege('service_role', 'public.product_reports', 'insert, update, delete'),
  '報告の表は、service_role が読めるだけで、書き込みは関数で行う'
);
select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '会員の関数、生産者の関数、管理者が読む関数は、authenticated だけが呼べる'
)
from unnest(array[
  'public.product_report_check(uuid)',
  'public.product_report_send(uuid, text, text)',
  'public.product_report_answer(uuid, text, text)',
  'public.product_admin_list_reported(integer, integer)',
  'public.product_admin_list_reports(uuid[], boolean)',
  'public.product_admin_count_reported()'
]::regprocedure[]) f;
select ok(
  has_function_privilege('service_role', f, 'execute')
  and not has_function_privilege('anon', f, 'execute')
  and not has_function_privilege('authenticated', f, 'execute'),
  '対応済みにする関数は、service_role だけが呼べる'
)
from (select 'public.product_admin_close_report(uuid, uuid, uuid, uuid)'::regprocedure as f) t;
select ok(
  bool_and(
    not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '中で使う関数は、どのロールからも呼べない'
)
from unnest(array[
  'private.product_report_text_is_valid(text)',
  'private.product_report_due_end(date)',
  'private.product_report_needs_admin(text, date, timestamptz, timestamptz)',
  'private.product_report_refusal(uuid, uuid)'
]::regprocedure[]) f;

-- 用意: オーナー O(ログインを終えた a1、ログインの途中 a2)、スタッフ S(b1)、外したスタッフ R(c1)、会員 M(d1)、会員 N(e1)、
-- 生産者 P1(11。12 はログインの途中)、生産者 P2(21)、生産者 P3(31)、生産者 P4(41。役割が外れている)。
delete from public.home_section_items;
delete from public.home_sections;
delete from public.login_sessions;
delete from public.product_reports;
delete from public.product_admin_notes;
delete from public.product_admin_checks;
delete from public.product_hide_records;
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
  ('00000000-0000-0000-0000-0000000000e1', 'member2@example.com'),
  ('00000000-0000-0000-0000-000000000011', 'p1@example.com'),
  ('00000000-0000-0000-0000-000000000021', 'p2@example.com'),
  ('00000000-0000-0000-0000-000000000031', 'p3@example.com'),
  ('00000000-0000-0000-0000-000000000041', 'p4@example.com');
insert into public.admins (id, auth_user_id, role, removed_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'owner', null),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b1', 'staff', null),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c1', 'staff', now());
insert into public.members (id, auth_user_id, terms_agreed_at, withdrawn_at) values
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1', now(), null),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e1', now(), null),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', now(), null),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000021', now(), null),
  ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000031', now(), null),
  ('00000000-0000-0000-0000-000000000042', '00000000-0000-0000-0000-000000000041', now(), null);
insert into public.producer_invitations (id, email, invited_by_admin_id, accepted_at) values
  ('20000000-0000-0000-0000-000000000001', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000002', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000003', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000004', null, '00000000-0000-0000-0000-0000000000a2', now());
insert into public.producers (id, member_id, invitation_id, terms_agreed_at, removed_at) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000012',
   '20000000-0000-0000-0000-000000000001', now(), null),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000022',
   '20000000-0000-0000-0000-000000000002', now(), null),
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000032',
   '20000000-0000-0000-0000-000000000003', now(), null),
  ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000042',
   '20000000-0000-0000-0000-000000000004', now(), null);
update public.producers set stripe_payments_enabled = true;
update public.producer_profiles
set display_name = '見本農園', seller_type = 'individual', seller_name = '見本 太郎', postal_code = '4370215',
  prefecture_code = 22, address_line = '森町森1', phone = '0538000000'
where producer_id = '30000000-0000-0000-0000-000000000001';
update public.producer_profiles
set seller_type = 'individual', seller_name = '表記の名前', postal_code = '4370215', prefecture_code = 22,
  address_line = '森町森2', phone = '0538000001'
where producer_id = '30000000-0000-0000-0000-000000000002';
insert into auth.sessions (id, user_id, aal) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'aal1'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'aal1'),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'aal1'),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', 'aal2'),
  ('10000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', 'aal1'),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', 'aal2'),
  ('10000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000041', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', null, now()),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', now(), now()),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', now(), now()),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', null, now()),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', null, now()),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', now(), now()),
  ('10000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', null, now()),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', now(), now()),
  ('10000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000041', now(), now());

-- 写真の場所。生産者の番号と、写真の番号で決まる。
create function pg_temp.photo(p_producer integer, p_number integer) returns text language sql immutable as $$
  select '30000000-0000-0000-0000-00000000000' || p_producer || '/40000000-0000-0000-0000-' || lpad(p_number::text, 12, '0') || '.jpg'
$$;
grant execute on function pg_temp.photo(integer, integer) to anon, authenticated, service_role;

-- 商品を置く道具。名前で見分ける。公開した日時は、今から p_hours_ago 時間前にする。写真は、渡した番号の並び。
create function pg_temp.add(
  p_producer integer, p_name text, p_status text, p_hours_ago integer, p_photos integer[] default '{1}'
) returns void language sql as $$
  insert into public.products (
    producer_id, status, name, description, price, stock, tax_rate, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, delivery_days, accepts_buyer_returns, sales_stopped,
    license_confirmed_at, published_at, photo_paths, updated_at
  )
  values (
    ('30000000-0000-0000-0000-00000000000' || p_producer)::uuid, p_status, p_name, '説明', 1000, 5, 'reduced',
    'shipping', 'flat', 800, 3, false, p_status = 'archived',
    case when p_status = 'draft' then null else now() end,
    case when p_status = 'draft' then null else now() - make_interval(hours => p_hours_ago) end,
    array(select pg_temp.photo(p_producer, n) from unnest(p_photos) with ordinality as t (n, position) order by position),
    '2026-01-01T00:00:00Z'
  );
$$;
create function pg_temp.pid(p_name text) returns uuid language sql stable as $$
  select id from public.products where name = p_name
$$;
grant execute on function pg_temp.pid(text) to anon, authenticated, service_role;


-- P1: apple、banana、cherry、date、elder、fig(公開。cherry はあとで公開停止にする)、draft1(下書き)、stored(非公開)。
-- P2: grape(公開)。P4: jam(公開したまま、役割が外れた)。
select pg_temp.add(1, n, 'published', 1) from unnest(array['apple', 'banana', 'cherry', 'date', 'elder', 'fig']) n;
select pg_temp.add(1, 'draft1', 'draft', 0);
select pg_temp.add(1, 'stored', 'archived', 3);
select pg_temp.add(2, 'grape', 'published', 5);
select pg_temp.add(4, 'jam', 'published', 7);
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000004';
select is(
  (public.product_admin_hide('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.pid('cherry'), '理由')).status,
  'hidden', '用意: cherry を公開停止にする'
);

-- だれのリクエストかを置く道具。p_session はセッションの末尾2文字。アカウントは、セッションの持ち主にする。
create function pg_temp.act(p_session text) returns void language sql security definer as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', s.user_id, 'session_id', s.id, 'role', 'authenticated', 'aal', s.aal
  )::text, true)
  from auth.sessions s
  where s.id = ('10000000-0000-0000-0000-0000000000' || p_session)::uuid;
$$;
create function pg_temp.target(p_name text) returns uuid language sql stable security definer as $$
  select coalesce(pg_temp.pid(p_name), '99999999-0000-0000-0000-000000000000')
$$;
create function pg_temp.report(p_name text, p_kind text default 'display', p_body text default '内容') returns text
language sql as $$
  select (public.product_report_send(pg_temp.target(p_name), p_kind, p_body)).status
$$;
create function pg_temp.can(p_name text) returns text language sql as $$
  select public.product_report_check(pg_temp.target(p_name))
$$;
-- 商品の、いちばん新しい報告の id。
create function pg_temp.rid(p_name text) returns uuid language sql stable security definer as $$
  select coalesce(
    (select id from public.product_reports where product_id = pg_temp.pid(p_name) order by reported_at desc, id limit 1),
    '99999999-0000-0000-0000-000000000000'
  )
$$;
create function pg_temp.answer(p_name text, p_answer text, p_reason text default null) returns text language sql as $$
  select public.product_report_answer(pg_temp.rid(p_name), p_answer, p_reason)
$$;
create function pg_temp.close(p_session text, p_name text, p_report uuid default null) returns text language sql as $$
  select public.product_admin_close_report(
    s.id, s.user_id, pg_temp.target(p_name), coalesce(p_report, pg_temp.rid(p_name))
  )
  from auth.sessions s
  where s.id = ('10000000-0000-0000-0000-0000000000' || p_session)::uuid;
$$;
-- 報告の日時を、今から p_days 日前にする(答える期限は、データベースが計算し直す)。
create function pg_temp.age(p_name text, p_days integer) returns void language sql as $$
  update public.product_reports set reported_at = now() - make_interval(days => p_days) where id = pg_temp.rid(p_name)
$$;
-- 管理者が読む関数の結果を、返った順の名前の並びで返す道具。
create function pg_temp.reported(p_limit integer default 100, p_offset integer default 0) returns text language sql as $$
  select coalesce(string_agg(l.name, ',' order by l.position), '')
  from (select name, row_number() over () as position from public.product_admin_list_reported(p_limit, p_offset)) l;
$$;
create function pg_temp.bodies(p_names text[], p_only_needed boolean) returns text language sql as $$
  select coalesce(string_agg(l.body, ',' order by l.position), '')
  from (
    select body, row_number() over () as position
    from public.product_admin_list_reports(array(select pg_temp.target(n) from unnest(p_names) n), p_only_needed)
  ) l;
$$;
create function pg_temp.written() returns integer language sql security definer as $$
  select (select count(*)::integer from public.product_reports)
    + (select count(*)::integer from public.sent_notifications where kind = 'product_report');
$$;
do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = pg_my_temp_schema() loop
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;

-- 報告できる人(ログインを終えた会員だけ)。
set local role authenticated;
select set_config('request.jwt.claims', '{}', true);
select is(pg_temp.can('apple') || ' ' || pg_temp.report('apple'), 'not_member not_member', 'ログインしていない人は、報告できない');
select pg_temp.act('a1');
select is(pg_temp.can('apple') || ' ' || pg_temp.report('apple'), 'not_member not_member', '管理者は、会員ではないため、報告できない');
select pg_temp.act('12');
select is(pg_temp.can('grape') || ' ' || pg_temp.report('grape'), 'not_member not_member', 'ログインの途中の会員は、報告できない');

-- 報告できる商品(購入者に表示されている、ほかの人の商品だけ)。
select pg_temp.act('d1');
select is(pg_temp.can('nothing') || ' ' || pg_temp.report('nothing'), 'not_found not_found', '記録にない商品は、報告できない');
select is(pg_temp.can('draft1') || ' ' || pg_temp.report('draft1'), 'not_found not_found', '下書きは、報告できない');
select is(pg_temp.can('stored') || ' ' || pg_temp.report('stored'), 'not_found not_found', '生産者が非公開にした商品は、報告できない');
select is(pg_temp.can('cherry') || ' ' || pg_temp.report('cherry'), 'not_found not_found', '公開停止の商品は、報告できない');
select is(pg_temp.can('jam') || ' ' || pg_temp.report('jam'), 'not_found not_found', '役割が外れた生産者の商品は、報告できない');
select pg_temp.act('11');
select is(pg_temp.can('apple') || ' ' || pg_temp.report('apple'), 'own_product own_product', '生産者は、自分の商品を報告できない');
select is(pg_temp.can('grape'), 'can_report', '生産者も、ほかの生産者の商品は、会員として報告できる');

-- 種類と内容の形。
select pg_temp.act('d1');
select is(pg_temp.report('apple', 'price'), 'invalid', '決めていない種類は、受け付けない');
select is(pg_temp.report('apple', null), 'invalid', '種類がない報告は、受け付けない');
select is(pg_temp.report('apple', 'display', null), 'invalid', '内容がない報告は、受け付けない');
select is(pg_temp.report('apple', 'display', ''), 'invalid', '内容が空の報告は、受け付けない');
select is(pg_temp.report('apple', 'display', ' 内容'), 'invalid', '内容の前に空白がある報告は、受け付けない');
select is(pg_temp.report('apple', 'display', E'1行目\r\n2行目'), 'invalid', '内容に CR がある報告は、受け付けない');
select is(pg_temp.report('apple', 'display', repeat('あ', 501)), 'invalid', '内容が501文字の報告は、受け付けない');
select is(pg_temp.written(), 0, '断ったときは、記録も通知も書かない');

-- 報告する。
select is(pg_temp.can('apple'), 'can_report', '会員は、購入者に表示されている商品を報告できる');
select row_eq(
  $$select status, cardinality(notification_ids) from public.product_report_send(pg_temp.target('apple'), 'display', repeat('あ', 500))$$,
  row('reported'::text, 1), '500文字の内容で報告でき、通知の id を1つ返す'
);
reset role;
select row_eq(
  $$select r.product_id = pg_temp.pid('apple'), r.producer_id, r.reporter_member_id, r.kind, r.product_name, r.answer, r.closed_at,
      n.kind, n.recipient_producer_id
    from public.product_reports r join public.sent_notifications n on n.id = r.notification_id$$,
  row(true, '30000000-0000-0000-0000-000000000001'::uuid, '00000000-0000-0000-0000-0000000000d2'::uuid, 'display'::text,
    'apple'::text, null::text, null::timestamptz, 'product_report'::text, '30000000-0000-0000-0000-000000000001'::uuid),
  '報告した会員、商品の持ち主、種類、報告したときの商品の名前を記録し、その生産者への通知を作る'
);
select row_eq(
  $$select version, updated_at from public.products where name = 'apple'$$, row(1, '2026-01-01T00:00:00Z'::timestamptz),
  '報告しても、商品の値は変えない'
);

-- 続けての送信を止める。
set local role authenticated;
select pg_temp.act('d1');
select is(
  pg_temp.can('apple') || ' ' || pg_temp.report('apple', 'safety'), 'already_reported already_reported',
  '生産者が答えるまで、同じ会員は、同じ商品をもう一度は報告できない'
);
select is(pg_temp.written(), 2, '断ったときは、記録も通知も増えない');
select pg_temp.act('e1');
select is(pg_temp.report('apple', 'other', '別の会員'), 'reported', '別の会員は、同じ商品を報告できる(報告は、1件ずつ別の記録になる)');
select pg_temp.act('d1');
select is(
  pg_temp.report('banana') || pg_temp.report('date') || pg_temp.report('elder') || pg_temp.report('grape'),
  'reportedreportedreportedreported', '24時間のうちに、5件まで報告できる'
);
select is(pg_temp.can('fig') || ' ' || pg_temp.report('fig'), 'too_many too_many', '24時間のうちの6件目は、受け付けない');
select pg_temp.act('e1');
select is(pg_temp.can('fig'), 'can_report', '件数は、会員ごとに数える');
reset role;
update public.product_reports set reported_at = now() - interval '23 hours 59 minutes' where id = pg_temp.rid('grape');
set local role authenticated;
select pg_temp.act('d1');
select is(pg_temp.can('fig'), 'too_many', '24時間たっていない報告は、数える');
reset role;
update public.product_reports set reported_at = now() - interval '24 hours' where id = pg_temp.rid('grape');
set local role authenticated;
select pg_temp.act('d1');
select is(pg_temp.can('fig'), 'can_report', '24時間たった報告は、数えない');

-- 答える期限(報告した日の翌日から数えて3日目の、日本時間の23時59分)。
reset role;
create function pg_temp.due(p_reported_at timestamptz) returns date language sql as $$
  update public.product_reports set reported_at = p_reported_at where id = pg_temp.rid('grape') returning answer_due_on;
$$;
select is(pg_temp.due('2026-12-30T00:00:00+09:00'), '2027-01-02'::date, '12月30日の0時の報告は、1月2日までに答える');
select is(pg_temp.due('2026-12-30T23:59:59+09:00'), '2027-01-02'::date, '12月30日の23時59分の報告も、1月2日までに答える(日本の日付で数える)');
select is(
  private.product_report_due_end('2027-01-02'), '2027-01-03T00:00:00+09:00'::timestamptz,
  '期限の日が終わるのは、次の日の日本時間の0時である'
);
select row_eq(
  $$select
      private.product_report_needs_admin('display', '2027-01-02', '2027-01-02T23:59:59+09:00', null),
      private.product_report_needs_admin('display', '2027-01-02', '2027-01-03T00:00:00+09:00', null),
      private.product_report_needs_admin('safety', '2027-01-02', '2026-12-30T00:00:00+09:00', null),
      private.product_report_needs_admin('safety', '2027-01-02', null, now())$$,
  row(false, true, true, false),
  '対応が要るのは、期限までに答えなかった報告(期限のあとに答えたものを含む)と、安全に関わる報告で、対応済みにすると外れる'
);
select row_eq(
  $$select
      private.product_report_needs_admin('other', (now() at time zone 'Asia/Tokyo')::date, null, null),
      private.product_report_needs_admin('other', (now() at time zone 'Asia/Tokyo')::date - 1, null, null)$$,
  row(false, true), '答えていない報告は、期限の日の間は対応が要らず、次の日になると対応が要る'
);

-- 生産者が読めるもの。apple に2件(会員 M と会員 N)、banana、date、elder に1件ずつ、P2 の grape に1件ある。
update public.product_reports set reported_at = now() where id = pg_temp.rid('grape');
set local role authenticated;
select pg_temp.act('11');
select is((select count(*)::integer from public.product_reports), 5, '生産者は、自分の商品への報告だけを読める');
select throws_ok(
  'select reporter_member_id from public.product_reports', '42501', null, '生産者は、だれが報告したかを読めない'
);
select throws_ok(
  'select closed_at from public.product_reports', '42501', null, '生産者は、管理者が対応済みにしたことを読めない'
);
select pg_temp.act('21');
select is((select count(*)::integer from public.product_reports), 1, '別の生産者は、その生産者の商品への報告だけを読める');
select pg_temp.act('12');
select is((select count(*)::integer from public.product_reports), 0, 'ログインの途中の生産者は、報告を読めない');
select pg_temp.act('d1');
select is((select count(*)::integer from public.product_reports), 0, '報告した会員は、送った報告を読めない');
select pg_temp.act('a1');
select is((select count(*)::integer from public.product_reports), 0, '管理者は、表からは読めない(管理者の関数で読む)');

-- 生産者が答える。
select pg_temp.act('d1');
select is(pg_temp.answer('banana', 'handled'), 'not_producer', '会員は、答えられない');
select pg_temp.act('12');
select is(pg_temp.answer('banana', 'handled'), 'not_producer', 'ログインの途中の生産者は、答えられない');
select pg_temp.act('41');
select is(pg_temp.answer('banana', 'handled'), 'not_producer', '役割が外れた生産者は、答えられない');
select pg_temp.act('21');
select is(pg_temp.answer('banana', 'handled'), 'not_found', 'ほかの生産者の商品への報告には、答えられない');
select pg_temp.act('11');
select is(pg_temp.answer('fig', 'handled'), 'not_found', '記録にない報告には、答えられない');
select is(pg_temp.answer('banana', 'later'), 'invalid', '決めていない答えは、受け付けない');
select is(pg_temp.answer('banana', null), 'invalid', '答えがないときは、受け付けない');
select is(pg_temp.answer('banana', 'handled', '理由'), 'invalid', '「対応しました」には、理由を付けない');
select is(pg_temp.answer('banana', 'no_problem'), 'invalid', '「問題ありません」には、理由が要る');
select is(pg_temp.answer('banana', 'no_problem', ''), 'invalid', '「問題ありません」の理由は、空にできない');
select is(pg_temp.answer('banana', 'no_problem', repeat('あ', 501)), 'invalid', '理由が501文字のときは、受け付けない');
select is((select count(*)::integer from public.product_reports where answered_at is not null), 0, '断ったときは、答えを書かない');
select is(pg_temp.answer('banana', 'no_problem', repeat('あ', 500)), 'answered', '生産者は、500文字の理由を書いて「問題ありません」と答えられる');
select is(pg_temp.answer('date', 'handled'), 'answered', '生産者は、「対応しました」と答えられる');
select results_eq(
  $$select answer, char_length(answer_reason), answered_at = now() from public.product_reports
    where answered_at is not null order by answer$$,
  $$values ('handled'::text, null::integer, true), ('no_problem', 500, true)$$,
  '答え、理由、日時を記録する(答えていない、ほかの報告は変えない)'
);
select is(pg_temp.answer('date', 'no_problem', '理由'), 'already_answered', '一度答えた報告の答えは、変えられない');
select is((select answer from public.product_reports where id = pg_temp.rid('date')), 'handled', '最初の答えが残る');
reset role;
select is((select count(*)::integer from public.sent_notifications where kind = 'product_report'), 6, '答えても、通知は増えない');
update public.product_reports set reported_at = now() - interval '2 days' where id = pg_temp.rid('banana');
set local role authenticated;
select pg_temp.act('d1');
select is(pg_temp.can('banana'), 'can_report', '生産者が答えたあとは、同じ商品を、もう一度報告できる');

-- 表の決まり(関数を通さない書き込みも、断る)。
reset role;
select throws_ok(
  $$update public.product_reports set kind = 'price' where id = pg_temp.rid('elder')$$, '23514', null, '表も、決めていない種類を断る'
);
select throws_ok(
  $$update public.product_reports set body = repeat('あ', 501) where id = pg_temp.rid('elder')$$, '23514', null, '表も、501文字の内容を断る'
);
select throws_ok(
  $$update public.product_reports set answer = 'later', answered_at = now() where id = pg_temp.rid('elder')$$, '23514', null,
  '表も、決めていない答えを断る'
);
select throws_ok(
  $$update public.product_reports set answer = 'no_problem', answered_at = now(), answer_reason = ' 理由' where id = pg_temp.rid('elder')$$,
  '23514', null, '表も、前に空白がある理由を断る'
);
select throws_ok(
  $$update public.product_reports set answer = 'handled' where id = pg_temp.rid('elder')$$, '23514', null, '答えと、答えた日時は、片方だけにならない'
);
select throws_ok(
  $$update public.product_reports set answer = 'no_problem', answered_at = now() where id = pg_temp.rid('elder')$$, '23514', null,
  '表も、理由のない「問題ありません」を断る'
);
select throws_ok(
  $$update public.product_reports set answer_reason = '理由' where id = pg_temp.rid('elder')$$, '23514', null, '表も、答えのない理由を断る'
);
select throws_ok(
  $$update public.product_reports set closed_at = now() where id = pg_temp.rid('elder')$$, '23514', null, '対応済みの日時と管理者は、片方だけにならない'
);
select throws_ok(
  $$insert into public.product_reports (product_id, producer_id, reporter_member_id, kind, body, product_name, notification_id)
    select product_id, producer_id, reporter_member_id, kind, body, product_name, gen_random_uuid()
    from public.product_reports where id = pg_temp.rid('elder')$$,
  '23505', null, '表も、同じ会員の、同じ商品への、答えのない2件目を断る'
);
select throws_ok(
  $$insert into public.sent_notifications (id, kind, recipient_member_id)
    values (gen_random_uuid(), 'product_report', '00000000-0000-0000-0000-0000000000d2')$$,
  '23514', null, '報告の通知の宛先は、生産者に限る'
);

-- 管理者の一覧。いちど記録を消し、次の形にする。
--   apple: 安全に関わる報告(新しい。答えなし)と、表示の誤り(期限の前)
--   banana: 表示の誤り(10日前。答えなし)
--   date: そのほか(20日前。期限のあとに答えた)
--   elder: 表示の誤り(20日前。期限までに答えた)
--   grape(P2): 表示の誤り(期限の前)
--   jam(P4。役割が外れている): 安全に関わる報告(30日前)
delete from public.product_reports;
delete from public.sent_notifications where kind = 'product_report';
create function pg_temp.put(
  p_name text, p_member text, p_kind text, p_body text, p_days integer, p_answered_days integer default null
) returns void language sql as $$
  with n as (
    insert into public.sent_notifications (id, kind, recipient_producer_id)
    select gen_random_uuid(), 'product_report', producer_id from public.products where name = p_name
    returning id
  )
  insert into public.product_reports (
    product_id, producer_id, reporter_member_id, kind, body, product_name, notification_id, reported_at, answer, answered_at
  )
  select p.id, p.producer_id, ('00000000-0000-0000-0000-0000000000' || p_member)::uuid, p_kind, p_body, p.name, n.id,
    now() - make_interval(days => p_days),
    case when p_answered_days is not null then 'handled' end, now() - make_interval(days => p_answered_days)
  from public.products p, n
  where p.name = p_name;
$$;
select pg_temp.put('apple', 'e2', 'display', 'apple-display', 1);
select pg_temp.put('apple', 'd2', 'safety', 'apple-safety', 0);
select pg_temp.put('banana', 'd2', 'display', 'banana-late', 10);
select pg_temp.put('date', 'd2', 'other', 'date-late', 20, 1);
select pg_temp.put('elder', 'd2', 'display', 'elder-ok', 20, 19);
select pg_temp.put('grape', 'e2', 'display', 'grape-new', 0);
select pg_temp.put('jam', 'd2', 'safety', 'jam-safety', 30);

set local role authenticated;
select pg_temp.act('a1');
select is(
  pg_temp.reported(), 'apple,date,banana',
  '対応が要る報告のある商品を、安全に関わる報告がある商品を先に、報告の古い順に返す(期限の前の報告、期限までに答えた報告、役割が外れた生産者の商品は、返さない)'
);
select is(public.product_admin_count_reported(), 3, 'ダッシュボードの件数は、報告の件数ではなく、商品の数である');
select is(pg_temp.reported(1, 0), 'apple', '読む件数で絞れる');
select row_eq(
  $$select id = pg_temp.target('date'), producer_id, producer_name, producer_removed, status, sales_stopped, stock, hidden_at,
      edited_at, total_count
    from public.product_admin_list_reported(1, 1)$$,
  row(true, '30000000-0000-0000-0000-000000000001'::uuid, '見本農園'::text, false, 'published'::text, false, 5,
    null::timestamptz, null::timestamptz, 3::bigint),
  '読む件数と読み飛ばす件数で絞れ、商品の状態、生産者の名前、全体の件数を返す'
);
select is(
  pg_temp.bodies(array['apple', 'banana', 'date', 'elder', 'grape'], true), 'apple-safety,banana-late,date-late',
  '対応が要る報告だけを、新しい順に返せる'
);
select is(pg_temp.bodies(array['apple'], false), 'apple-safety,apple-display', '商品の詳細には、対応が要らない報告も、すべて返す');
select is(pg_temp.bodies(array['elder'], null), 'elder-ok', '絞るかを渡さないときは、すべてを返す');
select is(pg_temp.bodies(null, false), '', '商品を渡さないときは、返さない');
select results_eq(
  $$select body, kind, reporter_email, answer, overdue, needs_admin, closed_at, closed_by_email
    from public.product_admin_list_reports(array[pg_temp.target('date'), pg_temp.target('elder'), pg_temp.target('apple')], false)
    order by body$$,
  $$values
    ('apple-display'::text, 'display'::text, 'member2@example.com'::text, null::text, false, false, null::timestamptz, null::text),
    ('apple-safety', 'safety', 'member@example.com', null, false, true, null, null),
    ('date-late', 'other', 'member@example.com', 'handled', true, true, null, null),
    ('elder-ok', 'display', 'member@example.com', 'handled', false, false, null, null)$$,
  '報告した会員のメールアドレス、答え、期限を過ぎたか、対応が要るかを返す'
);

-- 管理者でない人は、読めない(AUTH-039)。
select pg_temp.act('d1');
select is(
  pg_temp.reported() || pg_temp.bodies(array['apple'], false) || public.product_admin_count_reported(), '0',
  '会員は、管理者の一覧と件数を読めない'
);
select pg_temp.act('11');
select is(
  pg_temp.reported() || pg_temp.bodies(array['apple'], false) || public.product_admin_count_reported(), '0',
  '生産者は、自分の商品でも、管理者の関数では読めない(だれが報告したかを含むため)'
);
select pg_temp.act('a2');
select is(
  pg_temp.reported() || pg_temp.bodies(array['apple'], false) || public.product_admin_count_reported(), '0',
  'ログインの途中の管理者は、読めない'
);
select pg_temp.act('c1');
select is(
  pg_temp.reported() || pg_temp.bodies(array['apple'], false) || public.product_admin_count_reported(), '0',
  '外したスタッフは、読めない'
);
reset role;

-- 生産者が、答えないまま商品を下げても、一覧から消えない。
update public.products set status = 'archived', sales_stopped = true where name = 'banana';
select is(
  (public.product_admin_hide('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.pid('date'), '理由')).status, 'hidden', '用意: date を公開停止にする'
);
set local role authenticated;
select pg_temp.act('b1');
select is(pg_temp.reported(), 'apple,date,banana', '非公開の商品と公開停止の商品も、報告を対応済みにするまで、一覧に残る(スタッフも読める)');
reset role;

-- 管理者が、報告を対応済みにする。
create function pg_temp.rb(p_body text) returns uuid language sql stable as $$
  select id from public.product_reports where body = p_body
$$;
select is(pg_temp.close('d1', 'apple', pg_temp.rb('apple-safety')), 'rejected', '会員は、対応済みにできない');
select is(pg_temp.close('11', 'apple', pg_temp.rb('apple-safety')), 'rejected', '生産者は、対応済みにできない');
select is(pg_temp.close('a2', 'apple', pg_temp.rb('apple-safety')), 'rejected', 'ログインの途中の管理者は、対応済みにできない');
select is(pg_temp.close('c1', 'apple', pg_temp.rb('apple-safety')), 'rejected', '外したスタッフは、対応済みにできない');
select is(pg_temp.close('a1', 'fig'), 'not_found', '記録にない報告は、対応済みにできない');
select is(pg_temp.close('a1', 'banana', pg_temp.rb('apple-safety')), 'not_found', 'ほかの商品の報告は、対応済みにできない');
select is(pg_temp.close('a1', 'apple', pg_temp.rb('apple-display')), 'not_needed', '期限の前の、安全に関わらない報告は、対応済みにしない');
select is(pg_temp.close('a1', 'elder', pg_temp.rb('elder-ok')), 'not_needed', '期限までに答えた報告は、対応済みにしない');
select is((select count(*)::integer from public.product_reports where closed_at is not null), 0, '断ったときは、何も書かない');
select is(pg_temp.close('b1', 'apple', pg_temp.rb('apple-safety')), 'closed', 'スタッフが、対応が要る報告を対応済みにできる');
select results_eq(
  $$select body, closed_at = now(), closed_by_admin_id from public.product_reports where closed_at is not null$$,
  $$values ('apple-safety'::text, true, '00000000-0000-0000-0000-0000000000b2'::uuid)$$,
  '対応済みにした管理者と日時を記録する(ほかの報告は変えない)'
);
select is(pg_temp.close('a1', 'apple', pg_temp.rb('apple-safety')), 'already_closed', 'すでに対応済みの報告は、もう一度は対応済みにしない');
select is(
  (select closed_by_admin_id from public.product_reports where body = 'apple-safety'),
  '00000000-0000-0000-0000-0000000000b2'::uuid, '最初に対応済みにした管理者が残る'
);
select is(
  (select count(*)::integer from public.sent_notifications where kind = 'product_report'), 7, '対応済みにしても、通知は増えない'
);
set local role authenticated;
select pg_temp.act('a1');
select is(
  pg_temp.reported() || ' ' || public.product_admin_count_reported(), 'date,banana 2', '対応済みにすると、一覧と件数から外れる'
);
select row_eq(
  $$select needs_admin, closed_at = now(), closed_by_email
    from public.product_admin_list_reports(array[pg_temp.target('apple')], false) where body = 'apple-safety'$$,
  row(false, true, 'staff@example.com'::text), '商品の詳細には、対応済みにした日時と管理者を返す'
);

-- 対応済みにしたあとも、生産者は答えられる。答えても、もう一度は管理者に上がらない。
select pg_temp.act('11');
select is(
  public.product_report_answer((select id from public.product_reports where body = 'apple-safety'), 'handled', null),
  'answered', '管理者が対応済みにしたあとも、生産者は答えられる'
);
select pg_temp.act('a1');
select is(pg_temp.reported(), 'date,banana', 'そのあとに答えても、一覧には戻らない');
reset role;

-- 1つの商品に、対応が要る報告が2件あるときは、1件ずつ対応済みにし、両方が済むまで、一覧に残る。
select pg_temp.put('banana', 'e2', 'safety', 'banana-safety', 0);
select is(pg_temp.close('a1', 'banana', pg_temp.rb('banana-late')), 'closed', '2件のうち、1件を対応済みにする');
set local role authenticated;
select is(pg_temp.reported(), 'banana,date', 'もう1件が残っている間は、一覧に残る(安全に関わる報告があるため、先に並ぶ)');
reset role;

-- 退会した会員と、外したスタッフ。
update public.members set withdrawn_at = now() where id = '00000000-0000-0000-0000-0000000000d2';
delete from auth.users where id = '00000000-0000-0000-0000-0000000000d1';
set local role authenticated;
select row_eq(
  $$select body, reporter_email from public.product_admin_list_reports(array[pg_temp.target('elder')], false)$$,
  row('elder-ok'::text, null::text), '報告した会員が退会しても、報告は残り、メールアドレスは読めなくなる'
);
reset role;

select * from finish();
rollback;
