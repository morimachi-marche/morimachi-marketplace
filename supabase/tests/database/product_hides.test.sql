-- 管理者が、商品を公開停止にし、公開停止を解除する(Issue #464。FR-177〜FR-184、FR-203、FR-221、FR-224)の表と関数を確かめる。
-- 公開停止は、問題1件ごとの記録で、1つの商品が、同時に複数持てる(Issue #492)。
-- ログインしている人のリクエストは、ロールを authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(229);

-- 表と関数の権限(AUTH-039〜AUTH-041、TST-036)。
select ok(
  not has_table_privilege('anon', 'public.product_hide_records', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'public.product_hide_records', 'insert, update, delete'),
  '公開停止の記録の表は、anon からは読み書きできず、authenticated からは書き込めない'
);
select ok(
  bool_and(has_column_privilege('authenticated', 'public.product_hide_records', c, 'select')),
  '公開停止の記録の、理由、日時、解除した記録の列は、authenticated が読める(行は、行ごとの決まりで自分のものに限る)'
)
from unnest(array['id', 'product_id', 'producer_id', 'action', 'reason', 'changed_at', 'hidden_record_id']) c;
select ok(
  bool_and(not has_column_privilege('authenticated', 'public.product_hide_records', c, 'select')),
  '公開停止の記録の、操作した管理者、商品の名前、解除したときの状態、通知、操作のあとの件数の列は、authenticated から読めない'
)
from unnest(array[
  'changed_by_admin_id', 'product_name', 'restored_status', 'restored_sales_stopped', 'notification_id', 'open_hides_after'
]) c;
select ok(
  has_table_privilege('service_role', 'public.product_hide_records', 'select')
  and not has_table_privilege('service_role', 'public.product_hide_records', 'insert, update, delete'),
  '公開停止の記録の表は、service_role が読めるだけで、書き込みは関数で行う'
);
select ok(
  bool_and(
    has_function_privilege('service_role', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
  ),
  '公開停止にする関数、解除する関数、写真を置き換える関数は、service_role だけが呼べる(FR-203)'
)
from unnest(array[
  'public.product_admin_hide(uuid, uuid, uuid, text)',
  'public.product_admin_unhide(uuid, uuid, uuid, uuid, text)',
  'public.product_list_hidden_photos(integer, uuid)',
  'public.product_replace_hidden_photo(uuid, text, text)'
]::regprocedure[]) f;
select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '管理者が記録を読む関数、解除されていない公開停止を読む関数、商品をさがす関数は、authenticated だけが呼べる'
)
from unnest(array[
  'public.product_admin_list_hide_records(uuid)',
  'public.product_admin_list_open_hides(uuid[])',
  'public.product_admin_list(boolean, uuid, text, integer, integer)'
]::regprocedure[]) f;
select ok(
  not has_function_privilege('anon', 'private.product_hide_reason_is_valid(text)', 'execute')
  and not has_function_privilege('authenticated', 'private.product_hide_reason_is_valid(text)', 'execute')
  and not has_function_privilege('service_role', 'private.product_hide_reason_is_valid(text)', 'execute'),
  '中で使う関数は、どのロールからも呼べない'
);

-- 用意: オーナー O(ログインを終えた a1、ログインの途中 a2)、スタッフ S(b1)、外したスタッフ R(c1)、会員 M(d1)、
-- 生産者 P1(11)、生産者 P2(21)、生産者 P3(31。あとで役割を外す)、生産者 P4(41。役割が外れている)。
delete from public.home_section_items;
delete from public.home_sections;
delete from public.login_sessions;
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
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', null, now()),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', now(), now()),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', now(), now()),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', null, now()),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', now(), now()),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', now(), now());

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

-- P1: apple(公開)、banana(公開)、draft1(下書き)、stored(非公開)、fig(公開)。P2: grape(公開)。P3: honey(公開)。
-- P4: jam(公開したまま、役割が外れた)。
select pg_temp.add(1, 'apple', 'published', 1);
select pg_temp.add(1, 'banana', 'published', 2);
select pg_temp.add(1, 'draft1', 'draft', 0);
select pg_temp.add(1, 'stored', 'archived', 3);
select pg_temp.add(1, 'fig', 'published', 4);
select pg_temp.add(2, 'grape', 'published', 5);
select pg_temp.add(3, 'honey', 'published', 6);
select pg_temp.add(4, 'jam', 'published', 7);
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000004';

-- トップページのセクション。「りんごだけ」は apple だけ、「まとめ」は apple と grape を並べる。
insert into public.home_sections (id, kind, heading, sort_order) values
  ('60000000-0000-0000-0000-000000000001', 'product', 'りんごだけ', 1),
  ('60000000-0000-0000-0000-000000000002', 'product', 'まとめ', 2);
insert into public.home_section_items (section_id, kind, product_id, sort_order) values
  ('60000000-0000-0000-0000-000000000001', 'product', pg_temp.pid('apple'), 1),
  ('60000000-0000-0000-0000-000000000002', 'product', pg_temp.pid('apple'), 1),
  ('60000000-0000-0000-0000-000000000002', 'product', pg_temp.pid('grape'), 2);

-- 呼び出しを短く書くための関数。a は管理者(o: オーナー、s: スタッフ)、p_name は商品の名前。
create function pg_temp.hide(a text, p_name text, reason text) returns public.product_hide_result language sql as $$
  select public.product_admin_hide(
    ('10000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    ('00000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    coalesce(pg_temp.pid(p_name), '99999999-0000-0000-0000-000000000000'), reason)
$$;
-- 商品の、解除されていない公開停止の記録(「公開停止にした」記録)の id。解除のページが示して、関数に渡す値である。
-- 解除されていない公開停止が1件のときに使う(2件以上のときは、理由で選ぶ pg_temp.hid_of を使う)。
create function pg_temp.hid(p_name text) returns uuid language sql stable as $$
  select r.id from public.product_hide_records r
  where r.product_id = pg_temp.pid(p_name) and r.action = 'hidden'
    and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
$$;
-- 画面が示していた公開停止の記録(p_record)を渡して、解除する。
create function pg_temp.unhide_shown(a text, p_name text, p_record uuid, reason text)
returns public.product_hide_result language sql as $$
  select public.product_admin_unhide(
    ('10000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    ('00000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    coalesce(pg_temp.pid(p_name), '99999999-0000-0000-0000-000000000000'), p_record, reason)
$$;
-- 今の公開停止の記録を渡して、解除する(画面を開いてすぐに解除したとき)。
create function pg_temp.unhide(a text, p_name text, reason text) returns public.product_hide_result language sql as $$
  select pg_temp.unhide_shown(a, p_name, pg_temp.hid(p_name), reason)
$$;
-- 購入者に見せる読み取りの結果を、名前の並びで返す道具。
create function pg_temp.listed(p_producer integer default null) returns text language sql as $$
  select coalesce(string_agg(name, ',' order by name), '')
  from public.product_list_public(('30000000-0000-0000-0000-00000000000' || p_producer)::uuid, false, null, 100, 0);
$$;
create function pg_temp.readable() returns text language sql as $$
  select coalesce(string_agg(name, ',' order by name), '') from public.products;
$$;
-- 管理者が商品をさがす関数の結果を、返った順の名前の並びで返す道具。
create function pg_temp.found(
  p_only_hidden boolean, p_producer integer default null, p_keyword text default null,
  p_limit integer default 100, p_offset integer default 0
) returns text language sql as $$
  select coalesce(string_agg(l.name, ',' order by l.position), '')
  from (
    select name, row_number() over () as position
    from public.product_admin_list(
      p_only_hidden, ('30000000-0000-0000-0000-00000000000' || p_producer)::uuid, p_keyword, p_limit, p_offset
    )
  ) l;
$$;
grant execute on function pg_temp.listed(integer) to anon, authenticated;
grant execute on function pg_temp.readable() to anon, authenticated;
grant execute on function pg_temp.found(boolean, integer, text, integer, integer) to anon, authenticated;

-- 公開停止にできるのと、解除できるのは、ログインを終えた、外されていない管理者だけである(FR-177、FR-203、AUTH-039)。
select is(
  (public.product_admin_hide('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    pg_temp.pid('apple'), '理由')).status,
  'rejected', '会員の画面からは、公開停止にできない'
);
select is(
  (public.product_admin_hide('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.pid('apple'), '理由')).status,
  'rejected', 'ログインの途中のオーナーの画面からは、公開停止にできない'
);
select is(
  (public.product_admin_hide('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1',
    pg_temp.pid('apple'), '理由')).status,
  'rejected', '外したスタッフは、公開停止にできない'
);
select is(
  (public.product_admin_hide('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    pg_temp.pid('apple'), '理由')).status,
  'rejected', '2段階目を終えた生産者は、自分の商品も公開停止にできない'
);
select is(
  (public.product_admin_hide('10000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.pid('apple'), '理由')).status,
  'rejected', '記録にないセッションからは、公開停止にできない'
);
select is(
  (select count(*)::integer from public.products where hidden_at is not null)
    + (select count(*)::integer from public.product_hide_records)
    + (select count(*)::integer from public.sent_notifications),
  0, '断ったときは、状態、記録、通知のどれも書かない'
);

-- 理由と、相手(FR-177)。
select is((pg_temp.hide('o', 'apple', null)).status, 'invalid_reason', '理由がないと、公開停止にできない');
select is((pg_temp.hide('o', 'apple', '')).status, 'invalid_reason', '理由が空だと、公開停止にできない');
select is((pg_temp.hide('o', 'apple', '   ')).status, 'invalid_reason', '理由が空白だけだと、公開停止にできない');
select is((pg_temp.hide('o', 'apple', ' 理由')).status, 'invalid_reason', '前後に空白のある理由は、受け付けない');
select is((pg_temp.hide('o', 'apple', repeat('あ', 501))).status, 'invalid_reason', '501文字の理由は、受け付けない');
select is((pg_temp.hide('o', 'apple', E'1行目\r\n2行目')).status, 'invalid_reason', 'CR を含む理由は、受け付けない');
select is((pg_temp.hide('o', 'nothing', '理由')).status, 'not_found', '記録にない商品は、公開停止にできない');
select is((pg_temp.hide('o', 'draft1', '理由')).status, 'not_published', '下書きは、公開停止にしない(購入者に見えないため)');
select is((pg_temp.hide('o', 'stored', '理由')).status, 'not_published', '非公開の商品は、公開停止にしない(購入者に見えないため)');
select is((pg_temp.hide('o', 'jam', '理由')).status, 'removed', '役割が外れた生産者の商品は、公開停止にしない(開けないため)');
select is(
  (select count(*)::integer from public.products where hidden_at is not null)
    + (select count(*)::integer from public.product_hide_records)
    + (select count(*)::integer from public.sent_notifications),
  0, '理由の形が違うときと、相手が違うときは、何も書かない'
);

-- 公開停止にする前は、購入者が読める。
set local role anon;
select is(pg_temp.readable(), 'apple,banana,fig,grape,honey', '公開停止にする前は、ログインしていない人が、公開した商品を読める');
select is(
  (select count(*)::integer from public.admin_list_home_sections_public()), 2, '公開停止にする前は、2つのセクションが出る'
);
reset role;

-- スタッフが、apple を公開停止にする(FR-177。オーナーとスタッフの両方が使える)。
create temp table hide1 as select * from pg_temp.hide('s', 'apple', repeat('あ', 500));
grant select on hide1 to anon, authenticated;
select is((select status from hide1), 'hidden', 'スタッフが、500文字の理由で、公開した商品を公開停止にできる');
select is((select cardinality(notification_ids) from hide1), 1, '公開停止にすると、通知の id を1つ返す');
select row_eq(
  $$select hidden_at is not null, status, sales_stopped, stock, version, updated_at, photo_paths
    from public.products where name = 'apple'$$,
  row(true, 'published'::text, false, 5, 1, '2026-01-01T00:00:00Z'::timestamptz, array[pg_temp.photo(1, 1)]),
  '公開停止にした日時が入り、商品のほかの値(状態、版の番号、更新した日時を含む)は変えない'
);
select row_eq(
  $$select product_id = pg_temp.pid('apple'), producer_id, action, reason, product_name, changed_by_admin_id,
      restored_status, restored_sales_stopped, notification_id = (select notification_ids[1] from hide1)
    from public.product_hide_records$$,
  row(true, '30000000-0000-0000-0000-000000000001'::uuid, 'hidden'::text, repeat('あ', 500), 'apple'::text,
    '00000000-0000-0000-0000-0000000000b2'::uuid, null::text, null::boolean, true),
  '公開停止にしたことを、操作した管理者、理由、商品の名前とともに記録する(FR-184)'
);
select row_eq(
  $$select kind, recipient_producer_id, id = (select notification_ids[1] from hide1), sent_at from public.sent_notifications$$,
  row('product_hidden'::text, '30000000-0000-0000-0000-000000000001'::uuid, true, null::timestamptz),
  '公開停止にすると、その生産者への通知を1件記録する(FR-180)'
);
select is((select count(*)::integer from public.products where hidden_at is not null), 1, 'ほかの商品は、公開停止にならない');

-- 同じ理由で、続けて2回送られたとき(公開停止を追加する場面は、最後の節で確かめる)。
select is(
  (pg_temp.hide('o', 'apple', repeat('あ', 500))).status, 'duplicate_reason',
  '同じ理由の、解除されていない公開停止があるときは、もう一度は公開停止にしない'
);
select is(
  (select count(*)::integer from public.product_hide_records) + (select count(*)::integer from public.sent_notifications),
  2, '同じ理由で続けて送られたときは、記録も通知も増えない'
);

-- 購入者に出ないこと(FR-178)。
set local role anon;
select is(pg_temp.readable(), 'banana,fig,grape,honey', 'ログインしていない人は、公開停止の商品の行を読めない');
select is(pg_temp.listed(1), 'banana,fig', '公開停止の商品は、その生産者の商品の一覧(生産者のページ)に出ない');
select is(pg_temp.listed(), 'banana,fig,grape,honey', '公開停止の商品は、商品の一覧に出ない');
select is(
  (select count(*)::integer from public.product_search_public('apple', 100, 0)), 0, '公開停止の商品は、検索に出ない'
);
select is(
  (select count(*)::integer from public.product_search_public('banana', 100, 0)), 1, 'ほかの商品は、検索に出る'
);
select results_eq(
  $$select heading from public.admin_list_home_sections_public()$$,
  $$values ('まとめ'::text)$$,
  '公開停止の商品だけのセクションは、トップページに出ない'
);
select results_eq(
  $$select name from public.admin_list_home_section_products_public(null, 8)$$,
  $$values ('grape'::text)$$,
  '公開停止の商品は、トップページのセクションに出ない'
);
select throws_ok($$select reason from public.product_hide_records$$, '42501', null, 'ログインしていない人は、公開停止の記録を読めない');
select throws_ok(
  $$select public.product_admin_unhide('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.pid('apple'), pg_temp.hid('apple'), '理由')$$,
  '42501', null, 'ログインしていない人は、解除する関数を呼べない'
);
select throws_ok(
  $$select * from public.product_admin_list(false, null, null, 100, 0)$$,
  '42501', null, 'ログインしていない人は、管理者が商品をさがす関数を呼べない'
);
reset role;
select is(
  public.admin_add_home_section_item('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    '60000000-0000-0000-0000-000000000001', pg_temp.pid('banana')),
  'added', '公開している商品は、トップページのセクションに足せる'
);
select is(
  public.admin_add_home_section_item('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    '60000000-0000-0000-0000-000000000001', pg_temp.pid('apple')),
  'not_listed', '公開停止の商品は、トップページのセクションに足せない'
);

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is(pg_temp.readable(), 'banana,fig,grape,honey', '会員は、公開停止の商品の行を読めない');
select is((select count(*)::integer from public.product_hide_records), 0, '会員は、公開停止の記録を読めない');
select is(
  (select count(*)::integer from public.product_admin_list_hide_records(pg_temp.pid('apple'))),
  0, '会員は、記録を読む関数からも読めない'
);
select is(pg_temp.found(false), '', '会員は、管理者が商品をさがす関数から、何も読めない');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.readable(), 'banana,fig,grape,honey', 'ほかの生産者は、公開停止の商品の行を読めない');
select is((select count(*)::integer from public.product_hide_records), 0, 'ほかの生産者は、P1 の商品の公開停止の記録(理由)を読めない');
select is(pg_temp.found(false), '', '生産者は、管理者が商品をさがす関数から、何も読めない');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  (select hidden_at is not null from public.products where name = 'apple'),
  true, '生産者は、自分の商品が公開停止であることを読める'
);
select results_eq(
  $$select action, reason from public.product_hide_records$$,
  $$values ('hidden'::text, repeat('あ', 500))$$,
  '生産者は、自分の商品の公開停止の理由を読める'
);
select throws_ok(
  $$select changed_by_admin_id from public.product_hide_records$$,
  '42501', null, '生産者は、操作した管理者を読めない'
);
select throws_ok(
  $$update public.products set hidden_at = null$$, '42501', null, '生産者は、表を書き換えて公開停止を解除することはできない(FR-203)'
);
select throws_ok(
  $$select public.product_admin_unhide('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    pg_temp.pid('apple'), pg_temp.hid('apple'), '理由')$$,
  '42501', null, '生産者は、解除する関数を呼べない(FR-203)'
);
select is(
  (select count(*)::integer from public.product_admin_list_hide_records(pg_temp.pid('apple'))),
  0, '生産者は、管理者向けの記録を読む関数からは読めない'
);
-- 公開停止の間も、生産者は、商品を編集できる(FR-181)。
select is(
  (public.product_save(
    p_no_hokkaido_okinawa => false, p_accepts_delivery_date => false, p_order_answer_required => false,
    p_product_id => pg_temp.pid('apple'), p_expected_version => 1, p_name => 'apple', p_description => '直した説明',
    p_price => 1200, p_stock => 3, p_tax_rate => 'reduced', p_fulfillment_method => 'shipping',
    p_shipping_fee_type => 'flat', p_flat_shipping_fee => 800, p_delivery_days => 3::smallint,
    p_accepts_buyer_returns => false, p_unit_label => '個', p_photo_paths => array[pg_temp.photo(1, 1)]
  )).status,
  'saved', '公開停止の間も、商品を保存できる(FR-181)'
);
select is(public.product_set_sales_stopped(pg_temp.pid('apple'), true), 'saved', '公開停止の間も、販売を止められる');
reset role;
select row_eq(
  $$select hidden_at is not null, status, description, price, stock, sales_stopped from public.products where name = 'apple'$$,
  row(true, 'published'::text, '直した説明'::text, 1200, 3, true),
  '生産者が保存しても、公開停止のままである(FR-203)'
);
set local role anon;
select is(pg_temp.readable(), 'banana,fig,grape,honey', '生産者が保存しても、購入者には出ない');
reset role;

-- 管理者は、公開停止の商品と、記録を読める(SCR-049)。
-- 同じ書き込みの中では now() が進まないため、公開停止にした日時を、少し前の時刻にする(生産者が、そのあとに編集した形にする)。
update public.products set hidden_at = now() - interval '1 minute' where name = 'apple';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(
  pg_temp.readable(), 'apple,banana,fig,grape,honey,jam,stored',
  '管理者は、公開停止の商品、非公開の商品、役割が外れた生産者の商品の行を読める。下書きは読めない'
);
select results_eq(
  $$select action, reason, changed_by_email from public.product_admin_list_hide_records(pg_temp.pid('apple'))$$,
  $$values ('hidden'::text, repeat('あ', 500), 'staff@example.com'::text)$$,
  '管理者は、記録を、操作した管理者のメールアドレスとともに読める(FR-184)'
);
select is(
  (select count(*)::integer from public.product_admin_list_hide_records(pg_temp.pid('banana'))),
  0, '記録のない商品では、行を返さない'
);

-- 管理者が、商品をさがす(SCR-049)。
select row_eq(
  $$select name, producer_id, producer_name, producer_removed, photo_path, status, sales_stopped, stock,
      hidden_at is not null, edited_at is not null, total_count
    from public.product_admin_list(true, null, null, 100, 0)$$,
  row('apple'::text, '30000000-0000-0000-0000-000000000001'::uuid, '見本農園'::text, false, pg_temp.photo(1, 1),
    'published'::text, true, 3, true, true, 1::bigint),
  '公開停止にしている商品を、公開停止にした日時と、生産者がそのあとに編集した日時とともに返す'
);
select results_eq(
  $$select product_id = pg_temp.pid('apple'), reason
    from public.product_admin_list_open_hides(array[pg_temp.pid('apple'), pg_temp.pid('banana')])$$,
  $$values (true, repeat('あ', 500))$$,
  '公開停止にしている商品の理由は、解除されていない公開停止を読む関数で返す(公開停止でない商品の行は、返さない)'
);
select is(
  pg_temp.found(false), 'apple,banana,fig,grape,honey,jam',
  '公開停止だけに絞らないときは、公開した商品と、公開停止の商品を、公開した日時の新しい順に返す。下書きと、公開停止でない非公開の商品は返さない'
);
select is(pg_temp.found(false, 1), 'apple,banana,fig', '生産者で絞れる');
select is(pg_temp.found(false, null, 'an'), 'banana', '商品の名前に言葉を含む商品だけにできる');
select is(pg_temp.found(false, null, 'a e'), 'apple,grape', '言葉が複数のときは、すべてを含む商品だけにする');
select is(pg_temp.found(false, null, '   '), 'apple,banana,fig,grape,honey,jam', '空白だけの言葉では、絞り込まない');
select is(pg_temp.found(false, null, repeat('a', 51)), '', '上限を超える言葉のときは、何も返さない');
select is(pg_temp.found(false, null, '説明'), '', '商品の説明は、さがす対象にしない');
select is(pg_temp.found(false, null, null, 2, 1), 'banana,fig', '読む件数と、読み飛ばす件数を渡せる');
select is(
  (select total_count from public.product_admin_list(false, null, null, 2, 1) limit 1), 6::bigint,
  '絞り込んだあとの、すべての件数を返す'
);
select is(pg_temp.found(false, null, null, 0), 'apple', '読む件数が0以下のときは、1件を返す');
select row_eq(
  $$select producer_name, producer_removed, hidden_at, edited_at
    from public.product_admin_list(false, null, 'jam', 100, 0)$$,
  row(null::text, true, null::timestamptz, null::timestamptz),
  '役割が外れた生産者の商品は、役割が外れていることとともに返す。公開停止でない商品は、公開停止にした日時と、編集した日時を返さない'
);
select is(
  (select producer_name from public.product_admin_list(false, null, 'grape', 100, 0)), '表記の名前',
  '表示名のない生産者は、特定商取引法に基づく表記の名前で返す'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal1"}';
select is(pg_temp.found(false), '', 'ログインの途中のオーナーは、管理者が商品をさがす関数から、何も読めない');
select is(pg_temp.readable(), 'banana,fig,grape,honey', 'ログインの途中のオーナーは、公開停止の商品の行を読めない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c1", "session_id": "10000000-0000-0000-0000-0000000000c1", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.found(false), '', '外したスタッフは、管理者が商品をさがす関数から、何も読めない');
select is(
  (select count(*)::integer from public.product_admin_list_hide_records(pg_temp.pid('apple'))),
  0, '外したスタッフは、記録を読めない'
);
reset role;

-- 公開停止を解除する(FR-183、FR-184、FR-203、FR-221、FR-224)。
select is(
  (public.product_admin_unhide('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    pg_temp.pid('apple'), pg_temp.hid('apple'), '理由')).status,
  'rejected', '会員の画面からは、解除できない'
);
select is(
  (public.product_admin_unhide('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.pid('apple'), pg_temp.hid('apple'), '理由')).status,
  'rejected', 'ログインの途中のオーナーの画面からは、解除できない'
);
select is(
  (public.product_admin_unhide('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1',
    pg_temp.pid('apple'), pg_temp.hid('apple'), '理由')).status,
  'rejected', '外したスタッフは、解除できない'
);
select is(
  (public.product_admin_unhide('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    pg_temp.pid('apple'), pg_temp.hid('apple'), '理由')).status,
  'rejected', '2段階目を終えた生産者は、管理用の鍵で呼ばれても、自分の商品の公開停止を解除できない(FR-203)'
);
select is((pg_temp.unhide('o', 'apple', null)).status, 'invalid_reason', '理由がないと、解除できない(FR-221)');
select is((pg_temp.unhide('o', 'apple', '')).status, 'invalid_reason', '理由が空だと、解除できない');
select is((pg_temp.unhide('o', 'apple', repeat('あ', 501))).status, 'invalid_reason', '501文字の理由では、解除できない');
select is((pg_temp.unhide('o', 'nothing', '理由')).status, 'not_found', '記録にない商品は、解除できない');
select is((pg_temp.unhide('o', 'banana', '理由')).status, 'not_hidden', '公開停止でない商品は、解除しない');
select is(
  (select count(*)::integer from public.product_hide_records) + (select count(*)::integer from public.sent_notifications),
  2, '解除できなかったときは、記録も通知も増えない'
);
select ok(
  (select hidden_at is not null from public.products where name = 'apple'), '解除できなかったときは、公開停止のままである'
);

create temp table unhide1 as select * from pg_temp.unhide('o', 'apple', E'直したことを確認しました。\n2行目');
select is((select status from unhide1), 'unhidden', 'オーナーが、理由を入れて、公開停止を解除できる');
select is((select cardinality(notification_ids) from unhide1), 1, '解除すると、通知の id を1つ返す');
select row_eq(
  $$select hidden_at, status, description, price, stock, sales_stopped from public.products where name = 'apple'$$,
  row(null::timestamptz, 'published'::text, '直した説明'::text, 1200, 3, true),
  '解除すると、公開停止の日時が消え、公開停止の間に生産者が変えた内容、販売を止めたか、在庫は、変えたあとのままである(FR-183)'
);
select row_eq(
  $$select action, reason, product_name, changed_by_admin_id, restored_status, restored_sales_stopped,
      notification_id = (select notification_ids[1] from unhide1)
    from public.product_hide_records where action = 'unhidden'$$,
  row('unhidden'::text, E'直したことを確認しました。\n2行目'::text, 'apple'::text,
    '00000000-0000-0000-0000-0000000000a2'::uuid, 'published'::text, true, true),
  '解除したことを、操作した管理者、理由、解除したときの状態(公開、販売を止めている)とともに記録する(FR-184)'
);
select row_eq(
  $$select kind, recipient_producer_id from public.sent_notifications where id = (select notification_ids[1] from unhide1)$$,
  row('product_unhidden'::text, '30000000-0000-0000-0000-000000000001'::uuid),
  '解除すると、その生産者への通知を1件記録する(FR-224)'
);
select is((pg_temp.unhide('o', 'apple', '理由')).status, 'not_hidden', '続けて解除しても、2回目は何もしない');
select is(
  (select count(*)::integer from public.product_hide_records) + (select count(*)::integer from public.sent_notifications),
  4, '続けて解除しても、記録と通知は増えない'
);
set local role anon;
select is(pg_temp.readable(), 'apple,banana,fig,grape,honey', '解除したあとは、ログインしていない人が、商品を読める(FR-183)');
select is(pg_temp.listed(1), 'apple,banana,fig', '解除したあとは、商品の一覧に戻る');
reset role;
-- 同じ書き込みの中では now() が進まないため、解除した記録の日時を、少しあとにする。
update public.product_hide_records set changed_at = now() + interval '1 second' where action = 'unhidden';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.found(true), '', '解除した商品は、公開停止にしている商品の一覧から消える');
select row_eq(
  $$select hidden_at, edited_at from public.product_admin_list(false, null, 'apple', 100, 0)$$,
  row(null::timestamptz, null::timestamptz),
  '解除した商品は、前の記録が残っていても、公開停止にした日時と、編集した日時を返さない'
);
select is(
  (select count(*)::integer from public.product_admin_list_open_hides(array[pg_temp.pid('apple')])), 0,
  '解除した商品は、前の記録が残っていても、解除されていない公開停止を返さない'
);
select results_eq(
  $$select action from public.product_admin_list_hide_records(pg_temp.pid('apple'))$$,
  $$values ('unhidden'::text), ('hidden'::text)$$,
  '記録は、解除したあとも残り、新しい順に返す'
);
reset role;

-- 公開停止の間に、生産者が非公開にした商品(fig)。解除しても、非公開のままで、購入者には出ない(FR-183)。
select is((pg_temp.hide('o', 'fig', '理由')).status, 'hidden', '解除した商品のほかの商品も、公開停止にできる');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.product_archive(pg_temp.pid('fig')), 'archived', '公開停止の間も、生産者は、商品を非公開にできる');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.found(true), 'fig', '公開停止のまま非公開にした商品も、公開停止にしている商品の一覧に出る(管理者が解除できるように)');
select is(pg_temp.found(false, 1), 'apple,banana,fig', '公開停止の商品は、非公開でも、さがした結果に出る');
reset role;
select is(
  (pg_temp.hide('o', 'fig', '別の理由')).status, 'hide_added',
  '公開停止のまま、生産者が非公開にした商品にも、公開停止を追加できる(解除したあとに、生産者が公開に戻せるため)'
);
select is(
  (pg_temp.unhide_shown('o', 'fig', (select id from public.product_hide_records
    where product_id = pg_temp.pid('fig') and reason = '別の理由'), '理由')).status,
  'unhidden_one', '非公開の商品に追加した公開停止も、1件だけを解除できる'
);
select is(
  (select hidden_at is not null from public.products where name = 'fig'), true, '非公開にしても、公開停止のままである'
);
select is((pg_temp.unhide('s', 'fig', '理由')).status, 'unhidden', 'スタッフが、非公開の商品の公開停止を解除できる');
select row_eq(
  $$select restored_status, restored_sales_stopped from public.product_hide_records
    where product_id = pg_temp.pid('fig') and action = 'unhidden' and open_hides_after = 0$$,
  row('archived'::text, false),
  '解除したときに、生産者が商品を非公開にしていること(状態は archived)と、販売を止めていないことを記録する(通知に、戻し方を書くため)'
);
set local role anon;
select is(pg_temp.readable(), 'apple,banana,grape,honey', '非公開の商品は、解除しても、購入者には出ない(FR-183)');
reset role;
select is((pg_temp.hide('o', 'fig', '理由')).status, 'not_published', '解除したあとの非公開の商品は、公開停止にしない');

-- 解除した商品を、もう一度公開停止にする。理由は、解除されていない公開停止のものだけを返す。
select is((pg_temp.hide('o', 'apple', '2回目の理由')).status, 'hidden', '解除した商品を、もう一度公開停止にできる');
update public.product_hide_records set changed_at = now() + interval '1 second'
where product_id = pg_temp.pid('apple') and reason = '2回目の理由';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(
  (select string_agg(reason, ',') from public.product_admin_list_open_hides(array[pg_temp.pid('apple')])), '2回目の理由',
  '公開停止と解除を繰り返した商品の理由は、解除されていない公開停止の理由だけである(解除された1回目の理由は返さない)'
);
select is(
  (select edited_at from public.product_admin_list(true, null, null, 100, 0)), null::timestamptz,
  '公開停止にしたあとに、生産者が変えていない商品は、編集した日時を返さない'
);
reset role;
select is((pg_temp.unhide('o', 'apple', '理由')).status, 'unhidden', 'もう一度解除できる');

-- 公開停止にしたあとで、役割が外れた生産者(P3)の商品。
select is((pg_temp.hide('o', 'honey', '理由')).status, 'hidden', 'P3 の商品を公開停止にできる');
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.found(true), 'honey', '役割が外れた生産者の、公開停止のまま残った商品も、一覧に出る(管理者が解除できるように)');
reset role;
create temp table unhide3 as select * from pg_temp.unhide('o', 'honey', '退会のため');
select is((select status from unhide3), 'unhidden', '役割が外れた生産者の商品の公開停止も、解除できる');
select is((select notification_ids from unhide3), '{}'::uuid[], '役割が外れた生産者には、通知しない(FR-224)');
select row_eq(
  $$select reason, notification_id, restored_status from public.product_hide_records
    where product_id = pg_temp.pid('honey') and action = 'unhidden'$$,
  row('退会のため'::text, null::uuid, 'published'::text),
  '役割が外れた生産者でも、解除したことは記録する(FR-184)'
);
select is(
  (select count(*)::integer from public.sent_notifications where recipient_producer_id = '30000000-0000-0000-0000-000000000003'),
  1, '役割が外れた生産者への通知は、公開停止にしたときの1件だけである'
);
set local role anon;
select is(pg_temp.readable(), 'apple,banana,grape', '役割が外れた生産者の商品は、解除しても出ない(FR-183)');
reset role;

-- 表の決まり。
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      open_hides_after)
    values (pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'hidden', '理由', 'apple',
      '00000000-0000-0000-0000-0000000000a2', 1)$$,
  '23514', null, '公開停止にした記録は、通知がないと作れない'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      hidden_record_id, open_hides_after)
    select pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'unhidden', '理由', 'apple',
      '00000000-0000-0000-0000-0000000000a2', (select id from public.product_hide_records where action = 'hidden' limit 1), 0$$,
  '23514', null, '解除した記録は、解除したときの状態がないと作れない'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      restored_status, restored_sales_stopped, hidden_record_id, open_hides_after)
    select pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'unhidden', '理由', 'apple',
      '00000000-0000-0000-0000-0000000000a2', 'published', null::boolean,
      (select id from public.product_hide_records where action = 'hidden' limit 1), 0$$,
  '23514', null, '解除した記録は、販売を止めていたかがないと作れない'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      restored_status, restored_sales_stopped, notification_id, open_hides_after)
    values (pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'hidden', '理由', 'apple',
      '00000000-0000-0000-0000-0000000000a2', 'published', false, (select notification_ids[1] from hide1), 1)$$,
  '23514', null, '公開停止にした記録に、解除したときの状態は入れられない'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      restored_status, restored_sales_stopped, hidden_record_id, open_hides_after)
    select pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'unhidden', '理由', 'apple',
      '00000000-0000-0000-0000-0000000000a2', 'draft', false, (select id from public.product_hide_records where action = 'hidden' limit 1), 0$$,
  '23514', null, '解除したときの状態に、下書きは入れられない'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id, open_hides_after)
    values (pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'removed', '理由', 'apple', '00000000-0000-0000-0000-0000000000a2', 1)$$,
  '23514', null, '決めた2つのほかの操作は、記録できない'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      restored_status, restored_sales_stopped, hidden_record_id, open_hides_after)
    select pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'unhidden', '', 'apple',
      '00000000-0000-0000-0000-0000000000a2', 'published', false,
      (select id from public.product_hide_records where action = 'hidden' limit 1), 0$$,
  '23514', null, '理由が空の記録は、作れない'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      notification_id, open_hides_after)
    values (pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'hidden', '理由', 'apple',
      '00000000-0000-0000-0000-0000000000a2', (select notification_ids[1] from hide1), 1)$$,
  '23505', null, '1つの通知を、2つの記録から指せない'
);
select throws_ok(
  $$insert into public.sent_notifications (id, kind, recipient_member_id)
    values (gen_random_uuid(), 'product_hidden', '00000000-0000-0000-0000-000000000012')$$,
  '23514', null, '公開停止の通知の宛先は、生産者だけである'
);
select throws_ok(
  $$insert into public.sent_notifications (id, kind, recipient_member_id)
    values (gen_random_uuid(), 'product_unhidden', '00000000-0000-0000-0000-000000000012')$$,
  '23514', null, '解除した通知の宛先は、生産者だけである'
);

-- 公開停止にした商品の写真の置き換え(FR-178、TRN-048)。
-- 用意: P1 の apple は写真 1、2。banana は写真 2、3(写真 2 は、apple をコピーした商品が同じファイルを使う形)。
-- P2 の grape は写真 1(公開停止にしない)。写真 1〜3 は、公開停止にする前に置いたもの。
-- 写真 4、6、8 は、公開停止にしたあとに置いたもの。写真 5 は、ファイルがない場所。写真 7 は、置いてから25時間たったもの。
delete from public.product_hide_records;
delete from public.sent_notifications;
update public.products set hidden_at = null where true;
update public.products
set photo_paths = array[pg_temp.photo(1, 1), pg_temp.photo(1, 2)], status = 'published', sales_stopped = false,
  updated_at = '2026-01-01T00:00:00Z', version = 5
where name = 'apple';
update public.products
set photo_paths = array[pg_temp.photo(1, 2), pg_temp.photo(1, 3)], updated_at = '2026-01-01T00:00:00Z', version = 1
where name = 'banana';
-- P1 のほかの商品は、写真 9 を指す形にする(写真 1 を、apple だけが使う形にするため)。
update public.products set photo_paths = array[pg_temp.photo(1, 9)] where name in ('draft1', 'stored', 'fig');
insert into storage.objects (bucket_id, name, created_at) values
  ('product-photos', pg_temp.photo(1, 1), now() - interval '2 days'),
  ('product-photos', pg_temp.photo(1, 2), now() - interval '1 hour'),
  ('product-photos', pg_temp.photo(1, 3), now() - interval '1 minute'),
  ('product-photos', pg_temp.photo(2, 1), now() - interval '1 hour');

select is(
  (select count(*)::integer from public.product_list_hidden_photos(100)), 0, '公開停止の商品がないときは、置き換える写真はない'
);
select is((pg_temp.hide('o', 'apple', '理由')).status, 'hidden', 'apple を公開停止にする');
-- 同じ書き込みの中では now() が進まないため、公開停止にした日時を、少しあとの決まった時刻にする。
update public.products set hidden_at = now() + interval '1 second' where hidden_at is not null;
insert into storage.objects (bucket_id, name, created_at) values
  ('product-photos', pg_temp.photo(1, 4), now() + interval '2 seconds'),
  ('product-photos', pg_temp.photo(1, 6), now() + interval '2 seconds'),
  ('product-photos', pg_temp.photo(1, 8), now() + interval '2 seconds'),
  ('product-photos', pg_temp.photo(2, 4), now() + interval '2 seconds'),
  ('product-photos', pg_temp.photo(1, 7), now() - interval '25 hours'),
  -- 生産者のページの画像の置き場所にある、同じ名前の古いファイル。置き換える写真を調べるときに、数えない。
  ('producer-photos', pg_temp.photo(1, 4), now() - interval '1 hour');

select results_eq(
  $$select product_id = pg_temp.pid('apple'), producer_id, path from public.product_list_hidden_photos(100)$$,
  $$values (true, '30000000-0000-0000-0000-000000000001'::uuid, pg_temp.photo(1, 1)),
           (true, '30000000-0000-0000-0000-000000000001'::uuid, pg_temp.photo(1, 2))$$,
  '公開停止の商品の写真を返す。公開停止でない商品の写真は返さない'
);
select is(
  (select count(*)::integer from public.product_list_hidden_photos(100, pg_temp.pid('banana'))), 0,
  '商品を渡すと、その商品の写真だけを返す(公開停止でない商品では、何も返さない)'
);
select is(
  (select count(*)::integer from public.product_list_hidden_photos(100, pg_temp.pid('apple'))), 2,
  '公開停止の商品を渡すと、その商品の写真を返す'
);
select is((select count(*)::integer from public.product_list_hidden_photos(1)), 1, '上限の数までを返す');
select is((select count(*)::integer from public.product_list_hidden_photos(-1)), 0, '上限が負の数でも、誤りにしない');

-- 場所を書き換える。
select is(
  public.product_replace_hidden_photo('99999999-0000-0000-0000-000000000000', pg_temp.photo(1, 1), pg_temp.photo(1, 4)),
  'not_found', '記録にない商品の写真は、書き換えない'
);
select is(
  public.product_replace_hidden_photo(pg_temp.pid('grape'), pg_temp.photo(2, 1), pg_temp.photo(2, 4)),
  'not_hidden', '公開停止でない商品の写真は、書き換えない'
);
select is(
  public.product_replace_hidden_photo(pg_temp.pid('apple'), pg_temp.photo(1, 1), pg_temp.photo(1, 5)),
  'new_photo_missing', '新しい場所にファイルがないときは、書き換えない'
);
select is(
  public.product_replace_hidden_photo(pg_temp.pid('apple'), pg_temp.photo(1, 1), pg_temp.photo(1, 7)),
  'new_photo_missing', '新しい場所のファイルが、置いてから23時間を過ぎているときは、書き換えない(消される直前のファイルを指させない)'
);
select is(
  public.product_replace_hidden_photo(pg_temp.pid('apple'), pg_temp.photo(1, 1), null),
  'new_photo_missing', '新しい場所がないときは、書き換えない'
);
select is(
  public.product_replace_hidden_photo(pg_temp.pid('apple'), null, pg_temp.photo(1, 4)),
  'new_photo_missing', '前の場所がないときは、書き換えない'
);
select is(
  public.product_replace_hidden_photo(pg_temp.pid('apple'), pg_temp.photo(1, 2), pg_temp.photo(1, 2)),
  'new_photo_missing', '前の場所と同じ場所には、書き換えない(置いたばかりのファイルでも)'
);
select is(
  public.product_replace_hidden_photo(pg_temp.pid('apple'), pg_temp.photo(1, 1), pg_temp.photo(2, 4)),
  'invalid', 'ほかの生産者の id の下の場所には、書き換えない'
);
select is(
  public.product_replace_hidden_photo(pg_temp.pid('apple'), pg_temp.photo(1, 5), pg_temp.photo(1, 4)),
  'not_used', '前の場所を指す写真がないときは、何も書き換えない'
);
select row_eq(
  $$select photo_paths, version from public.products where name = 'apple'$$,
  row(array[pg_temp.photo(1, 1), pg_temp.photo(1, 2)], 5),
  '書き換えなかったときは、写真の場所も、版の番号も変わらない'
);

select is(
  public.product_replace_hidden_photo(pg_temp.pid('apple'), pg_temp.photo(1, 1), pg_temp.photo(1, 4)),
  'replaced', 'どの商品にも使われていない写真は、新しい場所に書き換え、replaced を返す(呼んだ側が、前のファイルを消す)'
);
select row_eq(
  $$select photo_paths, version, hidden_at is not null, updated_at from public.products where name = 'apple'$$,
  row(array[pg_temp.photo(1, 4), pg_temp.photo(1, 2)], 6, true, '2026-01-01T00:00:00Z'::timestamptz),
  '前の場所を指す写真だけを、順を変えずに書き換え、版の番号を上げる。公開停止の状態と、更新した日時は変えない'
);
select is(
  public.product_replace_hidden_photo(pg_temp.pid('apple'), pg_temp.photo(1, 2), pg_temp.photo(1, 6)),
  'replaced_in_use', 'ほかの商品が使っている写真は、書き換えて、replaced_in_use を返す(呼んだ側は、前のファイルを消さない)'
);
select row_eq(
  $$select photo_paths, version from public.products where name = 'apple'$$,
  row(array[pg_temp.photo(1, 4), pg_temp.photo(1, 6)], 7),
  '2枚目の写真だけが書き換わる'
);
select row_eq(
  $$select photo_paths, version, updated_at from public.products where name = 'banana'$$,
  row(array[pg_temp.photo(1, 2), pg_temp.photo(1, 3)], 1, '2026-01-01T00:00:00Z'::timestamptz),
  '同じ写真を使うほかの商品は、何も変えない'
);
select is(
  (select count(*)::integer from public.product_list_hidden_photos(100)), 0,
  '書き換えたあとの写真(公開停止にしたあとに置いたファイル)は、置き換える写真に入らない'
);
-- 置き換えの途中で、管理者が公開停止を解除したとき。
select is((pg_temp.unhide('o', 'apple', '理由')).status, 'unhidden', '公開停止を解除する');
select is(
  public.product_replace_hidden_photo(pg_temp.pid('apple'), pg_temp.photo(1, 4), pg_temp.photo(1, 8)),
  'not_hidden', '公開停止を解除したあとは、写真を書き換えない'
);
-- 解除した商品を、もう一度公開停止にすると、前に置き換えた写真も、置き換える写真に入る(解除している間に、公開されていたため)。
select is((pg_temp.hide('o', 'apple', '理由')).status, 'hidden', 'もう一度公開停止にする');
update public.products set hidden_at = now() + interval '3 seconds' where name = 'apple';
select results_eq(
  $$select path from public.product_list_hidden_photos(100)$$,
  $$values (pg_temp.photo(1, 4)), (pg_temp.photo(1, 6))$$,
  'もう一度公開停止にすると、解除している間に公開されていた写真を、置き換える写真として返す'
);

-- 解除するのは、解除のページが示していた公開停止の1件だけである(Issue #490、Issue #492。FR-203)。ここでは、apple は公開停止である。
create temp table shown as
select
  pg_temp.hid('apple') as now_id,
  (select hidden_record_id from public.product_hide_records
   where product_id = pg_temp.pid('apple') and action = 'unhidden' limit 1) as lifted_id,
  (select id from public.product_hide_records
   where product_id = pg_temp.pid('apple') and action = 'unhidden' limit 1) as unhidden_id;
select is((pg_temp.hide('o', 'grape', 'ほかの商品の理由')).status, 'hidden', 'ほかの商品(grape)を公開停止にする');
create temp table counts_before as
select (select count(*) from public.product_hide_records) as records, (select count(*) from public.sent_notifications) as notifications;
select is(
  (pg_temp.unhide_shown('o', 'apple', (select lifted_id from shown), '理由')).status, 'already_unhidden',
  'すでに解除された、前の公開停止の記録では、解除できない(1つの公開停止を、2回は解除しない)'
);
select is(
  (pg_temp.unhide_shown('o', 'apple', (select unhidden_id from shown), '理由')).status, 'already_unhidden',
  '解除の記録の id では、解除できない'
);
select is(
  (pg_temp.unhide_shown('o', 'apple', pg_temp.hid('grape'), '理由')).status, 'already_unhidden',
  'ほかの商品の公開停止の記録では、解除できない'
);
select is(
  (pg_temp.unhide_shown('o', 'grape', (select now_id from shown), '理由')).status, 'already_unhidden',
  'ほかの商品(grape)も、apple の公開停止の記録では、解除できない'
);
select is(
  (pg_temp.unhide_shown('o', 'apple', null, '理由')).status, 'already_unhidden', '記録の id がないと、解除できない'
);
select is(
  (pg_temp.unhide_shown('o', 'apple', '99999999-0000-0000-0000-000000000000', '理由')).status, 'already_unhidden',
  'ない記録の id では、解除できない'
);
select is(
  (pg_temp.unhide_shown('o', 'banana', (select now_id from shown), '理由')).status, 'not_hidden',
  '公開停止でない商品は、記録の id を渡しても、解除しない'
);
select ok(
  (select count(*) from public.product_hide_records) = (select records from counts_before)
  and (select count(*) from public.sent_notifications) = (select notifications from counts_before),
  '解除されていない公開停止の記録でないときは、記録も通知も作らない'
);
select is(
  (select count(*)::integer from public.products where name in ('apple', 'grape') and hidden_at is not null), 2,
  '解除されていない公開停止の記録でないときは、公開停止のままである'
);

-- 解除されていない公開停止を読む関数(商品の詳細と、解除のページが示す)。比べる値は、ロールを変える前に読んでおく。
select set_config('test.apple_hide', (select now_id::text from shown), true),
  set_config('test.grape_hide', pg_temp.hid('grape')::text, true);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select product_id = pg_temp.pid('grape'), id, reason
    from public.product_admin_list_open_hides(array[pg_temp.pid('grape')])$$,
  $$select true, current_setting('test.grape_hide')::uuid, 'ほかの商品の理由'::text$$,
  '管理者は、商品の、解除されていない公開停止の記録の id と理由を読める'
);
select is(
  (select id from public.product_admin_list_open_hides(array[pg_temp.pid('apple')])), current_setting('test.apple_hide')::uuid,
  '公開停止と解除を繰り返した商品では、まだ解除されていない記録だけを返す'
);
select is(
  (select count(*)::integer from public.product_admin_list_open_hides(array[pg_temp.pid('banana')])), 0,
  '公開停止でない商品では、行を返さない'
);
select is(
  (select count(*)::integer from public.product_admin_list_open_hides(array[pg_temp.pid('apple'), pg_temp.pid('grape')])), 2,
  '商品の id をまとめて渡すと、それぞれの商品の、解除されていない公開停止を返す'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal1"}';
select is(
  (select count(*)::integer from public.product_admin_list_open_hides(array[pg_temp.pid('apple')])), 0,
  'ログインの途中のオーナーは、解除されていない公開停止を読めない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.product_admin_list_open_hides(array[pg_temp.pid('apple')])), 0,
  '生産者は、解除されていない公開停止を読む関数から、何も読めない'
);
reset role;

-- 解除されていない公開停止の記録を渡すと、解除でき、解除の記録に、解除した公開停止の記録が残る。
select is(
  (pg_temp.unhide_shown('s', 'apple', (select now_id from shown), '確認しました')).status, 'unhidden',
  '解除のページが示していた公開停止が、解除されていないときは、解除できる'
);
select is(
  (select hidden_record_id from public.product_hide_records
   where product_id = pg_temp.pid('apple') and reason = '確認しました'),
  (select now_id from shown), '解除の記録に、解除した「公開停止にした」記録を残す'
);
select is(
  (pg_temp.unhide_shown('o', 'apple', (select now_id from shown), '理由')).status, 'not_hidden',
  '同じ記録で続けて解除しても、2回目は何もしない'
);
-- 管理者 A が解除のページを開いている間に、管理者 B が解除して、別の理由でもう一度公開停止にしたとき。
select is((pg_temp.hide('s', 'apple', '別の理由')).status, 'hidden', 'ほかの管理者が、別の理由で、もう一度公開停止にする');
select is(
  (pg_temp.unhide_shown('o', 'apple', (select now_id from shown), '理由')).status, 'already_unhidden',
  '管理者が見ていた公開停止が解除され、別の理由でもう一度公開停止になったときは、見ていない公開停止を解除しない'
);
select is(
  (select reason from public.product_hide_records where id = pg_temp.hid('apple')), '別の理由',
  '解除されていない公開停止の記録は、もう一度公開停止にした記録である'
);
select is((pg_temp.unhide('o', 'apple', '理由')).status, 'unhidden', '解除されていない公開停止の記録を渡すと、解除できる');
select is(
  (select count(*)::integer from public.product_hide_records h
   where h.action = 'hidden'
     and (select count(*) from public.product_hide_records u where u.hidden_record_id = h.id) > 1),
  0, '1つの「公開停止にした」記録を、2回は解除していない'
);

-- 表の決まり。
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      restored_status, restored_sales_stopped, open_hides_after)
    values (pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'unhidden', '理由', 'apple',
      '00000000-0000-0000-0000-0000000000a2', 'published', false, 0)$$,
  '23514', null, '解除の記録は、解除した「公開停止にした」記録を持たなければならない'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      notification_id, hidden_record_id, open_hides_after)
    select pg_temp.pid('grape'), '30000000-0000-0000-0000-000000000002', 'hidden', '理由', 'grape',
      '00000000-0000-0000-0000-0000000000a2', null, pg_temp.hid('grape'), 2$$,
  '23514', null, '「公開停止にした」記録は、解除した記録を持てない'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      restored_status, restored_sales_stopped, hidden_record_id, open_hides_after)
    select pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'unhidden', '理由', 'apple',
      '00000000-0000-0000-0000-0000000000a2', 'published', false, (select now_id from shown), 0$$,
  '23505', null, '1つの「公開停止にした」記録を指す解除の記録は、1件だけである'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      restored_status, restored_sales_stopped, hidden_record_id, open_hides_after)
    values (pg_temp.pid('apple'), '30000000-0000-0000-0000-000000000001', 'unhidden', '理由', 'apple',
      '00000000-0000-0000-0000-0000000000a2', 'published', false, '99999999-0000-0000-0000-000000000000', 0)$$,
  '23503', null, '解除の記録は、ない記録を指せない'
);

-- 公開停止を、同時に複数持つ(Issue #492)。ここでは、grape は、理由「ほかの商品の理由」の公開停止を1件持ち、apple は公開停止でない。
-- 理由で、解除されていない公開停止の記録の id を選ぶ道具。
create function pg_temp.hid_of(p_name text, p_reason text) returns uuid language sql stable as $$
  select r.id from public.product_hide_records r
  where r.product_id = pg_temp.pid(p_name) and r.action = 'hidden' and r.reason = p_reason
    and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
$$;
-- 同じ書き込みの中では now() が進まないため、最初の公開停止の日時を、前にずらしておく(追加で、日時が変わらないことを確かめるため)。
update public.products set hidden_at = now() - interval '1 hour' where name = 'grape';
create temp table grape_before as
select hidden_at, version, updated_at, (select count(*) from public.product_hide_records) as records,
  (select count(*) from public.sent_notifications) as notifications
from public.products where name = 'grape';
create temp table added_hide as select * from pg_temp.hide('s', 'grape', '2件目の理由');
select is((select status from added_hide), 'hide_added', '公開停止の商品に、別の理由の公開停止を追加できる(FR-177)');
select is((select cardinality(notification_ids) from added_hide), 1, '公開停止を追加すると、通知の id を1つ返す');
select ok(
  (select p.hidden_at = b.hidden_at and p.version = b.version and p.updated_at = b.updated_at
   from public.products p, grape_before b where p.name = 'grape'),
  '公開停止を追加しても、公開停止にした日時(最初の公開停止の日時)と、商品のほかの値は変えない'
);
select row_eq(
  $$select action, changed_by_admin_id, open_hides_after, notification_id = (select notification_ids[1] from added_hide)
    from public.product_hide_records where product_id = pg_temp.pid('grape') and reason = '2件目の理由'$$,
  row('hidden'::text, '00000000-0000-0000-0000-0000000000b2'::uuid, 2, true),
  '追加した公開停止を、操作した管理者と、追加したあとの、解除されていない公開停止の件数(2)とともに記録する'
);
select is(
  (select kind from public.sent_notifications where id = (select notification_ids[1] from added_hide)), 'product_hidden',
  '公開停止を追加すると、その生産者への通知を記録する(FR-180)'
);
select is(
  (select open_hides_after from public.product_hide_records
   where product_id = pg_temp.pid('grape') and reason = 'ほかの商品の理由'), 1,
  '最初の公開停止の記録の、操作のあとの件数は、1である'
);
select is(
  (pg_temp.hide('o', 'grape', '2件目の理由')).status, 'duplicate_reason', '追加した公開停止と同じ理由では、もう一度は追加しない'
);
select is(
  (pg_temp.hide('o', 'grape', 'ほかの商品の理由')).status, 'duplicate_reason', '最初の公開停止と同じ理由でも、追加しない'
);
select ok(
  (select count(*) from public.product_hide_records) = (select records + 1 from grape_before)
  and (select count(*) from public.sent_notifications) = (select notifications + 1 from grape_before),
  '同じ理由で断ったときは、記録も通知も増えない(増えたのは、追加した1件だけである)'
);
-- 同じ理由かどうかは、その商品の公開停止とだけ比べる。
select is(
  (pg_temp.hide('o', 'banana', '2件目の理由')).status, 'hidden',
  'ほかの商品に、同じ理由の公開停止があっても、公開停止にできる'
);
select is((pg_temp.unhide('o', 'banana', '理由')).status, 'unhidden', 'ほかの商品(banana)の公開停止を解除して、もとに戻す');
-- 同じ書き込みの中では now() が進まないため、追加した記録の日時を、少しあとにする。
update public.product_hide_records set changed_at = now() + interval '2 seconds'
where product_id = pg_temp.pid('grape') and reason = '2件目の理由';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select reason from public.product_admin_list_open_hides(array[pg_temp.pid('grape')])$$,
  $$values ('ほかの商品の理由'::text), ('2件目の理由'::text)$$,
  '管理者は、解除されていない公開停止を、すべて、公開停止にした順に読める(FR-348)'
);
select is(pg_temp.found(true), 'grape', '公開停止を2件持つ商品は、公開停止にしている商品の一覧に、1行で出る');
-- 生産者は、自分の商品の記録から、解除されていない公開停止の理由を、すべて読める(FR-180)。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select r.reason from public.product_hide_records r
    where r.product_id = pg_temp.pid('grape') and r.action = 'hidden'
      and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
    order by r.changed_at$$,
  $$values ('ほかの商品の理由'::text), ('2件目の理由'::text)$$,
  '生産者は、自分の商品の、解除されていない公開停止の理由を、すべて読める'
);
select throws_ok(
  $$select open_hides_after from public.product_hide_records$$, '42501', null,
  '生産者は、操作のあとの件数の列を読めない'
);
reset role;

-- 1件ずつ解除する。ほかの公開停止が残っている間は、表示に戻らない(FR-183)。
select set_config('test.grape_first', pg_temp.hid_of('grape', 'ほかの商品の理由')::text, true),
  set_config('test.grape_second', pg_temp.hid_of('grape', '2件目の理由')::text, true);
create temp table first_unhide as
select * from pg_temp.unhide_shown('o', 'grape', current_setting('test.grape_first')::uuid, '1件目を確認しました');
select is((select status from first_unhide), 'unhidden_one', '公開停止を2件持つ商品の1件を解除すると、ほかの公開停止が残っていることを返す');
select is((select cardinality(notification_ids) from first_unhide), 1, '1件を解除すると、通知の id を1つ返す(FR-224)');
select ok(
  (select p.hidden_at = b.hidden_at from public.products p, grape_before b where p.name = 'grape'),
  '1件を解除しても、ほかの公開停止が残っている間は、公開停止にした日時を消さない'
);
select row_eq(
  $$select hidden_record_id = current_setting('test.grape_first')::uuid, open_hides_after, restored_status,
      notification_id = (select notification_ids[1] from first_unhide)
    from public.product_hide_records where product_id = pg_temp.pid('grape') and reason = '1件目を確認しました'$$,
  row(true, 1, 'published'::text, true),
  '解除の記録に、解除した公開停止の記録と、解除したあとに残っている件数(1)を残す'
);
set local role anon;
select is(pg_temp.listed(2), '', '1件を解除しても、ほかの公開停止が残っている商品は、購入者に出ない(FR-178)');
reset role;
select is(
  (pg_temp.unhide_shown('s', 'grape', current_setting('test.grape_first')::uuid, '理由')).status, 'already_unhidden',
  '解除した公開停止は、ほかの公開停止が残っていても、もう一度は解除しない'
);
select is(
  (select count(*)::integer from public.product_hide_records where hidden_record_id = current_setting('test.grape_first')::uuid), 1,
  '同じ1件を続けて解除しても、解除の記録は1件だけである'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select id, reason from public.product_admin_list_open_hides(array[pg_temp.pid('grape')])$$,
  $$select current_setting('test.grape_second')::uuid, '2件目の理由'::text$$,
  '1件を解除したあとは、残っている公開停止だけを返す'
);
select results_eq(
  $$select action, hidden_record_id is not null from public.product_admin_list_hide_records(pg_temp.pid('grape'))
    where id = (select id from public.product_admin_list_hide_records(pg_temp.pid('grape')) where reason = '1件目を確認しました')$$,
  $$values ('unhidden'::text, true)$$,
  '管理者が読む記録は、記録の id と、解除の記録が指す公開停止の記録を返す(画面で、公開停止ごとにまとめるため)'
);
reset role;
-- 解除した公開停止と同じ理由は、解除されていない公開停止にないため、追加できる。
select is(
  (pg_temp.hide('o', 'grape', 'ほかの商品の理由')).status, 'hide_added', '解除した公開停止と同じ理由の公開停止は、追加できる'
);
select is(
  (pg_temp.unhide_shown('o', 'grape', pg_temp.hid_of('grape', 'ほかの商品の理由'), '理由')).status, 'unhidden_one',
  '追加した公開停止も、1件だけを解除できる'
);
-- 最後の1件を解除すると、表示に戻る。
create temp table last_unhide as
select * from pg_temp.unhide_shown('s', 'grape', current_setting('test.grape_second')::uuid, '2件目を確認しました');
select is((select status from last_unhide), 'unhidden', '最後の1件を解除すると、解除されていない公開停止がなくなったことを返す');
select row_eq(
  $$select p.hidden_at, r.open_hides_after
    from public.products p
    join public.product_hide_records r on r.product_id = p.id and r.reason = '2件目を確認しました'
    where p.name = 'grape'$$,
  row(null::timestamptz, 0),
  '最後の1件を解除すると、公開停止にした日時を消し、解除の記録に、残っている件数(0)を残す'
);
set local role anon;
select is(pg_temp.listed(2), 'grape', '最後の1件を解除すると、商品は、購入者に出る(FR-183)');
reset role;
select is(
  (pg_temp.unhide_shown('o', 'grape', current_setting('test.grape_second')::uuid, '理由')).status, 'not_hidden',
  '解除されていない公開停止がなくなった商品は、もう一度は解除しない'
);
select is(
  (select count(*)::integer
   from public.products p
   where (p.hidden_at is not null) <> exists (
     select 1 from public.product_hide_records r
     where r.product_id = p.id and r.action = 'hidden'
       and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
   )),
  0, 'どの商品でも、公開停止にした日時があることと、解除されていない公開停止があることは、同じである'
);

-- 操作のあとの件数の、表の決まり。
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      notification_id, open_hides_after)
    select pg_temp.pid('grape'), '30000000-0000-0000-0000-000000000002', 'hidden', '理由', 'grape',
      '00000000-0000-0000-0000-0000000000a2', (select notification_ids[1] from added_hide), 0$$,
  '23514', null, '「公開停止にした」記録の、操作のあとの件数は、1以上でなければならない'
);
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      restored_status, restored_sales_stopped, hidden_record_id, open_hides_after)
    select pg_temp.pid('grape'), '30000000-0000-0000-0000-000000000002', 'unhidden', '理由', 'grape',
      '00000000-0000-0000-0000-0000000000a2', 'published', false, current_setting('test.grape_second')::uuid, -1$$,
  '23514', null, '解除の記録の、操作のあとの件数は、0以上でなければならない'
);
insert into public.sent_notifications (id, kind, recipient_producer_id)
values ('6f000000-0000-0000-0000-000000000001', 'product_hidden', '30000000-0000-0000-0000-000000000002');
select throws_ok(
  $$insert into public.product_hide_records (product_id, producer_id, action, reason, product_name, changed_by_admin_id,
      notification_id)
    values (pg_temp.pid('grape'), '30000000-0000-0000-0000-000000000002', 'hidden', '理由', 'grape',
      '00000000-0000-0000-0000-0000000000a2', '6f000000-0000-0000-0000-000000000001')$$,
  '23502', null, '操作のあとの件数は、空にできない'
);

select * from finish();
rollback;
