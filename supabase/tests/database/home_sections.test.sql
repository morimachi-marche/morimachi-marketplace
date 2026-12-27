-- トップページのセクション(Issue #436)を確かめる。
-- 表と関数の権限、管理者だけが書けて読めること(AUTH-039)、見出しと一言の形、10個と24件の上限、並べ替え、
-- 足せるのが一覧に出ているものだけであること、だれでも呼べる読み取りが、一覧に出ているもの(SCR-008、FR-294)だけを、
-- 管理者が決めた順に返すこと、出すものがないセクションを返さないこと、表の決まり(種類と合うものだけ、同じものは1回だけ)を確かめる。
-- ログインしている人の求めは、立場を authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(148);

select ok(
  not has_table_privilege('anon', t, 'select, insert, update, delete')
  and has_table_privilege('authenticated', t, 'select')
  and not has_table_privilege('authenticated', t, 'insert, update, delete')
  and not has_table_privilege('service_role', t, 'select, insert, update, delete'),
  t || ' は、authenticated が読めるだけで、ほかの立場には、読む権限も書く権限もない'
)
from unnest(array['public.home_sections', 'public.home_section_items']) t;

select ok(
  bool_and(
    has_function_privilege('service_role', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
  ),
  '書き込みの関数は、service_role だけが呼べる'
)
from unnest(array[
  'public.admin_create_home_section(uuid, uuid, text, text, text)',
  'public.admin_update_home_section(uuid, uuid, uuid, text, text)',
  'public.admin_delete_home_section(uuid, uuid, uuid)',
  'public.admin_move_home_section(uuid, uuid, uuid, integer)',
  'public.admin_add_home_section_item(uuid, uuid, uuid, uuid)',
  'public.admin_remove_home_section_item(uuid, uuid, uuid)',
  'public.admin_move_home_section_item(uuid, uuid, uuid, integer)'
]::regprocedure[]) f;

select ok(
  bool_and(
    has_function_privilege('anon', f, 'execute')
    and has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  'トップページの読み取りの関数は、anon と authenticated だけが呼べる'
)
from unnest(array[
  'public.admin_list_home_sections_public()',
  'public.admin_list_home_section_products_public(uuid, integer)',
  'public.admin_list_home_section_producers_public(uuid, integer)'
]::regprocedure[]) f;

select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '管理者の画面の読み取りの関数は、authenticated だけが呼べる'
)
from unnest(array[
  'public.admin_list_home_sections()',
  'public.admin_list_home_section_items(uuid)'
]::regprocedure[]) f;

select ok(
  bool_and(
    not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  'ほかの関数の中だけで使う関数は、どの立場も呼べない'
)
from unnest(array[
  'private.admin_home_section_text_is_valid(text, text)',
  'private.admin_home_section_target_is_listed(text, uuid)',
  'private.admin_lock_home_sections()',
  'private.admin_home_section_listed_products(uuid)',
  'private.admin_home_section_listed_producers(uuid)'
]::regprocedure[]) f;

-- 用意: 管理者 A(オーナー。ログインを終えた a1 と、2段階認証の途中の a2)、B(スタッフ)、C(外されたスタッフ)、会員 D。
-- 森びと P1(公開。支払いの受け付けが有効)、P2(公開。支払いの受け付けが無効)、P3(準備中)、P4(管理者が公開停止にした)、
-- P5(商品を公開したあとで、役割が外れた)、P6(公開)。
delete from public.login_sessions;
delete from public.producer_page_hide_records;
delete from public.producer_fee_rate_changes;
delete from public.producer_stripe_notices;
delete from public.sent_notifications;
delete from public.second_factor_removals;
delete from public.expiring_links;
delete from public.home_sections;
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
  ('00000000-0000-0000-0000-000000000041', 'p4@example.com'),
  ('00000000-0000-0000-0000-000000000051', 'p5@example.com'),
  ('00000000-0000-0000-0000-000000000061', 'p6@example.com');
insert into public.admins (id, auth_user_id, role, removed_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'owner', null),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b1', 'staff', null),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c1', 'staff', now());
insert into public.members (id, auth_user_id, terms_agreed_at, withdrawn_at) values
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1', now(), null);
insert into public.members (id, auth_user_id, terms_agreed_at, withdrawn_at)
select ('00000000-0000-0000-0000-0000000000' || n || '2')::uuid, ('00000000-0000-0000-0000-0000000000' || n || '1')::uuid, now(), null
from generate_series(1, 6) n;
insert into public.producer_invitations (id, email, invited_by_admin_id, accepted_at)
select ('20000000-0000-0000-0000-00000000000' || n)::uuid, null, '00000000-0000-0000-0000-0000000000a2', now()
from generate_series(1, 6) n;
insert into public.producers (id, member_id, invitation_id, terms_agreed_at, removed_at)
select ('30000000-0000-0000-0000-00000000000' || n)::uuid, ('00000000-0000-0000-0000-0000000000' || n || '2')::uuid,
  ('20000000-0000-0000-0000-00000000000' || n)::uuid, now(), null
from generate_series(1, 6) n;
update public.producers set stripe_payments_enabled = true
where id in ('30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000005');
insert into auth.sessions (id, user_id, aal) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'aal1'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'aal1'),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', null, now()),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', now(), now()),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', now(), now()),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', null, now()),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', now(), now());

create function pg_temp.photo(p_producer integer, p_number integer) returns text language sql immutable as $$
  select '30000000-0000-0000-0000-00000000000' || p_producer || '/50000000-0000-0000-0000-' || lpad(p_number::text, 12, '0') || '.jpg'
$$;
grant execute on function pg_temp.photo(integer, integer) to anon, authenticated;

-- 森びとのページ。どの森びとも、5つの項目を持ち、公開している。そのあと、P3 を準備中に、P4 を管理者の公開停止にする。
update public.producer_profiles pp
set display_name = '店' || right(pp.producer_id::text, 1)
where pp.producer_id::text like '30000000-0000-0000-0000-00000000000_';
update public.producer_pages pg
set introduction = '紹介' || right(pg.producer_id::text, 1),
    offerings = '品' || right(pg.producer_id::text, 1),
    cover_photo_path = pg_temp.photo(right(pg.producer_id::text, 1)::integer, 1),
    profile_photo_path = pg_temp.photo(right(pg.producer_id::text, 1)::integer, 2),
    published_at = now()
where pg.producer_id::text like '30000000-0000-0000-0000-00000000000_';
update public.producer_pages set published_at = null where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_pages set hidden_at = now() where producer_id = '30000000-0000-0000-0000-000000000004';

-- 商品を置く道具。名前で見分ける。
create function pg_temp.add(p_producer integer, p_name text, p_status text, p_stopped boolean, p_stock integer)
returns void language sql as $$
  insert into public.products (
    producer_id, status, name, description, price, stock, tax_rate, max_quantity, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, delivery_days, accepts_buyer_returns, sales_stopped,
    license_confirmed_at, published_at, photo_paths
  )
  values (
    ('30000000-0000-0000-0000-00000000000' || p_producer)::uuid, p_status, p_name, '説明', 1000, p_stock, 'reduced', 2,
    'shipping', 'flat', 800, 3, false, p_stopped,
    case when p_status = 'draft' then null else now() end,
    case when p_status = 'draft' then null else now() end,
    array['30000000-0000-0000-0000-00000000000' || p_producer || '/40000000-0000-0000-0000-000000000001.jpg']
  );
$$;
-- P1: A(買える)、B(森びとが販売を止めた)、C(在庫が0)、D(下書き)、E(保管中)、F(買える)。
-- P2: G(森びとの支払いの受け付けが無効)。P5: H(公開したまま、役割が外れた)。
select pg_temp.add(1, 'A', 'published', false, 5);
select pg_temp.add(1, 'B', 'published', true, 5);
select pg_temp.add(1, 'C', 'published', false, 0);
select pg_temp.add(1, 'D', 'draft', false, 5);
select pg_temp.add(1, 'E', 'archived', true, 5);
select pg_temp.add(1, 'F', 'published', false, 5);
select pg_temp.add(2, 'G', 'published', false, 5);
select pg_temp.add(5, 'H', 'published', false, 5);
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000005';

-- 呼び出しを短く書くための道具。a は管理者(o: オーナー、s: スタッフ)。
create function pg_temp.sid(a text) returns uuid language sql immutable as $$
  select case a when 'o' then '10000000-0000-0000-0000-0000000000a1' else '10000000-0000-0000-0000-0000000000b1' end::uuid
$$;
create function pg_temp.uid(a text) returns uuid language sql immutable as $$
  select case a when 'o' then '00000000-0000-0000-0000-0000000000a1' else '00000000-0000-0000-0000-0000000000b1' end::uuid
$$;
create function pg_temp.new_section(a text, p_kind text, p_heading text, p_note text default '')
returns text language sql as $$
  select (public.admin_create_home_section(pg_temp.sid(a), pg_temp.uid(a), p_kind, p_heading, p_note)).status
$$;
create function pg_temp.section(p_heading text) returns uuid language sql as $$
  select id from public.home_sections where heading = p_heading
$$;
create function pg_temp.product(p_name text) returns uuid language sql as $$
  select id from public.products where name = p_name
$$;
create function pg_temp.producer(p_number integer) returns uuid language sql immutable as $$
  select ('30000000-0000-0000-0000-00000000000' || p_number)::uuid
$$;
create function pg_temp.add_item(p_heading text, p_target uuid) returns text language sql as $$
  select public.admin_add_home_section_item(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.section(p_heading), p_target)
$$;
create function pg_temp.item(p_heading text, p_target uuid) returns uuid language sql as $$
  select id from public.home_section_items
  where section_id = pg_temp.section(p_heading) and (product_id = p_target or producer_id = p_target)
$$;
-- セクションの並び(見出しを、順に)。
create function pg_temp.sections() returns text language sql as $$
  select coalesce(string_agg(heading, ',' order by sort_order), '') from public.home_sections
$$;
-- セクションに登録したものの並び(商品の名前か、森びとの番号を、順に)。
create function pg_temp.items(p_heading text) returns text language sql as $$
  select coalesce(string_agg(coalesce(p.name, right(i.producer_id::text, 1)), ',' order by i.sort_order), '')
  from public.home_section_items i
  left join public.products p on p.id = i.product_id
  where i.section_id = pg_temp.section(p_heading)
$$;
-- だれでも呼べる読み取りの結果。
create function pg_temp.public_sections() returns text language sql as $$
  select coalesce(string_agg(l.heading, ',' order by l.n), '')
  from public.admin_list_home_sections_public() with ordinality as l (section_id, kind, heading, note, n)
$$;
create function pg_temp.public_products(p_heading text, p_per_section integer) returns text language sql as $$
  select coalesce(string_agg(name || item_position, ',' order by item_position), '') || '/' || coalesce(max(section_total), 0)
  from public.admin_list_home_section_products_public(
    (select section_id from public.admin_list_home_sections_public() where heading = p_heading), p_per_section
  )
$$;
create function pg_temp.public_producers(p_heading text, p_per_section integer) returns text language sql as $$
  select coalesce(string_agg(right(producer_id::text, 1) || item_position, ',' order by item_position), '')
    || '/' || coalesce(max(section_total), 0)
  from public.admin_list_home_section_producers_public(
    (select section_id from public.admin_list_home_sections_public() where heading = p_heading), p_per_section
  )
$$;

grant execute on function pg_temp.public_sections(), pg_temp.public_products(text, integer), pg_temp.public_producers(text, integer)
  to anon, authenticated;

-- 一覧の中身の関数の、id での絞り込み。
select is(
  (select count(*)::integer from private.product_list_public_matching(null, false, null, null, null, 100, 0)), 5,
  'id の並びが null のとき、商品を絞り込まない(一覧に出ている A、B、C、F、G)'
);
select is(
  (select count(*)::integer from private.product_list_public_matching(null, false, null, null, '{}', 100, 0)), 0,
  'id の並びが空のとき、商品を1件も返さない'
);
select is(
  (select string_agg(name, ',' order by name)
   from private.product_list_public_matching(null, false, null, null,
     array[pg_temp.product('A'), pg_temp.product('D'), pg_temp.product('E'), pg_temp.product('H')], 100, 0)),
  'A', 'id で絞り込んでも、一覧に出ていない商品(下書き、保管中、役割が外れた森びとの商品)は返さない'
);
select is(
  (select count(*)::integer from private.producer_list_public_matching(now(), null, null, 100, 0)), 3,
  'id の並びが null のとき、森びとを絞り込まない(一覧に出ている P1、P2、P6)'
);
select is(
  (select count(*)::integer from private.producer_list_public_matching(now(), null, '{}', 100, 0)), 0,
  'id の並びが空のとき、森びとを1人も返さない'
);
select is(
  (select string_agg(right(producer_id::text, 1), ',' order by producer_id)
   from private.producer_list_public_matching(now(), null,
     array[pg_temp.producer(2), pg_temp.producer(3), pg_temp.producer(4), pg_temp.producer(5)], 100, 0)),
  '2', 'id で絞り込んでも、一覧に出ていない森びと(準備中、公開停止、役割が外れた)は返さない'
);

-- セクションを作る: 管理者だけ。
select is(
  (public.admin_create_home_section('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    'product', '見出し', '')).status,
  'rejected', '会員は、セクションを作れない'
);
select is(
  (public.admin_create_home_section('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    'product', '見出し', '')).status,
  'rejected', '森びとは、セクションを作れない'
);
select is(
  (public.admin_create_home_section('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1',
    'product', '見出し', '')).status,
  'rejected', '2段階認証の途中の管理者は、セクションを作れない'
);
select is(
  (public.admin_create_home_section('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1',
    'product', '見出し', '')).status,
  'rejected', '外されたスタッフは、セクションを作れない'
);
select is(
  (public.admin_create_home_section('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1',
    'product', '見出し', '')).status,
  'rejected', 'セッションと利用者が合わないときは、セクションを作れない'
);
select is((select count(*)::integer from public.home_sections), 0, '断ったときは、セクションを作らない');

-- 見出しと一言の形。
select is(pg_temp.new_section('o', 'article', '見出し'), 'invalid', '種類が商品でも森びとでもないときは、作らない');
select is(pg_temp.new_section('o', null, '見出し'), 'invalid', '種類が空(null)のときは、作らない');
select is(pg_temp.new_section('o', 'product', ''), 'invalid', '見出しが空のときは、作らない');
select is(pg_temp.new_section('o', 'product', null), 'invalid', '見出しが空(null)のときは、作らない');
select is(pg_temp.new_section('o', 'product', ' 見出し'), 'invalid', '見出しの前に空白があるときは、作らない');
select is(pg_temp.new_section('o', 'product', E'見出\nし'), 'invalid', '見出しに改行があるときは、作らない');
select is(pg_temp.new_section('o', 'product', repeat('あ', 41)), 'invalid', '見出しが41文字のときは、作らない');
select is(pg_temp.new_section('o', 'product', '見出し', repeat('あ', 81)), 'invalid', '一言が81文字のときは、作らない');
select is(pg_temp.new_section('o', 'product', '見出し', E'一\n言'), 'invalid', '一言に改行があるときは、作らない');
select is(pg_temp.new_section('o', 'product', '見出し', null), 'invalid', '一言が空(null)のときは、作らない');
select is((select count(*)::integer from public.home_sections), 0, '形が違うときは、セクションを作らない');

select is(pg_temp.new_section('o', 'product', repeat('あ', 40), repeat('い', 80)), 'saved', 'オーナーは、40文字の見出しと80文字の一言のセクションを作れる');
select is(pg_temp.new_section('s', 'producer', '店', ''), 'saved', 'スタッフは、一言のないセクションを作れる');
select is(
  (select string_agg(kind || sort_order, ',' order by sort_order) from public.home_sections),
  'product1,producer2', '作ったセクションは、いちばん後ろに並ぶ'
);
select is(
  (public.admin_create_home_section(pg_temp.sid('o'), pg_temp.uid('o'), 'product', '商品', '一言')).section_id,
  pg_temp.section('商品'), '作ったセクションの id を返す'
);

-- 見出しと一言を変える。
select is(
  public.admin_update_home_section('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    pg_temp.section('商品'), '変えた', ''),
  'rejected', '会員は、セクションを変えられない'
);
select is(
  public.admin_update_home_section(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.section('商品'), '', ''),
  'invalid', '見出しを空には変えられない'
);
select is(
  public.admin_update_home_section(pg_temp.sid('o'), pg_temp.uid('o'), gen_random_uuid(), '変えた', ''),
  'not_found', '記録にないセクションは、変えられない'
);
select is(
  public.admin_update_home_section(pg_temp.sid('s'), pg_temp.uid('s'), pg_temp.section(repeat('あ', 40)), '目玉', '一言を変えた'),
  'saved', 'スタッフは、見出しと一言を変えられる'
);
select is(
  (select kind || ':' || note from public.home_sections where heading = '目玉'), 'product:一言を変えた',
  '見出しと一言だけが変わり、種類は変わらない'
);
select is((select note from public.home_sections where heading = '商品'), '一言', '断ったときと、ほかのセクションは、変わらない');

-- 並べ替え。今の並びは、目玉、店、商品。
select is(pg_temp.sections(), '目玉,店,商品', '用意: セクションの並び');
select is(
  public.admin_move_home_section('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    pg_temp.section('商品'), 1),
  'rejected', '会員は、セクションを並べ替えられない'
);
select is(
  public.admin_move_home_section(pg_temp.sid('o'), pg_temp.uid('o'), gen_random_uuid(), 1),
  'not_found', '記録にないセクションは、動かせない'
);
select is(
  public.admin_move_home_section(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.section('商品'), 0),
  'invalid', '0番目には、動かせない'
);
select is(
  public.admin_move_home_section(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.section('商品'), 4),
  'invalid', 'セクションの数より後ろには、動かせない'
);
select is(
  public.admin_move_home_section(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.section('商品'), null),
  'invalid', '位置が空(null)のときは、動かせない'
);
select is(
  public.admin_move_home_section(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.section('商品'), 3),
  'unchanged', '今の位置には、動かさない'
);
select is(pg_temp.sections(), '目玉,店,商品', '断ったときは、並びが変わらない');
select is(
  public.admin_move_home_section(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.section('商品'), 1),
  'moved', 'いちばん前に動かせる'
);
select is(pg_temp.sections(), '商品,目玉,店', '前に動かすと、間のセクションが後ろにずれる');
select is(
  public.admin_move_home_section(pg_temp.sid('s'), pg_temp.uid('s'), pg_temp.section('商品'), 2),
  'moved', 'スタッフは、後ろに動かせる'
);
select is(pg_temp.sections(), '目玉,商品,店', '後ろに動かすと、間のセクションが前にずれる');
select is(
  (select string_agg(sort_order::text, ',' order by sort_order) from public.home_sections), '1,2,3',
  '順は、1 から詰めて振り直す'
);

-- セクションに足す。「商品」は商品のセクション、「店」は森びとのセクション。
select is(
  public.admin_add_home_section_item('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    pg_temp.section('商品'), pg_temp.product('A')),
  'rejected', '会員は、セクションに足せない'
);
select is(
  public.admin_add_home_section_item(pg_temp.sid('o'), pg_temp.uid('o'), gen_random_uuid(), pg_temp.product('A')),
  'not_found', '記録にないセクションには、足せない'
);
select is(pg_temp.add_item('商品', pg_temp.product('D')), 'not_listed', '下書きの商品は、足せない');
select is(pg_temp.add_item('商品', pg_temp.product('E')), 'not_listed', '保管中の商品は、足せない');
select is(pg_temp.add_item('商品', pg_temp.product('H')), 'not_listed', '役割が外れた森びとの商品は、足せない');
select is(pg_temp.add_item('商品', pg_temp.producer(1)), 'not_listed', '商品のセクションに、森びとは足せない');
select is(pg_temp.add_item('商品', gen_random_uuid()), 'not_listed', '記録にない商品は、足せない');
select is(pg_temp.add_item('商品', null), 'not_listed', 'id が空(null)のときは、足せない');
select is(pg_temp.add_item('店', pg_temp.producer(3)), 'not_listed', '準備中のページの森びとは、足せない');
select is(pg_temp.add_item('店', pg_temp.producer(4)), 'not_listed', '管理者が公開停止にしたページの森びとは、足せない');
select is(pg_temp.add_item('店', pg_temp.producer(5)), 'not_listed', '役割が外れた森びとは、足せない');
select is(pg_temp.add_item('店', pg_temp.product('A')), 'not_listed', '森びとのセクションに、商品は足せない');
select is((select count(*)::integer from public.home_section_items), 0, '断ったときは、何も足さない');

select is(pg_temp.add_item('商品', pg_temp.product('F')), 'added', '買える商品を足せる');
select is(pg_temp.add_item('商品', pg_temp.product('B')), 'added', '森びとが販売を止めた商品を足せる(商品の一覧に出ているため)');
select is(pg_temp.add_item('商品', pg_temp.product('C')), 'added', '在庫が0の商品を足せる(商品の一覧に出ているため)');
select is(pg_temp.add_item('商品', pg_temp.product('G')), 'added', '支払いの受け付けが無効の森びとの商品を足せる(商品の一覧に出ているため)');
select is(pg_temp.add_item('商品', pg_temp.product('A')), 'added', '続けて足せる');
select is(pg_temp.add_item('商品', pg_temp.product('A')), 'already_added', '同じ商品を、同じセクションに2回は足せない');
select is(pg_temp.items('商品'), 'F,B,C,G,A', '足したものは、足した順に並ぶ');
select is(pg_temp.add_item('目玉', pg_temp.product('A')), 'added', '同じ商品を、別のセクションには足せる');
select is(pg_temp.add_item('店', pg_temp.producer(6)), 'added', '公開している森びとを足せる');
select is(pg_temp.add_item('店', pg_temp.producer(2)), 'added', '支払いの受け付けが無効の森びとを足せる(森びとの一覧に出ているため)');
select is(pg_temp.add_item('店', pg_temp.producer(1)), 'added', '続けて足せる');
select is(pg_temp.add_item('店', pg_temp.producer(1)), 'already_added', '同じ森びとを、同じセクションに2回は足せない');
select is(pg_temp.items('店'), '6,2,1', '足した森びとは、足した順に並ぶ');

-- セクションの中の並べ替え。
select is(
  public.admin_move_home_section_item('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    pg_temp.item('商品', pg_temp.product('A')), 1),
  'rejected', '会員は、セクションの中を並べ替えられない'
);
select is(
  public.admin_move_home_section_item(pg_temp.sid('o'), pg_temp.uid('o'), gen_random_uuid(), 1),
  'not_found', '記録にないものは、動かせない'
);
select is(
  public.admin_move_home_section_item(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.item('商品', pg_temp.product('A')), 6),
  'invalid', '登録した数より後ろには、動かせない'
);
select is(
  public.admin_move_home_section_item(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.item('商品', pg_temp.product('A')), 0),
  'invalid', '0番目には、動かせない'
);
select is(
  public.admin_move_home_section_item(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.item('商品', pg_temp.product('A')), 5),
  'unchanged', '今の位置には、動かさない'
);
select is(
  public.admin_move_home_section_item(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.item('商品', pg_temp.product('A')), 2),
  'moved', '前に動かせる'
);
select is(pg_temp.items('商品'), 'F,A,B,C,G', '前に動かすと、間のものが後ろにずれる');
select is(
  public.admin_move_home_section_item(pg_temp.sid('s'), pg_temp.uid('s'), pg_temp.item('商品', pg_temp.product('F')), 4),
  'moved', 'スタッフは、後ろに動かせる'
);
select is(pg_temp.items('商品'), 'A,B,C,F,G', '後ろに動かすと、間のものが前にずれる');
select is(pg_temp.items('目玉') || '/' || pg_temp.items('店'), 'A/6,2,1', 'ほかのセクションの並びは、変わらない');

-- だれでも呼べる読み取り。ログインしていない人の立場で呼ぶ。
set local role anon;
select throws_ok($$select * from public.home_sections$$, '42501', null, 'ログインしていない人は、セクションの表を読めない');
select throws_ok($$select * from public.home_section_items$$, '42501', null, 'ログインしていない人は、セクションに並べたものの表を読めない');
select is(pg_temp.public_sections(), '目玉,商品,店', 'セクションを、管理者が決めた順に返す');
select is(pg_temp.public_products('商品', 24), 'A1,B2,C3,F4,G5/5', '商品を、管理者が決めた順に返す。販売を止めた商品と在庫が0の商品も返す');
select is(pg_temp.public_products('商品', 2), 'A1,B2/5', '上限までを返し、セクションの全体の数も返す');
select is(pg_temp.public_products('商品', 0), 'A1/5', '上限が0のときは、1件にする');
select is(pg_temp.public_products('商品', 100), 'A1,B2,C3,F4,G5/5', '上限が24を超えるときは、24件にする');
select is(pg_temp.public_producers('店', 24), '61,22,13/3', '森びとを、管理者が決めた順に返す');
select is(pg_temp.public_producers('店', 2), '61,22/3', '森びとも、上限までを返す');
select is(
  (select string_agg(
     right(producer_id::text, 1) || ':' || (cover_photo_path = pg_temp.photo(right(producer_id::text, 1)::integer, 1)),
     ',' order by item_position)
   from public.admin_list_home_section_producers_public(
     (select section_id from public.admin_list_home_sections_public() where heading = '店'), 24)),
  '6:true,2:true,1:true',
  '森びとの画像は、プロフィール画像ではなく、カバー画像を返す'
);
select is(pg_temp.public_products('店', 24), '/0', '森びとのセクションは、商品を返さない');
select is(pg_temp.public_producers('商品', 24), '/0', '商品のセクションは、森びとを返さない');
select is(
  (select string_agg(distinct name, ',' order by name)
   from public.admin_list_home_section_products_public(null, 1)),
  'A', 'セクションを指定しないときは、すべてのセクションの商品を、セクションごとの上限までで返す'
);
select is(
  (select count(distinct section_id)::integer from public.admin_list_home_section_products_public(null, 8)), 2,
  'セクションを指定しないときは、商品のセクションのすべてを返す'
);
select is(
  (select count(*)::integer from public.admin_list_home_section_products_public(gen_random_uuid(), 8)), 0,
  '記録にないセクションは、何も返さない'
);
select throws_ok($$select * from public.admin_list_home_sections()$$, '42501', null, 'ログインしていない人は、管理者の画面の一覧の関数を呼べない');
reset role;

-- 登録したあとで、一覧に出なくなったもの。登録は残り、読み取りからは外れる。
update public.products set status = 'archived', sales_stopped = true where name = 'B';
update public.producer_pages set hidden_at = now() where producer_id = pg_temp.producer(2);
set local role anon;
select is(pg_temp.public_products('商品', 24), 'A1,C2,F3,G4/4', '保管中に移した商品は返さず、残りを詰めて数える');
select is(pg_temp.public_producers('店', 24), '61,12/2', '管理者が公開停止にした森びとは返さず、残りを詰めて数える');
reset role;
select is(pg_temp.items('商品') || '/' || pg_temp.items('店'), 'A,B,C,F,G/6,2,1', '一覧に出なくなっても、登録は残る');
update public.producer_pages set hidden_at = null where producer_id = pg_temp.producer(2);
set local role anon;
select is(pg_temp.public_producers('店', 24), '61,22,13/3', '公開停止を解除すると、もとの位置に戻る');
reset role;

-- 出すものが1件もないセクションは、返さない。
update public.products set status = 'archived', sales_stopped = true where name = 'A';
select is(pg_temp.new_section('o', 'producer', '空'), 'saved', '用意: 何も登録していないセクション');
create temp table all_sections as select id, heading from public.home_sections;
grant select on pg_temp.all_sections to anon, authenticated;
set local role anon;
select is(pg_temp.public_sections(), '商品,店', '登録したものがすべて一覧に出ていないセクションと、何も登録していないセクションは、返さない');
select is(
  (select count(*)::integer from public.admin_list_home_section_products_public(
    (select id from pg_temp.all_sections where heading = '目玉'), 24)), 0,
  '返さないセクションの id を指定しても、出ていない商品は返さない'
);
reset role;

-- 管理者の画面の読み取り。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is((select count(*)::integer from public.home_sections), 0, '会員は、セクションの表の行を読めない');
select is((select count(*)::integer from public.home_section_items), 0, '会員は、セクションに並べたものの表の行を読めない');
select is((select count(*)::integer from public.admin_list_home_sections()), 0, '会員には、管理者の画面のセクションの一覧を返さない');
select is(
  (select count(*)::integer from public.admin_list_home_section_items((select id from pg_temp.all_sections where heading = '商品'))), 0,
  '会員には、セクションに並べたものの一覧を返さない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is((select count(*)::integer from public.home_sections), 0, '森びとは、セクションの表の行を読めない');
select is((select count(*)::integer from public.admin_list_home_sections()), 0, '森びとには、管理者の画面のセクションの一覧を返さない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal1"}';
select is((select count(*)::integer from public.admin_list_home_sections()), 0, '2段階認証の途中の管理者には、セクションの一覧を返さない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c1", "session_id": "10000000-0000-0000-0000-0000000000c1", "role": "authenticated", "aal": "aal2"}';
select is((select count(*)::integer from public.admin_list_home_sections()), 0, '外されたスタッフには、セクションの一覧を返さない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b1", "session_id": "10000000-0000-0000-0000-0000000000b1", "role": "authenticated", "aal": "aal2"}';
select is((select count(*)::integer from public.home_sections), 4, '管理者は、セクションの表の行を読める');
select is(
  (select string_agg(heading || ':' || kind || ':' || item_count || ':' || listed_count, ',')
   from public.admin_list_home_sections()),
  '目玉:product:1:0,商品:product:5:3,店:producer:3:3,空:producer:0:0',
  '管理者には、すべてのセクションを、順に、登録した数と、出ている数とともに返す'
);
select is(
  (select string_agg(name || ':' || listed, ',')
   from public.admin_list_home_section_items((select id from pg_temp.all_sections where heading = '商品'))),
  'A:false,B:false,C:true,F:true,G:true',
  '管理者には、一覧に出ていない商品も、出ていないことを示して返す'
);
select is(
  (select string_agg(name || ':' || listed || ':' || (photo_path = pg_temp.photo(right(target_id::text, 1)::integer, 1)), ',')
   from public.admin_list_home_section_items((select id from pg_temp.all_sections where heading = '店'))),
  '店6:true:true,店2:true:true,店1:true:true',
  '森びとは、表示名とカバー画像を返す'
);
reset role;

-- 外す。
select is(
  public.admin_remove_home_section_item('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    pg_temp.item('商品', pg_temp.product('C'))),
  'rejected', '会員は、セクションから外せない'
);
select is(
  public.admin_remove_home_section_item(pg_temp.sid('o'), pg_temp.uid('o'), gen_random_uuid()),
  'not_found', '記録にないものは、外せない'
);
select is(
  public.admin_remove_home_section_item(pg_temp.sid('s'), pg_temp.uid('s'), pg_temp.item('商品', pg_temp.product('C'))),
  'removed', 'スタッフは、セクションから外せる'
);
select is(pg_temp.items('商品'), 'A,B,F,G', '外したものだけが消える');
select is((select count(*)::integer from public.products where name = 'C'), 1, '外しても、商品は消えない');
select is(pg_temp.add_item('商品', pg_temp.product('C')), 'added', '外したものを、もう一度足せる');
select is(pg_temp.items('商品'), 'A,B,F,G,C', '足し直したものは、いちばん後ろに並ぶ');

-- 上限。1つのセクションに24件まで、セクションは10個まで。
select pg_temp.add(6, 'N' || lpad(n::text, 2, '0'), 'published', false, 5) from generate_series(1, 20) n;
select is(
  (select count(*)::integer from generate_series(1, 19) n
   where pg_temp.add_item('商品', pg_temp.product('N' || lpad(n::text, 2, '0'))) = 'added'),
  19, '24件まで足せる'
);
select is(pg_temp.add_item('商品', pg_temp.product('N20')), 'limit_reached', '25件目は、足せない');
select is((select count(*)::integer from public.home_section_items where section_id = pg_temp.section('商品')), 24, '断ったときは、24件のまま');
select is(
  (select count(*)::integer from generate_series(1, 6) n where pg_temp.new_section('o', 'product', '追加' || n) = 'saved'),
  6, 'セクションは、10個まで作れる'
);
select is(pg_temp.new_section('o', 'product', '追加7'), 'limit_reached', '11個目のセクションは、作れない');
select is((select count(*)::integer from public.home_sections), 10, '断ったときは、10個のまま');

-- 削除。
select is(
  public.admin_delete_home_section('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    pg_temp.section('店')),
  'rejected', '会員は、セクションを削除できない'
);
select is(
  public.admin_delete_home_section(pg_temp.sid('o'), pg_temp.uid('o'), gen_random_uuid()),
  'not_found', '記録にないセクションは、削除できない'
);
select is(
  public.admin_delete_home_section(pg_temp.sid('s'), pg_temp.uid('s'), pg_temp.section('店')),
  'deleted', 'スタッフは、セクションを削除できる'
);
select is(
  (select count(*)::integer from public.home_section_items where kind = 'producer'), 0,
  'セクションを削除すると、並べたものも消える'
);
select is((select count(*)::integer from public.producers), 6, 'セクションを削除しても、森びとは消えない');
select is(pg_temp.new_section('o', 'producer', '店'), 'saved', '削除したあとは、もう一度作れる');

-- 表の決まり。
select throws_ok(
  $$insert into public.home_section_items (section_id, kind, product_id, sort_order)
    values (pg_temp.section('店'), 'product', pg_temp.product('F'), 1)$$,
  '23503', null, '森びとのセクションに、商品の行は入れられない'
);
select throws_ok(
  $$insert into public.home_section_items (section_id, kind, product_id, producer_id, sort_order)
    values (pg_temp.section('店'), 'producer', pg_temp.product('F'), pg_temp.producer(1), 1)$$,
  '23514', null, '商品と森びとの両方を指す行は、入れられない'
);
select throws_ok(
  $$insert into public.home_section_items (section_id, kind, sort_order) values (pg_temp.section('店'), 'producer', 1)$$,
  '23514', null, '商品も森びとも指さない行は、入れられない'
);
select throws_ok(
  $$update public.home_sections set kind = 'producer' where heading = '商品'$$,
  '23503', null, '並べたものがあるセクションの種類は、変えられない'
);
select throws_ok(
  $$insert into public.home_section_items (section_id, kind, product_id, sort_order)
    values (pg_temp.section('目玉'), 'product', pg_temp.product('A'), 2)$$,
  '23505', null, '同じ商品の行は、1つのセクションに2つ入れられない'
);
delete from public.products where name = 'F';
select is(pg_temp.items('商品') like 'A,B,G,C,%', true, '商品の行が消えると、セクションからも消える');

select * from finish();
rollback;
