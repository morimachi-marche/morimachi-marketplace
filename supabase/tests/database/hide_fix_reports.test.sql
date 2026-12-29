-- 生産者が、公開停止の商品とページの修正を、管理者に報告し、管理者が、修正が済んでいないことを伝える(Issue #478。
-- FR-353〜FR-356、FR-136)の表と関数を確かめる。公開停止は、問題1件ごとの記録で、同時に複数持てる(Issue #492)。
-- ログインしている人のリクエストは、ロールを authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(151);

-- 表と関数の権限(AUTH-039〜AUTH-041、TST-036)。
select ok(
  bool_and(
    not has_table_privilege('anon', t, 'select, insert, update, delete')
    and not has_table_privilege('authenticated', t, 'insert, update, delete')
    and has_table_privilege('service_role', t, 'select')
    and not has_table_privilege('service_role', t, 'insert, update, delete')
  ),
  '修正が済んでいないことを伝えた記録の表は、anon からは読み書きできず、authenticated と service_role からは書き込めない'
)
from unnest(array['public.product_hide_unresolved_notes', 'public.producer_page_hide_unresolved_notes']) t;
select ok(
  bool_and(has_column_privilege('authenticated', 'public.product_hide_unresolved_notes', c, 'select')),
  '商品の記録の、内容と日時の列は、authenticated が読める(行は、行ごとの決まりで自分のものに限る)'
)
from unnest(array['id', 'hide_record_id', 'product_id', 'producer_id', 'body', 'sent_at']) c;
select ok(
  bool_and(not has_column_privilege('authenticated', 'public.product_hide_unresolved_notes', c, 'select')),
  '商品の記録の、操作した管理者、商品の名前、報告の日時、通知の列は、authenticated から読めない'
)
from unnest(array['sent_by_admin_id', 'product_name', 'fix_reported_at', 'notification_id']) c;
select ok(
  bool_and(has_column_privilege('authenticated', 'public.producer_page_hide_unresolved_notes', c, 'select')),
  'ページの記録の、内容と日時の列は、authenticated が読める'
)
from unnest(array['id', 'hide_record_id', 'producer_id', 'body', 'sent_at']) c;
select ok(
  bool_and(not has_column_privilege('authenticated', 'public.producer_page_hide_unresolved_notes', c, 'select')),
  'ページの記録の、操作した管理者、報告の日時、通知の列は、authenticated から読めない'
)
from unnest(array['sent_by_admin_id', 'fix_reported_at', 'notification_id']) c;
select ok(
  has_column_privilege('authenticated', 'public.product_hide_records', 'fix_reported_at', 'select')
  and has_column_privilege('authenticated', 'public.producer_page_hide_records', 'fix_reported_at', 'select')
  and not has_column_privilege('authenticated', 'public.product_hide_records', 'fix_reported_at', 'update')
  and not has_column_privilege('authenticated', 'public.producer_page_hide_records', 'fix_reported_at', 'update'),
  '公開停止の記録の、報告した日時の列は、authenticated が読めるが、書き換えられない'
);
select ok(
  bool_and(
    has_function_privilege('service_role', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
  ),
  '修正が済んでいないことを伝える関数は、service_role だけが呼べる'
)
from unnest(array[
  'public.product_admin_send_hide_unresolved(uuid, uuid, uuid, uuid, timestamptz, text)',
  'public.producer_admin_send_page_hide_unresolved(uuid, uuid, uuid, uuid, timestamptz, text)'
]::regprocedure[]) f;
select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '修正を報告する関数、報告のあった商品を読む関数、件数の関数は、authenticated だけが呼べる'
)
from unnest(array[
  'public.product_report_hide_fix(uuid, uuid[])',
  'public.producer_report_page_hide_fix(uuid[])',
  'public.product_admin_list_fix_reported(integer, integer)',
  'public.product_admin_count_fix_reported()',
  'public.producer_count_page_fix_reported()'
]::regprocedure[]) f;

-- 用意: オーナー O(ログインを終えた a1、ログインの途中 a2)、スタッフ S(b1)、外したスタッフ R(c1)、会員 M(d1)、
-- 生産者 P1(11)、生産者 P2(21)、生産者 P3(31。あとで役割を外す)、生産者 P4(41。役割が外れている)。
delete from public.home_section_items;
delete from public.home_sections;
delete from public.login_sessions;
delete from public.product_hide_unresolved_notes;
delete from public.producer_page_hide_unresolved_notes;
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
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', 'aal2'),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', 'aal2'),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', null, now()),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', now(), now()),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', now(), now()),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', null, now()),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', now(), now()),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', now(), now()),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', now(), now());


-- 商品を置く道具。名前で見分ける。
create function pg_temp.add(p_producer integer, p_name text, p_status text) returns void language sql as $$
  insert into public.products (
    producer_id, status, name, description, price, stock, tax_rate, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, delivery_days, accepts_buyer_returns, sales_stopped,
    license_confirmed_at, published_at, photo_paths, updated_at
  )
  values (
    ('30000000-0000-0000-0000-00000000000' || p_producer)::uuid, p_status, p_name, '説明', 1000, 5, 'reduced',
    'shipping', 'flat', 800, 3, false, false, now(), now(),
    array['30000000-0000-0000-0000-00000000000' || p_producer || '/40000000-0000-0000-0000-000000000001.jpg'],
    '2026-01-01T00:00:00Z'
  );
$$;
-- 定義した者の権限で動かす。公開停止の商品は、ほかの生産者から読めないため、呼ぶ人の権限では、id が空になり、
-- 「ほかの生産者の商品は、報告できない」の確かめにならない。下の hid、page_hid も同じである。
create function pg_temp.pid(p_name text) returns uuid language sql stable security definer as $$
  select id from public.products where name = p_name
$$;
grant execute on function pg_temp.pid(text) to anon, authenticated, service_role;

-- P1: apple、banana、fig。P2: grape。P3: honey。
select pg_temp.add(1, 'apple', 'published');
select pg_temp.add(1, 'banana', 'published');
select pg_temp.add(1, 'fig', 'published');
select pg_temp.add(2, 'grape', 'published');
select pg_temp.add(3, 'honey', 'published');
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000004';

-- 呼び出しを短く書くための関数。a は管理者(o: オーナー、s: スタッフ)。
create function pg_temp.sid(a text) returns uuid language sql immutable as $$
  select ('10000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid
$$;
create function pg_temp.uid(a text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid
$$;
create function pg_temp.hide(a text, p_name text, reason text) returns text language sql as $$
  select (public.product_admin_hide(pg_temp.sid(a), pg_temp.uid(a), pg_temp.pid(p_name), reason)).status
$$;
-- 商品の、その理由の公開停止の記録の id。画面が示して、関数に渡す値である。
create function pg_temp.hid(p_name text, p_reason text) returns uuid language sql stable security definer as $$
  select r.id from public.product_hide_records r
  where r.product_id = pg_temp.pid(p_name) and r.action = 'hidden' and r.reason = p_reason
$$;
create function pg_temp.reported(p_name text, p_reason text) returns timestamptz language sql stable as $$
  select fix_reported_at from public.product_hide_records where id = pg_temp.hid(p_name, p_reason)
$$;
-- 商品の、解除の記録の id(1件だけのときに使う)。
create function pg_temp.unhid(p_name text) returns uuid language sql stable security definer as $$
  select r.id from public.product_hide_records r where r.product_id = pg_temp.pid(p_name) and r.action = 'unhidden'
$$;
grant execute on function pg_temp.unhid(text) to authenticated;
grant execute on function pg_temp.hid(text, text) to authenticated;
-- 画面が示していた公開停止の記録と、報告の日時を渡して、修正が済んでいないことを伝える。
create function pg_temp.tell(a text, p_name text, p_reason text, p_reported_at timestamptz, p_body text)
returns text language sql as $$
  select (public.product_admin_send_hide_unresolved(
    pg_temp.sid(a), pg_temp.uid(a), coalesce(pg_temp.pid(p_name), '99999999-0000-0000-0000-000000000000'),
    coalesce(pg_temp.hid(p_name, p_reason), '99999999-0000-0000-0000-000000000000'), p_reported_at, p_body)).status
$$;

select is(pg_temp.hide('o', 'apple', '理由1'), 'hidden', '用意: apple を公開停止にする');
select is(pg_temp.hide('o', 'apple', '理由2'), 'hide_added', '用意: apple に、公開停止を追加する');
select is(pg_temp.hide('o', 'grape', 'ぶどうの理由'), 'hidden', '用意: P2 の grape を公開停止にする');
select is(pg_temp.hide('o', 'honey', 'はちみつの理由'), 'hidden', '用意: P3 の honey を公開停止にする');
select is(pg_temp.hide('o', 'fig', 'いちじくの理由'), 'hidden', '用意: fig を公開停止にする');

-- 報告できるのは、ログインを終えた、役割が外れていない生産者の、自分の公開停止の商品だけである(FR-353)。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is(
  public.product_report_hide_fix(pg_temp.pid('apple'), array[pg_temp.hid('apple', '理由1')]),
  'not_producer', '会員は、報告できない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is(
  public.product_report_hide_fix(pg_temp.pid('apple'), array[pg_temp.hid('apple', '理由1')]),
  'not_found', 'ほかの生産者の商品は、報告できない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  public.product_report_hide_fix('99999999-0000-0000-0000-000000000000', '{}'), 'not_found', '記録にない商品は、報告できない'
);
select is(
  public.product_report_hide_fix(pg_temp.pid('banana'), array[pg_temp.hid('apple', '理由1')]),
  'not_hidden', '公開停止でない商品は、報告できない'
);
select is(
  public.product_report_hide_fix(pg_temp.pid('apple'), '{}'), 'not_hidden', '画面が公開停止を示していなかったときは、報告しない'
);
select is(
  public.product_report_hide_fix(pg_temp.pid('apple'), null), 'not_hidden', '示していた公開停止が空の値のときも、報告しない'
);
select is(
  public.product_report_hide_fix(pg_temp.pid('apple'), array[pg_temp.hid('fig', 'いちじくの理由')]),
  'not_hidden', 'ほかの商品の公開停止の id だけを渡しても、報告しない'
);
reset role;
select is(
  (select count(*)::integer from public.product_hide_records where fix_reported_at is not null),
  0, '断られた報告では、報告した日時は、どの記録にも残らない'
);

-- 報告した日時は、画面が示していた公開停止にだけ残る(画面を開いたあとに追加された公開停止には、残らない)。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  public.product_report_hide_fix(
    pg_temp.pid('apple'), array[pg_temp.hid('apple', '理由1'), pg_temp.hid('fig', 'いちじくの理由')]
  ),
  'reported', '生産者は、自分の公開停止の商品の修正を報告できる'
);
reset role;
select is(pg_temp.reported('apple', '理由1') is not null, true, '示していた公開停止に、報告した日時が残る');
select is(pg_temp.reported('apple', '理由2'), null, '示していなかった公開停止(あとから追加された)には、残らない');
select is(pg_temp.reported('fig', 'いちじくの理由'), null, '一緒に渡した、ほかの商品の公開停止には、残らない');
select is(
  (select count(*)::integer from public.sent_notifications where kind not in ('product_hidden')),
  0, '報告では、通知を作らない(管理者には、管理者の画面で示す。FR-116)'
);
select is(
  (select updated_at from public.products where name = 'apple'), '2026-01-01T00:00:00Z'::timestamptz,
  '報告は、商品を書き換えない'
);

-- もう一度報告すると、日時が新しくなる(同じトランザクションの中では now() が同じため、前の日時を古くしてから確かめる)。
update public.product_hide_records set fix_reported_at = now() - interval '1 hour' where id = pg_temp.hid('apple', '理由1');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  public.product_report_hide_fix(
    pg_temp.pid('apple'), array[pg_temp.hid('apple', '理由1'), pg_temp.hid('apple', '理由2')]
  ),
  'reported', '報告のある商品を、もう一度報告できる'
);
select results_eq(
  $$select reason, fix_reported_at = now() from public.product_hide_records
    where product_id = pg_temp.pid('apple') and action = 'hidden' order by reason$$,
  $$values ('理由1', true), ('理由2', true)$$,
  '生産者は、自分の記録の、報告した日時を読める。もう一度報告すると、どちらの公開停止も、今の日時になる'
);
select throws_ok(
  $$update public.product_hide_records set fix_reported_at = null$$, '42501', null,
  '生産者は、表を書き換えて、報告した日時を変えられない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.product_hide_records where fix_reported_at is not null),
  0, 'ほかの生産者は、P1 の報告を読めない'
);
reset role;

-- 伝えられるのは、ログインを終えた、外されていない管理者だけである(FR-354、AUTH-039)。
select is(
  (public.product_admin_send_hide_unresolved('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    pg_temp.pid('apple'), pg_temp.hid('apple', '理由1'), now(), '内容')).status,
  'rejected', '会員の画面からは、伝えられない'
);
select is(
  (public.product_admin_send_hide_unresolved('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.pid('apple'), pg_temp.hid('apple', '理由1'), now(), '内容')).status,
  'rejected', 'ログインの途中のオーナーの画面からは、伝えられない'
);
select is(
  (public.product_admin_send_hide_unresolved('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1',
    pg_temp.pid('apple'), pg_temp.hid('apple', '理由1'), now(), '内容')).status,
  'rejected', '外したスタッフは、伝えられない'
);
select is(
  (public.product_admin_send_hide_unresolved('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    pg_temp.pid('apple'), pg_temp.hid('apple', '理由1'), now(), '内容')).status,
  'rejected', '生産者の本人の画面からは、伝えられない'
);

-- 内容の形(公開停止の理由と同じ)。
select is(pg_temp.tell('o', 'apple', '理由1', now(), ''), 'invalid_body', '内容が空のときは、伝えない');
select is(pg_temp.tell('o', 'apple', '理由1', now(), null), 'invalid_body', '内容が空の値のときは、伝えない');
select is(pg_temp.tell('o', 'apple', '理由1', now(), ' 前に空白'), 'invalid_body', '前後に空白がある内容は、伝えない');
select is(pg_temp.tell('o', 'apple', '理由1', now(), E'CR\r\nを含む'), 'invalid_body', 'CR を含む内容は、伝えない');
select is(pg_temp.tell('o', 'apple', '理由1', now(), repeat('あ', 501)), 'invalid_body', '501文字の内容は、伝えない');

select is(pg_temp.tell('o', 'nothing', '理由1', now(), '内容'), 'not_found', '記録にない商品には、伝えない');
select is(
  (public.product_admin_send_hide_unresolved(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.pid('banana'),
    pg_temp.hid('apple', '理由1'), now(), '内容')).status,
  'already_unhidden', 'ほかの商品の公開停止の id では、伝えない'
);
select is(pg_temp.tell('o', 'apple', 'ない理由', now(), '内容'), 'already_unhidden', '記録にない公開停止には、伝えない');
select is(pg_temp.tell('o', 'fig', 'いちじくの理由', now(), '内容'), 'not_reported', '修正の報告がない公開停止には、伝えない');
select is(
  pg_temp.tell('o', 'apple', '理由1', now() - interval '1 hour', '内容'), 'report_changed',
  '画面が示していた報告の日時が、今の報告の日時と違うときは、伝えない(画面を開いたあとに、生産者が、もう一度報告した)'
);
select is(pg_temp.tell('o', 'apple', '理由1', null, '内容'), 'report_changed', '報告の日時が空の値のときは、伝えない');
select is(
  (select count(*)::integer from public.product_hide_unresolved_notes), 0, '断られた操作では、記録を作らない'
);
select is(
  (select count(*)::integer from public.sent_notifications where kind = 'product_hide_unresolved'),
  0, '断られた操作では、通知を作らない'
);

-- 伝える。500文字ちょうどと、改行(LF)を含む内容は、受け付ける。スタッフも伝えられる。
select is(
  pg_temp.tell('s', 'apple', '理由1', now(), E'2枚目の写真が、\nまだ前のままです'), 'sent',
  'スタッフは、修正の報告がある公開停止に、修正が済んでいないことを伝えられる'
);
select results_eq(
  $$select n.body, n.product_name, n.fix_reported_at = now(), n.sent_by_admin_id, n.product_id, n.producer_id,
      s.kind, s.recipient_producer_id
    from public.product_hide_unresolved_notes n
    join public.sent_notifications s on s.id = n.notification_id
    where n.hide_record_id = pg_temp.hid('apple', '理由1')$$,
  $$values (E'2枚目の写真が、\nまだ前のままです', 'apple', true, '00000000-0000-0000-0000-0000000000b2'::uuid,
      pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001'::uuid,
      'product_hide_unresolved', '30000000-0000-0000-0000-000000000001'::uuid)$$,
  '伝えた記録に、内容、伝えたときの商品の名前、答えた報告の日時、操作した管理者を残し、生産者への通知を作る'
);
select is(pg_temp.reported('apple', '理由1'), null, '伝えると、その公開停止の報告は、答えたもの(空)になる');
select is(pg_temp.reported('apple', '理由2') is not null, true, 'ほかの公開停止の報告は、残る');
select is(
  (select hidden_at is not null from public.products where name = 'apple'), true, '伝えても、商品は、公開停止のままである'
);
select is(
  (select count(*)::integer from public.product_hide_records where product_id = pg_temp.pid('apple')),
  2, '伝えても、公開停止の記録(公開停止にした、解除した)は、増えない'
);
select is(
  pg_temp.tell('s', 'apple', '理由1', now(), '2回目'), 'not_reported',
  '続けて2回呼ばれても、2回目は伝えない(報告が、答えたものになっているため)'
);
select is(
  (select count(*)::integer from public.product_hide_unresolved_notes), 1, '記録は、1件だけである'
);
select is(pg_temp.tell('o', 'apple', '理由2', now(), repeat('あ', 500)), 'sent', '500文字ちょうどの内容は、伝えられる');

-- 生産者は、修正して、もう一度報告できる。管理者は、もう一度伝えられ、最後に伝えた内容が示される。
update public.product_hide_unresolved_notes set sent_at = now() - interval '2 hours';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  public.product_report_hide_fix(pg_temp.pid('apple'), array[pg_temp.hid('apple', '理由1')]),
  'reported', '伝えられたあとに、もう一度報告できる'
);
select results_eq(
  $$select body, sent_at = now() - interval '2 hours' from public.product_hide_unresolved_notes
    where hide_record_id = pg_temp.hid('apple', '理由1')$$,
  $$values (E'2枚目の写真が、\nまだ前のままです', true)$$,
  '生産者は、自分の商品の、伝えられた内容と日時を読める'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.product_hide_unresolved_notes), 0, 'ほかの生産者は、P1 に伝えた内容を読めない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is(
  (select count(*)::integer from public.product_hide_unresolved_notes), 0, '会員は、伝えた内容を読めない'
);
reset role;
select is(pg_temp.tell('o', 'apple', '理由1', now(), 'まだ直っていません'), 'sent', 'もう一度の報告に、もう一度伝えられる');

-- 管理者の読み取り。解除されていない公開停止の1件ごとに、報告の日時と、最後に伝えた内容を返す(SCR-049)。
update public.product_hide_records set fix_reported_at = now() - interval '3 hours' where id = pg_temp.hid('fig', 'いちじくの理由');
update public.product_hide_records set fix_reported_at = now() - interval '5 hours' where id = pg_temp.hid('honey', 'はちみつの理由');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select reason, fix_reported_at is not null, unresolved_body, unresolved_sent_at = now()
    from public.product_admin_list_open_hides(array[pg_temp.pid('apple'), pg_temp.pid('fig')]) order by reason$$,
  $$values ('いちじくの理由', true, null::text, null::boolean), ('理由1', false, 'まだ直っていません', true),
      ('理由2', false, repeat('あ', 500), false)$$,
  '解除されていない公開停止ごとに、まだ答えていない報告があるかと、最後に伝えた内容と日時を返す(理由1 は、あとで伝えた内容)'
);
select is(public.product_admin_count_fix_reported(), 2, '修正の報告があった商品を数える(fig と honey。apple は、どちらも答えた)');
select results_eq(
  $$select name, total_count from public.product_admin_list_fix_reported(100, 0)$$,
  $$values ('honey', 2::bigint), ('fig', 2::bigint)$$,
  '修正の報告があった商品を、報告の古い順に返す'
);
select results_eq(
  $$select name from public.product_admin_list_fix_reported(1, 1)$$, $$values ('fig')$$,
  '件数と読み飛ばす数を指定できる'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal1"}';
select is(public.product_admin_count_fix_reported(), 0, 'ログインの途中のオーナーには、件数を返さない');
select is(
  (select count(*)::integer from public.product_admin_list_fix_reported(100, 0)), 0,
  'ログインの途中のオーナーには、報告のあった商品を返さない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.product_admin_count_fix_reported(), 0, '生産者には、件数を返さない');
select is(
  (select count(*)::integer from public.product_admin_list_fix_reported(100, 0)), 0, '生産者には、報告のあった商品を返さない'
);
reset role;

-- 商品で数える。1つの商品に、報告のある公開停止が2件あっても、1つと数える。
update public.product_hide_records set fix_reported_at = now() - interval '4 hours'
where product_id = pg_temp.pid('apple') and action = 'hidden';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.product_admin_count_fix_reported(), 3, '報告のある公開停止が2件ある商品は、1つと数える');
select results_eq(
  $$select name from public.product_admin_list_fix_reported(100, 0)$$,
  $$values ('honey'), ('apple'), ('fig')$$, '商品は、1回だけ並ぶ'
);
reset role;

-- 役割が外れた生産者の商品には、伝えない。件数にも入れない。
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000003';
select is(
  pg_temp.tell('o', 'honey', 'はちみつの理由', now() - interval '5 hours', '内容'), 'removed',
  '役割が外れた生産者の商品には、伝えない'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.product_admin_count_fix_reported(), 2, '役割が外れた生産者の商品は、数えない');
select results_eq(
  $$select name from public.product_admin_list_fix_reported(100, 0)$$, $$values ('apple'), ('fig')$$,
  '役割が外れた生産者の商品は、並べない'
);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000031", "session_id": "10000000-0000-0000-0000-000000000031", "role": "authenticated", "aal": "aal2"}';
select is(
  public.product_report_hide_fix(pg_temp.pid('honey'), array[pg_temp.hid('honey', 'はちみつの理由')]),
  'not_producer', '役割が外れた生産者は、報告できない'
);
reset role;

-- 解除した公開停止。報告の日時は、最後の値のまま残り、件数からは外れる。解除した公開停止には、報告も、伝えることもできない。
select is(
  (public.product_admin_unhide(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.pid('fig'),
    pg_temp.hid('fig', 'いちじくの理由'), '修正を確認した')).status,
  'unhidden', '用意: 報告のある公開停止を、解除する'
);
select is(pg_temp.reported('fig', 'いちじくの理由') is not null, true, '解除しても、報告した日時は残る');
select is(
  pg_temp.tell('o', 'fig', 'いちじくの理由', now() - interval '3 hours', '内容'), 'already_unhidden',
  '解除した公開停止には、伝えない'
);
select is(
  (public.product_admin_unhide(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.pid('apple'),
    pg_temp.hid('apple', '理由1'), '修正を確認した')).status,
  'unhidden_one', '用意: 2件のうち、1件を解除する'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.product_admin_count_fix_reported(), 1, '解除した公開停止の報告は、数えない(apple は、残りの1件で数える)');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  public.product_report_hide_fix(pg_temp.pid('fig'), array[pg_temp.hid('fig', 'いちじくの理由')]),
  'not_hidden', '公開停止がすべて解除された商品は、報告できない'
);
select is(
  public.product_report_hide_fix(pg_temp.pid('apple'), array[pg_temp.hid('apple', '理由1')]),
  'not_hidden', '示していた公開停止が、すべて解除されているときは、報告しない(ほかの公開停止が残っていても)'
);
select is(
  public.product_report_hide_fix(pg_temp.pid('apple'), array[pg_temp.unhid('apple')]),
  'not_hidden', '解除の記録の id を渡しても、報告しない'
);
reset role;
-- 解除した公開停止の報告だけが残る商品は、数えず、一覧にも出さない。
select is(pg_temp.reported('apple', '理由1') is not null, true, '用意: apple の、解除した公開停止に、報告した日時が残っている');
select is(
  pg_temp.tell('o', 'apple', '理由2', pg_temp.reported('apple', '理由2'), '残りの1件も、まだです'), 'sent',
  '用意: apple の、残りの公開停止の報告に答える'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.product_admin_count_fix_reported(), 0, '解除した公開停止の報告だけが残る商品は、数えない');
select is(
  (select count(*)::integer from public.product_admin_list_fix_reported(100, 0)), 0,
  '解除した公開停止の報告だけが残る商品は、一覧に出さない'
);
reset role;

-- 表の決まり。
select throws_ok(
  $$update public.product_hide_records set fix_reported_at = now() where action = 'unhidden'$$,
  '23514', null, '解除の記録には、報告した日時を入れられない'
);
select throws_ok(
  $$update public.product_hide_unresolved_notes set body = ' 空白'$$, '23514', null, '伝えた内容は、前後に空白を入れられない'
);
select throws_ok(
  $$update public.product_hide_unresolved_notes set body = repeat('あ', 501)$$, '23514', null,
  '伝えた内容は、501文字にできない'
);
select throws_ok(
  $$update public.product_hide_unresolved_notes set notification_id = (
      select notification_id from public.product_hide_unresolved_notes order by sent_at limit 1)$$,
  '23505', null, '1つの通知を、2つの記録から指せない'
);

-- ===== 生産者のページ(FR-355、FR-356)。商品と同じ作りである。 =====
create function pg_temp.hide_page(a text, p_producer integer, reason text) returns text language sql as $$
  select (public.producer_admin_hide_page(
    pg_temp.sid(a), pg_temp.uid(a), ('30000000-0000-0000-0000-00000000000' || p_producer)::uuid, reason)).status
$$;
create function pg_temp.page_hid(p_producer integer, p_reason text) returns uuid language sql stable security definer as $$
  select r.id from public.producer_page_hide_records r
  where r.producer_id = ('30000000-0000-0000-0000-00000000000' || p_producer)::uuid
    and r.action = 'hidden' and r.reason = p_reason
$$;
create function pg_temp.page_reported(p_producer integer, p_reason text) returns timestamptz language sql stable as $$
  select fix_reported_at from public.producer_page_hide_records where id = pg_temp.page_hid(p_producer, p_reason)
$$;
grant execute on function pg_temp.page_hid(integer, text) to authenticated;
create function pg_temp.tell_page(a text, p_producer integer, p_reason text, p_reported_at timestamptz, p_body text)
returns text language sql as $$
  select (public.producer_admin_send_page_hide_unresolved(
    pg_temp.sid(a), pg_temp.uid(a), ('30000000-0000-0000-0000-00000000000' || p_producer)::uuid,
    coalesce(pg_temp.page_hid(p_producer, p_reason), '99999999-0000-0000-0000-000000000000'), p_reported_at, p_body)).status
$$;

select is(pg_temp.hide_page('o', 1, 'ページの理由1'), 'hidden', '用意: P1 のページを公開停止にする');
select is(pg_temp.hide_page('o', 1, 'ページの理由2'), 'hide_added', '用意: P1 のページに、公開停止を追加する');
select is(pg_temp.hide_page('o', 2, 'P2 のページの理由'), 'hidden', '用意: P2 のページを公開停止にする');

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is(
  public.producer_report_page_hide_fix(array[pg_temp.page_hid(1, 'ページの理由1')]), 'not_producer', '会員は、ページの修正を報告できない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000031", "session_id": "10000000-0000-0000-0000-000000000031", "role": "authenticated", "aal": "aal2"}';
select is(
  public.producer_report_page_hide_fix(array[pg_temp.page_hid(1, 'ページの理由1')]), 'not_producer',
  '役割が外れた生産者は、ページの修正を報告できない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is(
  public.producer_report_page_hide_fix(array[pg_temp.page_hid(1, 'ページの理由1')]), 'not_hidden',
  'ほかの生産者のページの公開停止の id を渡しても、報告しない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_report_page_hide_fix('{}'), 'not_hidden', '画面が公開停止を示していなかったときは、報告しない');
select is(public.producer_report_page_hide_fix(null), 'not_hidden', '示していた公開停止が空の値のときも、報告しない');
reset role;
select is(
  (select count(*)::integer from public.producer_page_hide_records where fix_reported_at is not null),
  0, '断られた報告では、報告した日時は、どの記録にも残らない'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  public.producer_report_page_hide_fix(array[pg_temp.page_hid(1, 'ページの理由1'), pg_temp.page_hid(2, 'P2 のページの理由')]),
  'reported', '生産者は、自分の公開停止のページの修正を報告できる'
);
select results_eq(
  $$select reason, fix_reported_at = now() from public.producer_page_hide_records order by reason$$,
  $$values ('ページの理由1', true), ('ページの理由2', null::boolean)$$,
  '生産者は、自分の記録の、報告した日時を読める。示していた公開停止にだけ、残る'
);
select throws_ok(
  $$update public.producer_page_hide_records set fix_reported_at = null$$, '42501', null,
  '生産者は、表を書き換えて、報告した日時を変えられない'
);
reset role;
select is(pg_temp.page_reported(2, 'P2 のページの理由'), null, '一緒に渡した、ほかの生産者の公開停止には、残らない');
select is(
  (select count(*)::integer from public.sent_notifications where kind like 'producer_page%' and kind <> 'producer_page_hidden'),
  0, 'ページの報告では、通知を作らない'
);

select is(
  (public.producer_admin_send_page_hide_unresolved('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    '30000000-0000-0000-0000-000000000001', pg_temp.page_hid(1, 'ページの理由1'), now(), '内容')).status,
  'rejected', '会員の画面からは、ページについて伝えられない'
);
select is(
  (public.producer_admin_send_page_hide_unresolved('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1',
    '30000000-0000-0000-0000-000000000001', pg_temp.page_hid(1, 'ページの理由1'), now(), '内容')).status,
  'rejected', 'ログインの途中のオーナーの画面からは、ページについて伝えられない'
);
select is(
  (public.producer_admin_send_page_hide_unresolved('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1',
    '30000000-0000-0000-0000-000000000001', pg_temp.page_hid(1, 'ページの理由1'), now(), '内容')).status,
  'rejected', '外したスタッフは、ページについて伝えられない'
);
select is(pg_temp.tell_page('o', 1, 'ページの理由1', now(), ''), 'invalid_body', 'ページ: 内容が空のときは、伝えない');
select is(pg_temp.tell_page('o', 1, 'ページの理由1', now(), repeat('あ', 501)), 'invalid_body', 'ページ: 501文字の内容は、伝えない');
select is(
  (public.producer_admin_send_page_hide_unresolved(pg_temp.sid('o'), pg_temp.uid('o'),
    '99999999-0000-0000-0000-000000000000', pg_temp.page_hid(1, 'ページの理由1'), now(), '内容')).status,
  'not_found', '記録にない生産者には、伝えない'
);
select is(
  (public.producer_admin_send_page_hide_unresolved(pg_temp.sid('o'), pg_temp.uid('o'),
    '30000000-0000-0000-0000-000000000002', pg_temp.page_hid(1, 'ページの理由1'), now(), '内容')).status,
  'already_unhidden', 'ほかの生産者のページの公開停止の id では、伝えない'
);
select is(pg_temp.tell_page('o', 1, 'ページの理由2', now(), '内容'), 'not_reported', 'ページ: 修正の報告がない公開停止には、伝えない');
select is(
  pg_temp.tell_page('o', 1, 'ページの理由1', now() - interval '1 hour', '内容'), 'report_changed',
  'ページ: 画面が示していた報告の日時が、今の報告の日時と違うときは、伝えない'
);
select is(pg_temp.tell_page('o', 1, 'ページの理由1', null, '内容'), 'report_changed', 'ページ: 報告の日時が空の値のときは、伝えない');
select is(
  (select count(*)::integer from public.producer_page_hide_unresolved_notes), 0, 'ページ: 断られた操作では、記録を作らない'
);

-- 件数と、生産者の一覧(SCR-046、SCR-047)。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_count_page_fix_reported(), 1, 'ページの修正の報告があった生産者を数える');
select results_eq(
  $$select email, page_hidden, page_fix_reported_at = now() from public.producer_list_producers() order by email$$,
  $$values ('p1@example.com', true, true), ('p2@example.com', true, null::boolean),
      ('p3@example.com', false, null::boolean), ('p4@example.com', false, null::boolean)$$,
  '生産者の一覧に、ページが公開停止かどうかと、まだ答えていない報告の日時を返す'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_count_page_fix_reported(), 0, '生産者には、件数を返さない');
reset role;

select is(
  pg_temp.tell_page('s', 1, 'ページの理由1', now(), E'紹介文の2行目が、\nまだ前のままです'), 'sent',
  'スタッフは、ページの修正の報告がある公開停止に、修正が済んでいないことを伝えられる'
);
select results_eq(
  $$select n.body, n.fix_reported_at = now(), n.sent_by_admin_id, n.producer_id, s.kind, s.recipient_producer_id
    from public.producer_page_hide_unresolved_notes n
    join public.sent_notifications s on s.id = n.notification_id
    where n.hide_record_id = pg_temp.page_hid(1, 'ページの理由1')$$,
  $$values (E'紹介文の2行目が、\nまだ前のままです', true, '00000000-0000-0000-0000-0000000000b2'::uuid,
      '30000000-0000-0000-0000-000000000001'::uuid, 'producer_page_hide_unresolved',
      '30000000-0000-0000-0000-000000000001'::uuid)$$,
  'ページ: 伝えた記録に、内容、答えた報告の日時、操作した管理者を残し、生産者への通知を作る'
);
select is(pg_temp.page_reported(1, 'ページの理由1'), null, 'ページ: 伝えると、その公開停止の報告は、答えたものになる');
select is(
  (select hidden_at is not null from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  true, 'ページ: 伝えても、公開停止のままである'
);
select is(
  pg_temp.tell_page('s', 1, 'ページの理由1', now(), '2回目'), 'not_reported', 'ページ: 続けて2回呼ばれても、2回目は伝えない'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_count_page_fix_reported(), 0, 'ページ: 答えた報告は、数えない');
select results_eq(
  $$select reason, fix_reported_at is not null, unresolved_body, unresolved_sent_at = now()
    from public.producer_admin_list_open_page_hides('30000000-0000-0000-0000-000000000001') order by reason$$,
  $$values ('ページの理由1', false, E'紹介文の2行目が、\nまだ前のままです', true),
      ('ページの理由2', false, null::text, null::boolean)$$,
  'ページ: 解除されていない公開停止ごとに、報告があるかと、最後に伝えた内容と日時を返す'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select body from public.producer_page_hide_unresolved_notes$$, $$values (E'紹介文の2行目が、\nまだ前のままです')$$,
  '生産者は、自分のページの、伝えられた内容を読める'
);
select is(
  public.producer_report_page_hide_fix(array[pg_temp.page_hid(1, 'ページの理由1'), pg_temp.page_hid(1, 'ページの理由2')]),
  'reported', 'ページ: 伝えられたあとに、もう一度報告できる'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.producer_page_hide_unresolved_notes), 0, 'ほかの生産者は、P1 のページに伝えた内容を読めない'
);
reset role;

-- 役割が外れた生産者のページ。伝えず、数えず、一覧の報告の日時も空にする。
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000001';
select is(
  pg_temp.tell_page('o', 1, 'ページの理由1', now(), '内容'), 'removed', '役割が外れた生産者のページには、伝えない'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_count_page_fix_reported(), 0, '役割が外れた生産者は、数えない');
select results_eq(
  $$select page_hidden, page_fix_reported_at from public.producer_list_producers() where email = 'p1@example.com'$$,
  $$values (true, null::timestamptz)$$, '役割が外れた生産者では、一覧の報告の日時を空にする'
);
reset role;
update public.producers set removed_at = null where id = '30000000-0000-0000-0000-000000000001';

-- 解除した公開停止。
select is(
  (public.producer_admin_unhide_page(pg_temp.sid('o'), pg_temp.uid('o'), '30000000-0000-0000-0000-000000000001',
    pg_temp.page_hid(1, 'ページの理由1'), '修正を確認した')).status,
  'unhidden_one', '用意: ページの公開停止を、1件解除する'
);
select is(
  pg_temp.tell_page('o', 1, 'ページの理由1', now(), '内容'), 'already_unhidden', 'ページ: 解除した公開停止には、伝えない'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_count_page_fix_reported(), 1, 'ページ: 解除していない公開停止の報告が残っていれば、数える');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  public.producer_report_page_hide_fix(array[pg_temp.page_hid(1, 'ページの理由1')]), 'not_hidden',
  'ページ: 示していた公開停止が、すべて解除されているときは、報告しない'
);
reset role;
select is(
  pg_temp.page_reported(2, 'P2 のページの理由'), null,
  'ページ: ほかの生産者のページの公開停止の id を渡しても、その公開停止には、報告を残さない'
);
-- 最後に伝えた内容を示す。同じトランザクションの中では now() が同じため、前の記録の日時を古くしてから、もう一度伝える。
select is(
  pg_temp.tell_page('o', 1, 'ページの理由2', pg_temp.page_reported(1, 'ページの理由2'), '1回目の内容'), 'sent',
  '用意: ページの、残りの公開停止の報告に答える'
);
update public.producer_page_hide_unresolved_notes set sent_at = now() - interval '1 hour'
where hide_record_id = pg_temp.page_hid(1, 'ページの理由2');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_count_page_fix_reported(), 0, 'ページ: 解除した公開停止の報告だけが残る生産者は、数えない');
select results_eq(
  $$select page_hidden, page_fix_reported_at from public.producer_list_producers() where email = 'p1@example.com'$$,
  $$values (true, null::timestamptz)$$, 'ページ: 解除した公開停止の報告は、一覧の報告の日時に出さない'
);
-- ほかの生産者(P2。ページは公開停止)は、P1 のページの公開停止に、報告を残せない。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is(
  public.producer_report_page_hide_fix(array[pg_temp.page_hid(1, 'ページの理由2')]), 'not_hidden',
  'ページ: ほかの生産者のページの公開停止だけを渡したときは、報告しない'
);
reset role;
select is(pg_temp.page_reported(1, 'ページの理由2'), null, 'ページ: ほかの生産者は、報告を残せない');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  public.producer_report_page_hide_fix(array[pg_temp.page_hid(1, 'ページの理由2')]), 'reported',
  '用意: P1 が、もう一度報告する'
);
reset role;
select is(
  pg_temp.tell_page('s', 1, 'ページの理由2', now(), '2回目の内容'), 'sent', '用意: もう一度伝える'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select reason, unresolved_body from public.producer_admin_list_open_page_hides('30000000-0000-0000-0000-000000000001')$$,
  $$values ('ページの理由2', '2回目の内容')$$, 'ページ: 2回伝えたときは、最後に伝えた内容を返す'
);
reset role;
select throws_ok(
  $$update public.producer_page_hide_unresolved_notes set notification_id = (
      select notification_id from public.producer_page_hide_unresolved_notes order by sent_at limit 1)$$,
  '23505', null, 'ページ: 1つの通知を、2つの記録から指せない'
);
select throws_ok(
  $$update public.producer_page_hide_records set fix_reported_at = now() where action = 'unhidden'$$,
  '23514', null, 'ページ: 解除の記録には、報告した日時を入れられない'
);
select throws_ok(
  $$update public.producer_page_hide_unresolved_notes set body = E'CR\r'$$, '23514', null,
  'ページ: 伝えた内容は、CR を含められない'
);

-- 送った通知の決まり。宛先は、生産者である。
select throws_ok(
  $$insert into public.sent_notifications (id, kind, recipient_member_id)
    values (gen_random_uuid(), 'product_hide_unresolved', '00000000-0000-0000-0000-0000000000d2')$$,
  '23514', null, '修正が済んでいないことを伝える通知は、生産者のほかを宛先にできない'
);
select throws_ok(
  $$insert into public.sent_notifications (id, kind, recipient_member_id)
    values (gen_random_uuid(), 'producer_page_hide_unresolved', '00000000-0000-0000-0000-0000000000d2')$$,
  '23514', null, 'ページの通知も、生産者のほかを宛先にできない'
);

select * from finish();
rollback;
