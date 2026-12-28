-- 商品と森びとの検索(Issue #442。FR-297)を確かめる。
-- 検索の言葉の区切り方と上限、言葉が含まれるかの比べ方、商品の検索(名前と説明。商品の一覧に出ていない商品は返さない。FR-163、
-- FR-311、FR-325)、森びとの検索(表示名、売っているもの、紹介文、紹介の記事。森びとの一覧に出ていない森びとは返さない。FR-294、
-- FR-301)、並ぶ順が一覧と同じこと、ログインした森びとと管理者にも、一覧に出ていないものを返さないこと(AUTH-039)を確かめる。
-- ログインしている人の求めは、立場を authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(84);

select ok(
  bool_and(
    has_function_privilege('anon', f, 'execute')
    and has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '検索の関数は、anon と authenticated だけが呼べる'
)
from unnest(array[
  'public.product_search_public(text, integer, integer)',
  'public.producer_search_public(text, integer, integer)',
  'private.search_terms(text)',
  'private.search_text_contains(text, text)',
  'private.product_list_public_matching(uuid, boolean, uuid, text[], uuid[], integer, integer)',
  'private.producer_list_public_matching(timestamptz, text[], uuid[], integer, integer)',
  'private.producer_search_public_at(timestamptz, text, integer, integer)'
]::regprocedure[]) f;

-- 検索の言葉の区切り方と上限。
select is(private.search_terms('りんご'), array['りんご'], '1つの言葉は、そのまま1つの言葉にする');
select is(private.search_terms('りんご ジュース'), array['りんご', 'ジュース'], '半角の空白で区切る');
select is(private.search_terms('りんご　ジュース'), array['りんご', 'ジュース'], '全角の空白で区切る');
select is(
  private.search_terms(E'  りんご \t　 ジュース\n'), array['りんご', 'ジュース'],
  '前後の空白と、続いた空白、タブ、改行は、言葉にしない'
);
select is(private.search_terms(null), null, '空(null)のときは、null を返す');
select is(private.search_terms(''), null, '空の文字のときは、null を返す');
select is(private.search_terms(E' 　\t'), null, '空白だけのときは、null を返す');
select is(private.search_terms(repeat('あ', 50)), array[repeat('あ', 50)], '50文字の言葉は、受け付ける');
select is(private.search_terms(repeat('あ', 51)), null, '51文字の言葉は、null を返す');
select is(private.search_terms(repeat(' ', 49) || 'あい'), null, '空白を含めて50文字を超えるときは、null を返す');
select is(private.search_terms('a b c d e'), array['a', 'b', 'c', 'd', 'e'], '5つの言葉は、受け付ける');
select is(private.search_terms('a b c d e f'), null, '6つの言葉は、null を返す');

-- 言葉が含まれるかの比べ方。
select is(private.search_text_contains('自家焙煎コーヒー豆', 'コーヒー'), true, '文の途中にある言葉は、含まれる');
select is(private.search_text_contains('コーヒー', 'コーヒー豆'), false, '文より長い言葉は、含まれない');
select is(private.search_text_contains('Morimachi Coffee', 'COFFEE'), true, '英字の大文字と小文字は、区別しない');
select is(private.search_text_contains(null, 'コーヒー'), false, '文が空(null)のときは、含まれない');
select is(private.search_text_contains('果汁100%のジュース', '%'), true, '「%」は、文字として探し、文にあれば含まれる');
select is(private.search_text_contains('りんごジュース', '%'), false, '「%」は、文になければ含まれない(どの文にも合う記号にしない)');
select is(private.search_text_contains('a_b', '_'), true, '「_」は、文字として探し、文にあれば含まれる');
select is(private.search_text_contains('ab', '_'), false, '「_」は、文になければ含まれない(どの1文字にも合う記号にしない)');
select is(private.search_text_contains('a\b', '\'), true, '「\」は、文字として探し、文にあれば含まれる');
select is(private.search_text_contains('ab', '\'), false, '「\」は、文になければ含まれない');
select is(private.search_text_contains('りんご', 'り%ご'), false, '言葉の中の「%」も、文字として探す');

-- 用意: 管理者 A(a1)。森びと P1(公開。支払いの受け付けが有効)、P2(公開。支払いの受け付けが無効)、P3(準備中。5つの項目はそろっているが、公開していない)、
-- P4(公開の条件はそろっているが、管理者が公開停止にした)、P5(商品を公開したあとで、役割が外れた)、P6(公開)。
delete from public.login_sessions;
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
  ('00000000-0000-0000-0000-000000000011', 'p1@example.com'),
  ('00000000-0000-0000-0000-000000000021', 'p2@example.com'),
  ('00000000-0000-0000-0000-000000000031', 'p3@example.com'),
  ('00000000-0000-0000-0000-000000000041', 'p4@example.com'),
  ('00000000-0000-0000-0000-000000000051', 'p5@example.com'),
  ('00000000-0000-0000-0000-000000000061', 'p6@example.com');
insert into public.admins (id, auth_user_id, role, removed_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'owner', null);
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
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', 'aal2'),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'aal2'),
  ('10000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000041', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', now(), now()),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', now(), now()),
  ('10000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000041', now(), now());

create function pg_temp.photo(p_producer integer, p_number integer) returns text language sql immutable as $$
  select '30000000-0000-0000-0000-00000000000' || p_producer || '/50000000-0000-0000-0000-' || lpad(p_number::text, 12, '0') || '.jpg'
$$;
grant execute on function pg_temp.photo(integer, integer) to anon, authenticated;

-- 森びとのページ。どの森びとも、表示名、売っているもの、紹介文、カバー画像、プロフィール画像を持ち、公開している(P3 だけ、公開していない)。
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
-- P1: 表示名に「ひだまり」、売っているものに「コーヒー豆」、紹介文に「焙煎」(改行のあと)。記事の見出しに「水出し」、本文に「深煎り」。
update public.producer_profiles set display_name = '珈琲店ひだまり' where producer_id = '30000000-0000-0000-0000-000000000001';
update public.producer_pages
set offerings = '自家焙煎のコーヒー豆', introduction = E'森町の店です。\n毎朝、焙煎しています。'
where producer_id = '30000000-0000-0000-0000-000000000001';
-- P2: 紹介文に「コーヒー」。記事の本文に「たまご」。
update public.producer_pages set introduction = 'コーヒーに合うおにぎりを握ります。'
where producer_id = '30000000-0000-0000-0000-000000000002';
-- P3(準備中)と P4(公開停止): どの欄にも「コーヒー」。P6: 売っているものに「そば粉」。
update public.producer_profiles set display_name = 'コーヒーの店' || right(producer_id::text, 1)
where producer_id in ('30000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000004');
update public.producer_pages set offerings = 'コーヒー', introduction = 'コーヒーを売っています。'
where producer_id in ('30000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000004');
update public.producer_pages set offerings = '石臼びきのそば粉' where producer_id = '30000000-0000-0000-0000-000000000006';
insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body) values
  ('30000000-0000-0000-0000-000000000001', 1, pg_temp.photo(1, 3), '水出しの作り方', '深煎りの豆を使います。'),
  ('30000000-0000-0000-0000-000000000002', 1, pg_temp.photo(2, 3), '朝の仕込み', '森町のたまごを使います。'),
  ('30000000-0000-0000-0000-000000000003', 1, pg_temp.photo(3, 3), 'コーヒーの話', 'コーヒーの話です。'),
  ('30000000-0000-0000-0000-000000000004', 1, pg_temp.photo(4, 3), 'コーヒーの話', 'コーヒーの話です。');
update public.producer_pages set published_at = null where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_pages set hidden_at = now() where producer_id = '30000000-0000-0000-0000-000000000004';

-- 商品を置く道具。名前で見分ける。公開した日時は、今から p_hours_ago 時間前にする。
create function pg_temp.add(
  p_producer integer, p_name text, p_description text, p_status text, p_stopped boolean, p_stock integer, p_hours_ago integer
) returns void language sql as $$
  insert into public.products (
    producer_id, status, name, description, price, stock, tax_rate, max_quantity, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, delivery_days, accepts_buyer_returns, sales_stopped,
    license_confirmed_at, published_at, photo_paths
  )
  values (
    ('30000000-0000-0000-0000-00000000000' || p_producer)::uuid, p_status, p_name, p_description, 1000, p_stock, 'reduced', 2,
    'shipping', 'flat', 800, 3, false, p_stopped,
    case when p_status = 'draft' then null else now() end,
    case when p_status = 'draft' then null else now() - make_interval(hours => p_hours_ago) end,
    array['30000000-0000-0000-0000-00000000000' || p_producer || '/40000000-0000-0000-0000-000000000001.jpg']
  );
$$;
-- P1: A(名前に「りんご」。買える。24時間前)、B(説明に「りんご」。森びとが販売を止めた。2時間前)、C(名前に「りんご」。在庫が0。3時間前)、
--     D(下書き。名前に「りんご」)、E(非公開。名前に「りんご」)、F(名前に「りんご」。買える。1時間前)、J(「りんご」がない。買える)、
--     K(名前に「Coffee」、説明に「果汁100%」「a_b」)。
-- P2: G(名前に「りんご」。在庫はあるが、森びとの支払いの受け付けが無効。4時間前)。P5: H(名前に「りんご」。公開したまま、役割が外れた)。
select pg_temp.add(1, 'Aりんごジュース', '森町のしぼりたて', 'published', false, 5, 24);
select pg_temp.add(1, 'Bジャム', E'甘さひかえめ。\nりんごを使っています', 'published', true, 5, 2);
select pg_temp.add(1, 'Cりんごチップス', '薄切り', 'published', false, 0, 3);
select pg_temp.add(1, 'Dりんごパイ', '下書き', 'draft', false, 5, 0);
select pg_temp.add(1, 'Eりんご酢', '非公開', 'archived', true, 5, 5);
select pg_temp.add(1, 'Fりんごバター', 'しぼりたてのバター', 'published', false, 5, 1);
select pg_temp.add(1, 'Jみかん', '冬の果物', 'published', false, 5, 6);
select pg_temp.add(1, 'K Coffee', '果汁100%とa_bの説明', 'published', false, 5, 7);
select pg_temp.add(2, 'Gりんごおにぎり', '変わり種', 'published', false, 5, 4);
select pg_temp.add(5, 'Hりんご飴', '役割が外れた森びとの商品', 'published', false, 5, 6);
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000005';

-- 商品の検索の結果を、名前の先頭の1文字の並びで返す道具。
create function pg_temp.products(p_keyword text, p_limit integer default 100, p_offset integer default 0)
returns text language sql as $$
  select coalesce(string_agg(left(l.name, 1), ',' order by l.n), '')
  from public.product_search_public(p_keyword, p_limit, p_offset) with ordinality as l (
    id, producer_id, name, price, stock, unit_label, photo_path, fulfillment_method, shipping_fee_type,
    flat_shipping_fee, regional_size, regional_cool, sales_stopped, producer_accepts_orders, published_at, total_count, n
  );
$$;
-- 森びとの検索の結果を、森びとの番号の並び(番号の順)で返す道具。
create function pg_temp.producers(p_keyword text) returns text language sql as $$
  select coalesce(string_agg(right(producer_id::text, 1), ',' order by producer_id), '')
  from public.producer_search_public(p_keyword, 100, 0);
$$;
-- 決まった時刻での、森びとの検索の結果の並び(返った順)。
create function pg_temp.producers_at(p_at timestamptz, p_keyword text, p_limit integer default 100, p_offset integer default 0)
returns text language sql as $$
  select coalesce(string_agg(right(l.producer_id::text, 1), ',' order by l.n), '')
  from private.producer_search_public_at(p_at, p_keyword, p_limit, p_offset) with ordinality as l (
    producer_id, display_name, offerings, introduction_head, profile_photo_path, total_count, n
  );
$$;
grant execute on function pg_temp.products(text, integer, integer) to anon, authenticated;
grant execute on function pg_temp.producers(text) to anon, authenticated;
grant execute on function pg_temp.producers_at(timestamptz, text, integer, integer) to anon, authenticated;

-- ログインしていない人の、商品の検索。
set local role anon;
select is(
  pg_temp.products('りんご'), 'F,A,B,C,G',
  '言葉が名前か説明にある商品を、商品の一覧と同じ順(今買える商品を先に、公開した日時の新しい順)で返す。販売停止中と在庫切れの商品も返す。下書き、非公開、役割が外れた森びとの商品は返さない(FR-163、FR-297、FR-311、FR-325)'
);
select is(
  (select array_agg(distinct total_count) from public.product_search_public('りんご', 100, 0)),
  array[5::bigint], '全体の件数は、言葉が合った商品の件数である'
);
select is(pg_temp.products('ジャム'), 'B', '名前にある言葉で見つかる');
select is(pg_temp.products('ひかえめ'), 'B', '説明にある言葉で見つかる');
select is(pg_temp.products('りんごを使'), 'B', '説明の2行目にある言葉で見つかる');
select is(pg_temp.products('しぼりたて'), 'F,A', '2つの商品の説明にある言葉は、両方を返す');
select is(pg_temp.products('りんご しぼりたて'), 'F,A', '2つの言葉は、両方を含む商品だけを返す(名前と説明に分かれていてもよい)');
select is(pg_temp.products('りんご　バター'), 'F', '全角の空白で区切った2つの言葉でも、両方を含む商品だけを返す');
select is(pg_temp.products('りんご みかん'), '', '2つの言葉の片方しか含まない商品は、返さない');
select is(pg_temp.products('coffee'), 'K', '英字の大文字と小文字は、区別しない');
select is(pg_temp.products('%'), 'K', '「%」は、文字として探す(すべての商品を返さない)');
select is(pg_temp.products('_'), 'K', '「_」は、文字として探す');
select is(pg_temp.products('ぶどう'), '', '言葉がどの商品にもないときは、何も返さない');
select is(pg_temp.products('下書き'), '', '下書きの説明にしかない言葉では、何も返さない(FR-311)');
select is(pg_temp.products('非公開'), '', '非公開の商品の説明にしかない言葉では、何も返さない(FR-325)');
select is(pg_temp.products('役割が外れた'), '', '役割が外れた森びとの商品の説明にしかない言葉では、何も返さない(FR-163)');
select is(pg_temp.products(''), '', '空の言葉では、何も返さない(すべての商品を返さない)');
select is(pg_temp.products('　 '), '', '空白だけの言葉では、何も返さない');
select is(pg_temp.products(null), '', '言葉が空(null)のときは、何も返さない');
select is(pg_temp.products('り' || repeat(' ', 50)), '', '50文字を超える言葉では、何も返さない');
select is(pg_temp.products('り ん ご り ん ご'), '', '6つの言葉では、何も返さない');
select is(pg_temp.products('りんご', 2, 0), 'F,A', '読む件数だけを返す');
select is(pg_temp.products('りんご', 2, 4), 'G', '読み飛ばした続きを返す');
select is(
  (select total_count from public.product_search_public('りんご', 2, 4)), 5::bigint, '続きのページでも、全体の件数を返す'
);
select is(pg_temp.products('りんご', 2, 5), '', '読み飛ばす件数が全体に届くと、行を返さない');
select is(pg_temp.products('りんご', 1000, -5), 'F,A,B,C,G', '読む件数は100件まで、読み飛ばす件数は0件からにする');
select is(
  (select count(*)::integer from public.product_list_public(null, false, null, 100, 0)), 7,
  '商品の一覧は、言葉で絞り込まず、前と同じ商品を返す'
);

-- ログインしていない人の、森びとの検索。
select is(pg_temp.producers('ひだまり'), '1', '表示名にある言葉で見つかる');
select is(pg_temp.producers('そば粉'), '6', '売っているものにある言葉で見つかる');
select is(pg_temp.producers('焙煎'), '1', '紹介文(2行目)と、売っているものにある言葉で見つかる');
select is(pg_temp.producers('水出し'), '1', '紹介の記事の見出しにある言葉で見つかる');
select is(pg_temp.producers('たまご'), '2', '紹介の記事の本文にある言葉で見つかる(ほかの森びとの記事では、見つからない)');
select is(
  pg_temp.producers('コーヒー'), '1,2',
  '森びとの一覧に出ている森びとだけを返す。準備中のページと、管理者が公開停止にしたページの森びとは、言葉が合っても返さない(FR-294、FR-297、FR-301)。支払いの受け付けが無効の森びとは返す'
);
select is(pg_temp.producers('コーヒーの話'), '', '準備中のページと公開停止のページの、記事にしかない言葉では、何も返さない');
select is(pg_temp.producers('ひだまり 深煎り'), '1', '2つの言葉は、表示名と記事の本文に分かれていても、両方を含む森びとを返す');
select is(pg_temp.producers('ひだまり たまご'), '', '2つの言葉が、別の森びとに分かれているときは、何も返さない');
select is(pg_temp.producers('店'), '1,2,6', '公開している森びとの3人に合う言葉は、3人を返す(役割が外れた森びとは返さない。FR-163)');
select is(
  (select array_agg(distinct total_count) from public.producer_search_public('店', 100, 0)),
  array[3::bigint], '全体の人数は、言葉が合った森びとの人数である'
);
select row_eq(
  $$select display_name, offerings, introduction_head, profile_photo_path from public.producer_search_public('ひだまり', 100, 0)$$,
  row('珈琲店ひだまり'::text, '自家焙煎のコーヒー豆'::text, '森町の店です。 毎朝、焙煎しています。'::text, pg_temp.photo(1, 2)),
  '森びとの一覧と同じ項目(表示名、売っているもの、紹介文の冒頭、プロフィール画像の場所)を返す'
);
select is(pg_temp.producers(''), '', '空の言葉では、何も返さない(すべての森びとを返さない)');
select is(pg_temp.producers(null), '', '言葉が空(null)のときは、何も返さない');
select is(pg_temp.producers('店 店 店 店 店 店'), '', '6つの言葉では、何も返さない');
select is(pg_temp.producers('%'), '', '「%」は、文字として探す(すべての森びとを返さない)');
-- 並ぶ順は、森びとの一覧と同じ、日替わりの順である。2026-12-24 の順は 1,2,6、2026-12-25 の順は 2,6,1(producer_list_public.test.sql)。
select is(pg_temp.producers_at('2026-12-24T23:59:59+09:00', '店'), '1,2,6', '日本時間のその日の、日替わりの順に並べる');
select is(pg_temp.producers_at('2026-12-25T00:00:00+09:00', '店'), '2,6,1', '日本時間の 0:00 に、次の日の順に入れ替わる');
select is(
  (select coalesce(string_agg(right(l.producer_id::text, 1), ',' order by l.n), '')
   from public.producer_search_public('店', 100, 0) with ordinality as l (
     producer_id, display_name, offerings, introduction_head, profile_photo_path, total_count, n
   )),
  pg_temp.producers_at(now(), '店'), '入口の関数は、今の時刻の日の順で返す'
);
select is(
  (select count(*)::integer from public.producer_search_public('店', 2, 0)), 2, '入口の関数は、読む件数だけを返す'
);
select is(
  (select count(*)::integer from public.producer_search_public('店', 2, 2)), 1, '入口の関数は、読み飛ばした続きを返す'
);
select is(pg_temp.producers_at('2026-12-25T00:00:00+09:00', '店', 2, 0), '2,6', '読む件数だけを返す');
select is(pg_temp.producers_at('2026-12-25T00:00:00+09:00', '店', 2, 2), '1', '読み飛ばした続きを返す');
select is(pg_temp.producers_at('2026-12-25T00:00:00+09:00', '店', 2, 3), '', '読み飛ばす件数が全体に届くと、行を返さない');
select is(
  (select string_agg(right(producer_id::text, 1), ',' order by producer_id) from public.producer_list_public(100, 0)),
  '1,2,6', '森びとの一覧は、言葉で絞り込まず、前と同じ森びとを返す'
);

-- ログインしている人にも、一覧に出ていないものを返さない。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.products where left(name, 1) in ('D', 'E')), 2,
  '森びとは、自分の下書きと非公開の商品を、表からは読める'
);
select is(pg_temp.products('りんご'), 'F,A,B,C,G', '森びとが検索しても、自分の下書きと非公開の商品は、結果に出ない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000031", "session_id": "10000000-0000-0000-0000-000000000031", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.producer_page_articles where producer_id = '30000000-0000-0000-0000-000000000003'), 1,
  '準備中のページの森びとは、自分の記事を、表からは読める'
);
select is(pg_temp.producers('コーヒー'), '1,2', '準備中のページの森びとが検索しても、自分は結果に出ない');
select is(pg_temp.producers('コーヒーの話'), '', '準備中のページの森びとが、自分の記事の言葉で検索しても、自分は結果に出ない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000041", "session_id": "10000000-0000-0000-0000-000000000041", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.producers('コーヒー'), '1,2', '公開停止にされた森びとが検索しても、自分は結果に出ない(FR-301)');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.producer_page_articles where producer_id in (
    '30000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000004'
  )), 2, '管理者は、準備中のページと公開停止のページの記事を、表からは読める'
);
select is(pg_temp.producers('コーヒーの話'), '', '管理者が検索しても、準備中のページと公開停止のページの森びとは、結果に出ない');
reset role;

select * from finish();
rollback;
