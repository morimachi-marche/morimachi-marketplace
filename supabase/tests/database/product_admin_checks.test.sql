-- 管理者が、新しく公開した商品を確認し、気づいた点を生産者に伝える(Issue #466。FR-349〜FR-352、FR-136)の表と関数を確かめる。
-- ログインしている人のリクエストは、ロールを authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(121);

-- 表と関数の権限(AUTH-039〜AUTH-041、TST-036)。
select ok(
  not has_table_privilege('anon', 'public.product_admin_checks', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'public.product_admin_checks', 'select, insert, update, delete'),
  '確認した記録の表は、anon と authenticated から読み書きできない(確認したことは、管理者の画面にだけ示す)'
);
select ok(
  not has_table_privilege('anon', 'public.product_admin_notes', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'public.product_admin_notes', 'insert, update, delete'),
  '気づいた点の記録の表は、anon からは読み書きできず、authenticated からは書き込めない'
);
select ok(
  bool_and(has_column_privilege('authenticated', 'public.product_admin_notes', c, 'select')),
  '気づいた点の記録の、内容と日時の列は、authenticated が読める(行は、行ごとの決まりで自分のものに限る)'
)
from unnest(array['id', 'product_id', 'producer_id', 'body', 'sent_at', 'closed_at']) c;
select ok(
  bool_and(not has_column_privilege('authenticated', 'public.product_admin_notes', c, 'select')),
  '気づいた点の記録の、操作した管理者、商品の名前、通知の列は、authenticated から読めない'
)
from unnest(array['sent_by_admin_id', 'closed_by_admin_id', 'product_name', 'notification_id']) c;
select ok(
  bool_and(
    has_table_privilege('service_role', t, 'select') and not has_table_privilege('service_role', t, 'insert, update, delete')
  ),
  '2つの表は、service_role が読めるだけで、書き込みは関数で行う'
)
from unnest(array['public.product_admin_checks', 'public.product_admin_notes']) t;
select ok(
  bool_and(
    has_function_privilege('service_role', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
  ),
  '確認済みにする関数、気づいた点を伝える関数、終える関数は、service_role だけが呼べる'
)
from unnest(array[
  'public.product_admin_check(uuid, uuid, uuid)',
  'public.product_admin_send_note(uuid, uuid, uuid, text)',
  'public.product_admin_close_note(uuid, uuid, uuid, uuid)'
]::regprocedure[]) f;
select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '管理者が読む4つの関数は、authenticated だけが呼べる'
)
from unnest(array[
  'public.product_admin_list_unchecked(integer, integer)',
  'public.product_admin_list_open_notes(boolean, integer, integer)',
  'public.product_admin_list_check_records(uuid)',
  'public.product_admin_count_checks()'
]::regprocedure[]) f;
select ok(
  not has_function_privilege('anon', 'private.product_admin_note_body_is_valid(text)', 'execute')
  and not has_function_privilege('authenticated', 'private.product_admin_note_body_is_valid(text)', 'execute')
  and not has_function_privilege('service_role', 'private.product_admin_note_body_is_valid(text)', 'execute'),
  '中で使う関数は、どのロールからも呼べない'
);

-- 用意: オーナー O(ログインを終えた a1、ログインの途中 a2)、スタッフ S(b1)、外したスタッフ R(c1)、会員 M(d1)、
-- 生産者 P1(11)、生産者 P2(21)、生産者 P3(31)、生産者 P4(41。役割が外れている)。
delete from public.home_section_items;
delete from public.home_sections;
delete from public.login_sessions;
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


-- P1: apple(公開。1時間前)、banana(公開。2時間前)、draft1(下書き)、stored(非公開)、fig(公開。あとで公開停止にする)。
-- P2: grape(公開。5時間前)。P4: jam(公開したまま、役割が外れた)。
select pg_temp.add(1, 'apple', 'published', 1);
select pg_temp.add(1, 'banana', 'published', 2);
select pg_temp.add(1, 'draft1', 'draft', 0);
select pg_temp.add(1, 'stored', 'archived', 3);
select pg_temp.add(1, 'fig', 'published', 4);
select pg_temp.add(2, 'grape', 'published', 5);
select pg_temp.add(4, 'jam', 'published', 7);
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000004';
select is(
  (public.product_admin_hide('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.pid('fig'), '理由')).status,
  'hidden', '用意: fig を公開停止にする'
);

-- 呼び出しを短く書くための関数。a は管理者(o: オーナー、s: スタッフ)、p_name は商品の名前。
create function pg_temp.sid(a text) returns uuid language sql immutable as $$
  select ('10000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid
$$;
create function pg_temp.uid(a text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid
$$;
create function pg_temp.target(p_name text) returns uuid language sql stable as $$
  select coalesce(pg_temp.pid(p_name), '99999999-0000-0000-0000-000000000000')
$$;
create function pg_temp.mark(a text, p_name text) returns text language sql as $$
  select public.product_admin_check(pg_temp.sid(a), pg_temp.uid(a), pg_temp.target(p_name))
$$;
create function pg_temp.note(a text, p_name text, body text) returns public.product_admin_note_result language sql as $$
  select public.product_admin_send_note(pg_temp.sid(a), pg_temp.uid(a), pg_temp.target(p_name), body)
$$;
-- 商品の、終えていない気づいた点の記録の id(管理者の画面が示している記録)。ないときは、記録にない id。
create function pg_temp.open_note(p_name text) returns uuid language sql stable as $$
  select coalesce(
    (select id from public.product_admin_notes where product_id = pg_temp.pid(p_name) and closed_at is null),
    '99999999-0000-0000-0000-000000000000'
  )
$$;
-- 終える。p_note を渡さないときは、その商品の、今、終えていない記録を終える。
create function pg_temp.done(a text, p_name text, p_note uuid default null) returns text language sql as $$
  select public.product_admin_close_note(
    pg_temp.sid(a), pg_temp.uid(a), pg_temp.target(p_name), coalesce(p_note, pg_temp.open_note(p_name)))
$$;
-- 管理者が読む関数の結果を、返った順の名前の並びで返す道具。
create function pg_temp.unchecked(p_limit integer default 100, p_offset integer default 0) returns text language sql as $$
  select coalesce(string_agg(l.name, ',' order by l.position), '')
  from (select name, row_number() over () as position from public.product_admin_list_unchecked(p_limit, p_offset)) l;
$$;
create function pg_temp.noted(p_only_edited boolean default false) returns text language sql as $$
  select coalesce(string_agg(l.name, ',' order by l.position), '')
  from (
    select name, row_number() over () as position from public.product_admin_list_open_notes(p_only_edited, 100, 0)
  ) l;
$$;
-- 書いたものの数(確認した記録、気づいた点の記録、通知)。fig の公開停止の通知の1件を除く。
create function pg_temp.written() returns integer language sql as $$
  select (select count(*)::integer from public.product_admin_checks)
    + (select count(*)::integer from public.product_admin_notes)
    + (select count(*)::integer from public.sent_notifications where kind <> 'product_hidden');
$$;
grant execute on function pg_temp.unchecked(integer, integer) to anon, authenticated;
grant execute on function pg_temp.noted(boolean) to anon, authenticated;

-- 確認済みにできるのは、ログインを終えた、外されていない管理者だけである(AUTH-039)。
select is(
  public.product_admin_check('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', pg_temp.pid('apple')),
  'rejected', '会員の画面からは、確認済みにできない'
);
select is(
  public.product_admin_check('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', pg_temp.pid('apple')),
  'rejected', 'ログインの途中のオーナーの画面からは、確認済みにできない'
);
select is(
  public.product_admin_check('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', pg_temp.pid('apple')),
  'rejected', '外したスタッフは、確認済みにできない'
);
select is(
  public.product_admin_check('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', pg_temp.pid('apple')),
  'rejected', '2段階目を終えた生産者は、自分の商品も、確認済みにできない'
);
select is(
  public.product_admin_check('10000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1', pg_temp.pid('apple')),
  'rejected', '記録にないセッションからは、確認済みにできない'
);
select is(pg_temp.written(), 0, '断ったときは、何も書かない');

-- 確認済みにする相手。
select is(pg_temp.mark('o', 'nothing'), 'not_found', '記録にない商品は、確認済みにできない');
select is(pg_temp.mark('o', 'draft1'), 'not_published', '下書きは、確認済みにしない(購入者に見えたことがないため)');
select is(pg_temp.written(), 0, '相手が違うときは、何も書かない');

-- まだ確認していない商品の一覧(管理者)。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(
  pg_temp.unchecked(), 'grape,banana,apple',
  '購入者に表示されている、まだ確認していない商品を、公開した日時の古い順に返す(下書き、非公開、公開停止、役割が外れた生産者の商品は、返さない)'
);
select row_eq(
  $$select producer_id, producer_name, sales_stopped, stock, published_at is not null, total_count
    from public.product_admin_list_unchecked(1, 1)$$,
  row('30000000-0000-0000-0000-000000000001'::uuid, '見本農園'::text, false, 5, true, 3::bigint),
  '読む件数と読み飛ばす件数で絞れ、全体の件数と、生産者の表示名を返す'
);
select is(
  (select producer_name from public.product_admin_list_unchecked(1, 0)), '表記の名前',
  '表示名のない生産者は、特定商取引法に基づく表記の氏名を返す'
);
select row_eq(
  $$select unchecked, notes_edited from public.product_admin_count_checks()$$, row(3::bigint, 0::bigint),
  'ダッシュボードの件数は、まだ確認していない商品が3件、生産者が編集した商品が0件'
);
reset role;

-- スタッフが、apple を確認済みにする(オーナーとスタッフの両方が使える)。
select is(pg_temp.mark('s', 'apple'), 'checked', 'スタッフが、公開した商品を確認済みにできる');
select row_eq(
  $$select product_id = pg_temp.pid('apple'), checked_by_admin_id from public.product_admin_checks$$,
  row(true, '00000000-0000-0000-0000-0000000000b2'::uuid),
  '確認した管理者と日時を記録する'
);
select row_eq(
  $$select hidden_at, status, sales_stopped, stock, version, updated_at from public.products where name = 'apple'$$,
  row(null::timestamptz, 'published'::text, false, 5, 1, '2026-01-01T00:00:00Z'::timestamptz),
  '確認済みにしても、商品の値(状態、版の番号、更新した日時を含む)は変えない'
);
select is(pg_temp.mark('o', 'apple'), 'already_checked', 'すでに確認済みの商品は、もう一度は確認済みにしない');
select row_eq(
  $$select count(*)::integer, min(checked_by_admin_id::text) from public.product_admin_checks$$,
  row(1, '00000000-0000-0000-0000-0000000000b2'::text),
  'すでに確認済みのときは、記録は1件のままで、最初に確認した管理者が残る'
);
select is((select count(*)::integer from public.sent_notifications where kind <> 'product_hidden'), 0, '確認済みにしても、通知はしない');

-- 確認したあとに生産者が商品を変えても、もう一度は並べない。
update public.products set updated_at = now(), version = version + 1, description = '直した説明' where name = 'apple';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.unchecked(), 'grape,banana', '確認済みの商品は、生産者がそのあとに変えても、一覧に並ばない');
select is((select unchecked from public.product_admin_count_checks()), 3::bigint - 1, 'ダッシュボードの件数も、1件減る');

-- 管理者でない人は、読めない(AUTH-039)。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is(pg_temp.unchecked() || pg_temp.noted(), '', '会員は、管理者の一覧を読めない');
select row_eq(
  $$select unchecked, notes_edited from public.product_admin_count_checks()$$, row(0::bigint, 0::bigint),
  '会員には、件数を 0 で返す'
);
select is(
  (select count(*)::integer from public.product_admin_list_check_records(pg_temp.pid('apple'))), 0,
  '会員は、確認の記録を読めない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.unchecked() || pg_temp.noted(), '', '生産者は、管理者の一覧を読めない');
select is(
  (select count(*)::integer from public.product_admin_list_check_records(pg_temp.pid('apple'))), 0,
  '生産者は、自分の商品が確認済みかを、関数から読めない'
);
select throws_ok(
  $$select count(*) from public.product_admin_checks$$, '42501', null,
  '生産者は、確認した記録の表を読めない(確認したことは、生産者に見せない)'
);
select throws_ok(
  $$select public.product_admin_check('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    pg_temp.pid('banana'))$$,
  '42501', null, '生産者は、確認済みにする関数を呼べない'
);
select throws_ok(
  $$select public.product_admin_send_note('10000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000011', pg_temp.pid('banana'), '内容')$$,
  '42501', null, '生産者は、気づいた点を伝える関数を呼べない'
);
select throws_ok(
  $$select public.product_admin_close_note('10000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000011', pg_temp.pid('banana'), gen_random_uuid())$$,
  '42501', null, '生産者は、気づいた点を終える関数を呼べない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal1"}';
select is(pg_temp.unchecked() || pg_temp.noted(), '', 'ログインの途中のオーナーは、管理者の一覧を読めない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c1", "session_id": "10000000-0000-0000-0000-0000000000c1", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.unchecked() || pg_temp.noted(), '', '外したスタッフは、管理者の一覧を読めない');
reset role;
set local role anon;
select throws_ok(
  $$select count(*) from public.product_admin_notes$$, '42501', null, 'ログインしていない人は、気づいた点の記録の表を読めない'
);
reset role;

-- 気づいた点を伝えられるのは、ログインを終えた、外されていない管理者だけである(AUTH-039)。
select is(
  (public.product_admin_send_note('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', pg_temp.pid('apple'), '内容')).status,
  'rejected', '会員の画面からは、気づいた点を伝えられない'
);
select is(
  (public.product_admin_send_note('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', pg_temp.pid('apple'), '内容')).status,
  'rejected', 'ログインの途中のオーナーの画面からは、気づいた点を伝えられない'
);
select is(
  (public.product_admin_send_note('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', pg_temp.pid('apple'), '内容')).status,
  'rejected', '外したスタッフは、気づいた点を伝えられない'
);
select is(
  (public.product_admin_send_note('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', pg_temp.pid('apple'), '内容')).status,
  'rejected', '2段階目を終えた生産者は、自分の商品も、気づいた点を伝えられない'
);
select is(
  (public.product_admin_send_note('10000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1', pg_temp.pid('apple'), '内容')).status,
  'rejected', '記録にないセッションからは、気づいた点を伝えられない'
);
select is(pg_temp.written(), 1, '断ったときは、何も書かない(apple の確認した記録の1件のまま)');

-- 内容と、相手。
select is((pg_temp.note('o', 'banana', null)).status, 'invalid_body', '内容がないと、伝えられない');
select is((pg_temp.note('o', 'banana', '')).status, 'invalid_body', '内容が空だと、伝えられない');
select is((pg_temp.note('o', 'banana', '   ')).status, 'invalid_body', '内容が空白だけだと、伝えられない');
select is((pg_temp.note('o', 'banana', ' 内容')).status, 'invalid_body', '前後に空白のある内容は、受け付けない');
select is((pg_temp.note('o', 'banana', repeat('あ', 501))).status, 'invalid_body', '501文字の内容は、受け付けない');
select is((pg_temp.note('o', 'banana', E'1行目\r\n2行目')).status, 'invalid_body', 'CR を含む内容は、受け付けない');
select is((pg_temp.note('o', 'nothing', '内容')).status, 'not_found', '記録にない商品には、伝えられない');
select is((pg_temp.note('o', 'draft1', '内容')).status, 'not_published', '下書きには、伝えない(購入者に見えないため)');
select is((pg_temp.note('o', 'stored', '内容')).status, 'not_published', '生産者が非公開にした商品には、伝えない(購入者に見えないため)');
select is((pg_temp.note('o', 'fig', '内容')).status, 'hidden', '公開停止の商品には、伝えない(公開停止の理由で伝えるため)');
select is((pg_temp.note('o', 'jam', '内容')).status, 'removed', '役割が外れた生産者の商品には、伝えない');
select is(pg_temp.written(), 1, '内容の形が違うときと、相手が違うときは、何も書かない');

-- オーナーが、banana について、気づいた点を伝える。
create temp table note1 as select * from pg_temp.note('o', 'banana', repeat('あ', 500));
grant select on note1 to anon, authenticated;
select is((select status from note1), 'sent', 'オーナーが、500文字の内容で、公開した商品について気づいた点を伝えられる');
select is((select cardinality(notification_ids) from note1), 1, '伝えると、通知の id を1つ返す');
select row_eq(
  $$select product_id = pg_temp.pid('banana'), producer_id, body, product_name, sent_by_admin_id,
      notification_id = (select notification_ids[1] from note1), closed_at, closed_by_admin_id
    from public.product_admin_notes$$,
  row(true, '30000000-0000-0000-0000-000000000001'::uuid, repeat('あ', 500), 'banana'::text,
    '00000000-0000-0000-0000-0000000000a2'::uuid, true, null::timestamptz, null::uuid),
  '伝えたことを、操作した管理者、内容、商品の名前とともに記録する'
);
select row_eq(
  $$select kind, recipient_producer_id, sent_at from public.sent_notifications
    where id = (select notification_ids[1] from note1)$$,
  row('product_admin_note'::text, '30000000-0000-0000-0000-000000000001'::uuid, null::timestamptz),
  '伝えると、その生産者への通知を1件記録する'
);
select row_eq(
  $$select hidden_at, status, sales_stopped, stock, version, updated_at from public.products where name = 'banana'$$,
  row(null::timestamptz, 'published'::text, false, 5, 1, '2026-01-01T00:00:00Z'::timestamptz),
  '伝えても、商品は公開のままで、商品の値(版の番号、更新した日時を含む)は変えない'
);
select is(
  (select checked_by_admin_id from public.product_admin_checks where product_id = pg_temp.pid('banana')),
  '00000000-0000-0000-0000-0000000000a2'::uuid,
  'まだ確認済みでない商品は、伝えたときに、確認済みにする'
);

-- 終えていない気づいた点がある商品。
select is((pg_temp.note('s', 'banana', '別の内容')).status, 'already_open', '終えていない気づいた点がある商品には、もう一度は伝えない');
select is(pg_temp.written(), 4, 'そのときは、記録も通知も増えない(確認した記録が2件、気づいた点が1件、通知が1件)');

-- すでに確認済みの apple にも、伝えられる。確認した記録は、変えない。
select is((pg_temp.note('o', 'apple', E'1行目\n2行目')).status, 'sent', '確認済みの商品にも、改行(LF)を含む内容で伝えられる');
select is(
  (select checked_by_admin_id from public.product_admin_checks where product_id = pg_temp.pid('apple')),
  '00000000-0000-0000-0000-0000000000b2'::uuid,
  'すでに確認済みの商品の、確認した記録は変えない'
);

-- 伝えた日時を、banana は2時間前、apple は1時間前にする(並ぶ順を確かめるため)。apple は、そのあとに生産者が変えている。
update public.product_admin_notes set sent_at = now() - interval '2 hours' where product_name = 'banana';
update public.product_admin_notes set sent_at = now() - interval '1 hour' where product_name = 'apple';

-- 生産者は、自分の商品の、終えていない気づいた点の、内容と日時を読める。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  (select string_agg(body, '|' order by sent_at) from public.product_admin_notes),
  repeat('あ', 500) || E'|1行目\n2行目',
  '生産者は、自分の商品に届いた、気づいた点の内容を読める'
);
select throws_ok(
  $$select sent_by_admin_id from public.product_admin_notes$$, '42501', null,
  '生産者は、伝えた管理者を読めない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is((select count(*)::integer from public.product_admin_notes), 0, 'ほかの生産者は、P1 の商品の気づいた点を読めない');
select is(pg_temp.noted(), '', '生産者は、気づいた点を伝えた商品の一覧(管理者向け)を、関数からは読めない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is((select count(*)::integer from public.product_admin_notes), 0, '会員は、気づいた点を読めない');
select is(pg_temp.noted(), '', '会員は、気づいた点を伝えた商品の一覧を、関数からも読めない');

-- 気づいた点を伝えた商品の一覧(管理者)。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b1", "session_id": "10000000-0000-0000-0000-0000000000b1", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.unchecked(), 'grape', '伝えた商品は、確認済みになり、まだ確認していない商品の一覧から外れる');
select is(
  pg_temp.noted(), 'apple,banana',
  '終えていない商品を、生産者が伝えたあとに変えたものを先に返す'
);
select row_eq(
  $$select producer_id, producer_name, producer_removed, status, sales_stopped, stock, hidden_at, body,
      sent_at < now(), edited_at is not null, total_count
    from public.product_admin_list_open_notes(false, 1, 0)$$,
  row('30000000-0000-0000-0000-000000000001'::uuid, '見本農園'::text, false, 'published'::text, false, 5,
    null::timestamptz, E'1行目\n2行目'::text, true, true, 2::bigint),
  '内容、伝えた日時、生産者が変えた日時、全体の件数を返す'
);
select is(
  pg_temp.noted(true), 'apple',
  '生産者が変えた商品だけを読むと、変えていない商品は返さない(ダッシュボードの件数と同じ)'
);
select is(
  (select total_count from public.product_admin_list_open_notes(true, 100, 0)), 1::bigint,
  'そのときの全体の件数も、生産者が変えた商品の数である'
);
select is(pg_temp.noted(null), 'apple,banana', '絞り込みを渡さないときは、終えていない商品をすべて返す');
select is(
  (select edited_at from public.product_admin_list_open_notes(false, 1, 1)), null,
  '伝えたあとに生産者が変えていない商品は、変えた日時が空である'
);
select row_eq(
  $$select unchecked, notes_edited from public.product_admin_count_checks()$$, row(1::bigint, 1::bigint),
  'ダッシュボードの件数は、まだ確認していない商品が1件、生産者が編集した商品が1件'
);
select results_eq(
  $$select kind, recorded_by_email, body, closed_at, closed_by_email, edited_at is not null
    from public.product_admin_list_check_records(pg_temp.pid('apple'))$$,
  $$values ('note'::text, 'owner@example.com'::text, E'1行目\n2行目'::text, null::timestamptz, null::text, true),
    ('check', 'staff@example.com', null, null, null, false)$$,
  '商品の、気づいた点の記録と、確認した記録を、操作した管理者とともに返す'
);
reset role;

-- 気づいた点を終えられるのは、ログインを終えた、外されていない管理者だけである(AUTH-039)。
select is(
  public.product_admin_close_note('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', pg_temp.pid('apple'), pg_temp.open_note('apple')),
  'rejected', '会員の画面からは、気づいた点を終えられない'
);
select is(
  public.product_admin_close_note('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', pg_temp.pid('apple'), pg_temp.open_note('apple')),
  'rejected', 'ログインの途中のオーナーの画面からは、気づいた点を終えられない'
);
select is(
  public.product_admin_close_note('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', pg_temp.pid('apple'), pg_temp.open_note('apple')),
  'rejected', '外したスタッフは、気づいた点を終えられない'
);
select is(
  public.product_admin_close_note('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', pg_temp.pid('apple'), pg_temp.open_note('apple')),
  'rejected', '2段階目を終えた生産者は、自分の商品も、気づいた点を終えられない'
);
select is(
  public.product_admin_close_note('10000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1', pg_temp.pid('apple'), pg_temp.open_note('apple')),
  'rejected', '記録にないセッションからは、気づいた点を終えられない'
);
select is(
  (select count(*)::integer from public.product_admin_notes where closed_at is not null), 0, '断ったときは、何も変えない'
);
select is(pg_temp.done('o', 'nothing'), 'not_found', '記録にない商品の気づいた点は、終えられない');
select is(pg_temp.done('o', 'grape'), 'not_open', '終えていない気づいた点がない商品は、何も変えない');

-- apple の、1回目の気づいた点の記録の id を、残しておく(あとで、終えた記録の id で終えられないことを確かめる)。
create temp table apple_first as select id from public.product_admin_notes where product_name = 'apple';
grant select on apple_first to authenticated;

-- スタッフが、apple の気づいた点を終える(「確認した」)。生産者が修正したかどうかは、問わない。
select is(pg_temp.done('s', 'apple'), 'closed', 'スタッフが、気づいた点を終えられる');
select row_eq(
  $$select closed_at is not null, closed_by_admin_id from public.product_admin_notes where product_name = 'apple'$$,
  row(true, '00000000-0000-0000-0000-0000000000b2'::uuid),
  '終えた日時と、終えた管理者を記録する'
);
select is(
  (select count(*)::integer from public.product_admin_notes where closed_at is not null), 1, 'ほかの商品の気づいた点は、終えない'
);
select is(
  (select count(*)::integer from public.sent_notifications where kind = 'product_admin_note'), 2, '終えても、通知はしない'
);
select is(pg_temp.done('o', 'apple'), 'not_open', 'すでに終えた気づいた点は、もう一度は終えない');
select is(
  (select closed_by_admin_id from public.product_admin_notes where product_name = 'apple'),
  '00000000-0000-0000-0000-0000000000b2'::uuid, 'そのときは、終えた管理者を変えない'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  (select string_agg(body, '|') from public.product_admin_notes), repeat('あ', 500),
  '終えた気づいた点は、生産者から読めない(生産者の画面の案内が消える)'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.noted(), 'banana', '終えた商品は、気づいた点を伝えた商品の一覧から外れる');
select is((select notes_edited from public.product_admin_count_checks()), 0::bigint, 'ダッシュボードの件数からも外れる');
select results_eq(
  $$select kind, closed_at is not null, closed_by_email, edited_at
    from public.product_admin_list_check_records(pg_temp.pid('apple'))$$,
  $$values ('note'::text, true, 'staff@example.com'::text, null::timestamptz),
    ('check', false, null, null)$$,
  '終えた記録には、終えた管理者を返し、生産者が変えた日時は返さない'
);
reset role;

-- 終えたあとは、もう一度伝えられる。記録は、新しい順に返す。
select is((pg_temp.note('s', 'apple', '2回目')).status, 'sent', '終えたあとは、同じ商品に、もう一度伝えられる');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(
  (select string_agg(coalesce(body, '-'), ',') from public.product_admin_list_check_records(pg_temp.pid('apple'))),
  E'2回目,1行目\n2行目,-',
  '気づいた点の記録を、伝えた日時の新しい順に返し、確認した記録を最後に置く'
);
select is(
  (select note_id from public.product_admin_list_check_records(pg_temp.pid('apple')) where closed_at is not null),
  (select id from apple_first),
  '気づいた点の記録の id を返す(終えるときに渡す)'
);
reset role;

-- 終えるのは、渡した id の記録(管理者の画面が示していた記録)だけである。
-- 管理者が、1回目の気づいた点を画面に開いている間に、ほかの管理者が、それを終えて、2回目を伝えたとき。
select is(
  pg_temp.done('o', 'apple', (select id from apple_first)), 'not_open',
  '画面に示していた、1回目の気づいた点の id では、あとから伝えた2回目の気づいた点を終えない'
);
select is(
  (select body from public.product_admin_notes where product_id = pg_temp.pid('apple') and closed_at is null), '2回目',
  'そのとき、2回目の気づいた点は、終えていないままである(生産者の画面の案内は、消えない)'
);
select is(
  pg_temp.done('o', 'apple', pg_temp.open_note('banana')), 'not_open',
  'ほかの商品の気づいた点の id では、終えられない'
);
select is(
  (select count(*)::integer from public.product_admin_notes where closed_at is null), 2,
  'そのとき、どちらの商品の気づいた点も、終えていないままである'
);

-- 伝えたあとに公開停止にした商品と、生産者が非公開にした商品の気づいた点も、一覧に残り、終えられる。
select is(
  (public.product_admin_hide(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.pid('banana'), '理由')).status,
  'hidden', '用意: banana を公開停止にする'
);
update public.products set status = 'archived' where name = 'apple';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(
  (select string_agg(name || ':' || status || ':' || (hidden_at is not null), ',' order by name)
    from public.product_admin_list_open_notes(false, 100, 0)),
  'apple:archived:false,banana:published:true',
  '公開停止の商品と、非公開の商品の気づいた点も、一覧に返す'
);
reset role;
select is(pg_temp.done('o', 'banana'), 'closed', '公開停止の商品の気づいた点も、終えられる');
select is(pg_temp.done('o', 'apple'), 'closed', '生産者が非公開にした商品の気づいた点も、終えられる');
select is(pg_temp.mark('o', 'stored'), 'checked', '生産者が非公開にした商品も、確認済みにできる');

-- 役割が外れた生産者の商品は、まだ確認していない商品の一覧に並ばない。
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000002';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.unchecked(), '', '役割が外れた生産者の商品は、一覧に並ばない');
select is((select unchecked from public.product_admin_count_checks()), 0::bigint, 'ダッシュボードの件数にも入らない');
reset role;

-- 表の決まり。
select throws_ok(
  $$insert into public.product_admin_notes (product_id, producer_id, body, product_name, sent_by_admin_id, notification_id)
    select pg_temp.pid('grape'), '30000000-0000-0000-0000-000000000002', ' 内容', 'grape',
      '00000000-0000-0000-0000-0000000000a2', (select notification_ids[1] from note1)$$,
  '23514', null, '前後に空白のある内容は、表の決まりでも断る'
);
select throws_ok(
  $$update public.product_admin_notes set closed_by_admin_id = null where product_name = 'banana'$$,
  '23514', null, '終えた日時と、終えた管理者は、両方あるか、両方ないかである'
);
select throws_ok(
  $$update public.product_admin_notes set closed_at = null, closed_by_admin_id = null where product_name = 'apple'$$,
  '23505', null, '終えていない気づいた点は、商品ごとに1件までである'
);
select throws_ok(
  $$insert into public.sent_notifications (id, kind, recipient_member_id)
    values (gen_random_uuid(), 'product_admin_note', '00000000-0000-0000-0000-0000000000d2')$$,
  '23514', null, '気づいた点の通知の宛先は、生産者である'
);

select * from finish();
rollback;
