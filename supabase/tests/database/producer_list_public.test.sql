-- 森びとの一覧の読み取り(Issue #440。FR-296)を確かめる。
-- 返すのは、ページを公開している森びとだけであること(準備中のページ、管理者が公開停止にしたページ、役割が外れた森びとは返さない。
-- FR-163、FR-294、FR-301、AUTH-039)、Stripe が支払いの受け付けを有効にしていない森びとも返すこと、ログインした森びとと管理者にも、
-- 準備中のページと公開停止のページを返さないこと、日替わりの並び、読む件数と読み飛ばす件数を確かめる。
-- ログインしている人の求めは、立場を authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(41);

select ok(
  bool_and(
    has_function_privilege('anon', f, 'execute')
    and has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '森びとの一覧の関数は、anon と authenticated だけが呼べる'
)
from unnest(array[
  'public.producer_list_public(integer, integer)',
  'private.producer_list_public_at(timestamptz, integer, integer)',
  'private.producer_list_order_key(uuid, date)'
]::regprocedure[]) f;

-- 用意: 管理者 A(a1)。森びと P1(公開。支払いの受け付けが有効)、P2(公開。支払いの受け付けが無効)、P3(準備中。プロフィール画像がない)、
-- P4(公開の条件はそろっているが、管理者が公開停止にした)、P5(公開の条件をそろえたあとで、役割が外れた)、P6(公開)。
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
update public.producers set stripe_payments_enabled = true where id = '30000000-0000-0000-0000-000000000001';
insert into auth.sessions (id, user_id, aal) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'aal2'),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'aal2'),
  ('10000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000041', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', now(), now()),
  ('10000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000041', now(), now());

create function pg_temp.photo(p_producer integer, p_number integer) returns text language sql immutable as $$
  select '30000000-0000-0000-0000-00000000000' || p_producer || '/50000000-0000-0000-0000-' || lpad(p_number::text, 12, '0') || '.jpg'
$$;
grant execute on function pg_temp.photo(integer, integer) to anon, authenticated, service_role;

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
-- P1 の紹介文は、改行と続いた空白があり、120文字より長い。
update public.producer_pages
set introduction = E'一行目\n\n  二行目' || repeat('あ', 200)
where producer_id = '30000000-0000-0000-0000-000000000001';
-- P3 は、5つの項目がそろっているが、公開していない(準備中)。
update public.producer_pages set published_at = null where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_pages set hidden_at = now() where producer_id = '30000000-0000-0000-0000-000000000004';
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000005';

-- 森びとの番号の並びを返す道具。一覧の関数の結果を、番号で比べる。
create function pg_temp.listed(p_limit integer default 100, p_offset integer default 0)
returns text language sql as $$
  select coalesce(string_agg(right(l.producer_id::text, 1), ',' order by l.n), '')
  from public.producer_list_public(p_limit, p_offset) with ordinality as l (
    producer_id, display_name, offerings, introduction_head, profile_photo_path, total_count, n
  );
$$;
grant execute on function pg_temp.listed(integer, integer) to anon, authenticated;
-- 決まった時刻での、森びとの番号の並び。
create function pg_temp.listed_at(p_at timestamptz) returns text language sql as $$
  select coalesce(string_agg(right(l.producer_id::text, 1), ',' order by l.n), '')
  from private.producer_list_public_at(p_at, 100, 0) with ordinality as l (
    producer_id, display_name, offerings, introduction_head, profile_photo_path, total_count, n
  );
$$;
grant execute on function pg_temp.listed_at(timestamptz) to anon, authenticated;
-- 日替わりの順で並べた、公開している森びとの番号の並び(P1、P2、P6)。
create function pg_temp.expected(p_day date) returns text language sql as $$
  select string_agg(right(id::text, 1), ',' order by private.producer_list_order_key(id, p_day), id)
  from unnest(array[
    '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000006'
  ]::uuid[]) id;
$$;
grant execute on function pg_temp.expected(date) to anon, authenticated;
create temp table today as select (now() at time zone 'Asia/Tokyo')::date as day;
grant select on today to anon, authenticated;

-- ログインしていない人。
set local role anon;
select is(
  (select string_agg(right(producer_id::text, 1), ',' order by producer_id) from public.producer_list_public(100, 0)),
  '1,2,6',
  '公開している森びとだけを返す。準備中、管理者が公開停止にしたページ、役割が外れた森びとは返さない(FR-163、FR-294、FR-301)。支払いの受け付けが無効の森びとは返す(FR-296)'
);
select is(
  (select array_agg(distinct total_count) from public.producer_list_public(100, 0)),
  array[3::bigint], '全体の人数は、公開している森びとの人数である'
);
select row_eq(
  $$select display_name, offerings, introduction_head, profile_photo_path from public.producer_list_public(100, 0)
    where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row('店1'::text, '品1'::text, '一行目 二行目' || repeat('あ', 113), pg_temp.photo(1, 2)),
  '表示名、売っているもの、紹介文の冒頭(改行と続いた空白を1つの空白にした120文字まで)、プロフィール画像の場所を返す'
);
select is(
  (select introduction_head from public.producer_list_public(100, 0) where producer_id = '30000000-0000-0000-0000-000000000002'),
  '紹介2', '短い紹介文は、そのまま返す'
);
select is(pg_temp.listed(), pg_temp.expected((select day from today)), '日本時間の今日の、日替わりの順に並べる');
select is(pg_temp.listed(), pg_temp.listed_at(now()), '入口の関数は、今の時刻の日の順で返す');
-- 2026-12-24 の順は 1,2,6、2026-12-25 の順は 2,6,1 である(順の値は、森びとの id と日から決まる)。
select is(pg_temp.expected('2026-12-24') || ' ' || pg_temp.expected('2026-12-25'), '1,2,6 2,6,1', '順の値が決める並びは、日ごとに決まっている');
select is(pg_temp.listed_at('2026-12-24T23:59:59+09:00'), '1,2,6', '日本時間の 23:59:59 までは、その日の順である');
select is(pg_temp.listed_at('2026-12-25T00:00:00+09:00'), '2,6,1', '日本時間の 0:00 に、次の日の順に入れ替わる(id の順ではない)');
select is(pg_temp.listed_at('2026-12-25T23:59:59+09:00'), '2,6,1', '同じ日の間は、同じ順である');
reset role;
select is(
  private.producer_list_order_key('30000000-0000-0000-0000-000000000001', '2026-12-24'),
  private.producer_list_order_key('30000000-0000-0000-0000-000000000001', '2026-12-24'),
  '同じ森びとと同じ日には、同じ値を返す'
);
select isnt(
  private.producer_list_order_key('30000000-0000-0000-0000-000000000001', '2026-12-24'),
  private.producer_list_order_key('30000000-0000-0000-0000-000000000001', '2026-12-25'),
  '日が変わると、値が変わる'
);
select cmp_ok(
  (select count(distinct pg_temp.expected(('2026-12-01'::date + d))) from generate_series(0, 29) d)::integer,
  '>=', 4, '30日の間に、3人の並びが入れ替わる(6通りのうち、4通り以上が出る)'
);
select is(
  (select count(distinct left(pg_temp.expected(('2026-12-01'::date + d)), 1)) from generate_series(0, 29) d)::integer,
  3, '30日の間に、3人のだれもが、いちばん上に並ぶ日がある'
);
set local role anon;

-- 読む件数と、読み飛ばす件数。
select is(pg_temp.listed(2, 0), left(pg_temp.expected((select day from today)), 3), '読む件数だけを返す');
select is(pg_temp.listed(2, 2), right(pg_temp.expected((select day from today)), 1), '読み飛ばした続きを返す');
select is(
  (select total_count from public.producer_list_public(2, 2)), 3::bigint, '続きのページでも、全体の人数を返す'
);
select is(pg_temp.listed(2, 3), '', '読み飛ばす件数が全体に届くと、行を返さない');
select is(pg_temp.listed(0, 0), left(pg_temp.expected((select day from today)), 1), '読む件数が 0 のときは、1件を返す');
select is(pg_temp.listed(null, null), left(pg_temp.expected((select day from today)), 1), '読む件数と読み飛ばす件数が空のときは、最初の1件を返す');
select is(pg_temp.listed(1000, -5), pg_temp.expected((select day from today)), '読む件数は100件まで、読み飛ばす件数は0件からにする');

-- ログインしている人にも、準備中のページと公開停止のページを返さない。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000031", "session_id": "10000000-0000-0000-0000-000000000031", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000003'),
  1, '準備中のページの森びとは、自分のページの情報を、表からは読める'
);
select is(
  (select string_agg(right(producer_id::text, 1), ',' order by producer_id) from public.producer_list_public(100, 0)),
  '1,2,6', '準備中のページの森びとが呼んでも、自分は一覧に出ない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000041", "session_id": "10000000-0000-0000-0000-000000000041", "role": "authenticated", "aal": "aal2"}';
select is(
  (select string_agg(right(producer_id::text, 1), ',' order by producer_id) from public.producer_list_public(100, 0)),
  '1,2,6', '公開停止にされた森びとが呼んでも、自分は一覧に出ない(FR-301)'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.producer_pages where producer_id in (
    '30000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000004'
  )),
  2, '管理者は、準備中のページと公開停止のページの情報を、表からは読める'
);
select is(
  (select string_agg(right(producer_id::text, 1), ',' order by producer_id) from public.producer_list_public(100, 0)),
  '1,2,6', '管理者が呼んでも、準備中のページと公開停止のページは一覧に出ない'
);

-- 条件がそろうと並び、外れると並ばない。
reset role;
update public.producer_pages set published_at = now() where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_pages set hidden_at = null where producer_id = '30000000-0000-0000-0000-000000000004';
set local role anon;
select is(
  (select string_agg(right(producer_id::text, 1), ',' order by producer_id) from public.producer_list_public(100, 0)),
  '1,2,3,4,6', '公開したページと、公開停止を解除したページは、並ぶ'
);
select is(
  (select array_agg(distinct total_count) from public.producer_list_public(100, 0)), array[5::bigint], '全体の人数も増える'
);

-- 新しく出店した生産者(producer_list_public_newest。Issue #434)。並ぶ人の条件とカードの中身は一覧と同じで、役割が付いた日時の新しい順に返す。
select ok(
  has_function_privilege('anon', f, 'execute')
  and has_function_privilege('authenticated', f, 'execute')
  and not has_function_privilege('service_role', f, 'execute'),
  '新しく出店した生産者の関数は、anon と authenticated だけが呼べる'
)
from (select 'public.producer_list_public_newest(integer)'::regprocedure as f) t;
reset role;
-- P1、P2、P6 は公開、P3 は準備中、P4 は公開停止、P5 は役割が外れたままにする。
update public.producer_pages set published_at = null where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_pages set hidden_at = now() where producer_id = '30000000-0000-0000-0000-000000000004';
update public.producers p
set created_at = '2026-12-01T00:00:00Z'::timestamptz + make_interval(days => d.days)
from (values (1, 2), (2, 3), (3, 9), (4, 8), (5, 7), (6, 1)) as d (n, days)
where p.id = ('30000000-0000-0000-0000-00000000000' || d.n)::uuid;
create function pg_temp.newest(p_limit integer) returns text language sql as $$
  select coalesce(string_agg(right(l.producer_id::text, 1), ',' order by l.n), '')
  from public.producer_list_public_newest(p_limit) with ordinality as l (
    producer_id, display_name, offerings, introduction_head, profile_photo_path, n
  );
$$;
grant execute on function pg_temp.newest(integer) to anon, authenticated;
set local role anon;
select is(
  pg_temp.newest(4), '2,1,6',
  '役割が付いた日時の新しい順に返す。準備中、公開停止、役割が外れた生産者は返さず、支払いの受け付けが無効の生産者(P2 と P6)は返す'
);
select is(pg_temp.newest(2), '2,1', '読む件数までを、新しいほうから返す');
select is(pg_temp.newest(0) || pg_temp.newest(null), '22', '読む件数が0か空のときは、1件を返す');
select results_eq(
  $$select * from public.producer_list_public_newest(100) order by producer_id$$,
  $$select producer_id, display_name, offerings, introduction_head, profile_photo_path
    from public.producer_list_public(100, 0) order by producer_id$$,
  '並ぶ人とカードの中身は、生産者の一覧と同じである'
);
reset role;
update public.producers set created_at = '2026-12-01T00:00:00Z' where id::text like '30000000-%';
set local role authenticated;
select is(pg_temp.newest(4), '1,2,6', '役割が付いた日時が同じときは、id の順に返す(呼ぶたびに順が変わらない)');
-- 続きの確かめのために、P3 と P4 を公開に戻す。
reset role;
update public.producer_pages set published_at = now() where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_pages set hidden_at = null where producer_id = '30000000-0000-0000-0000-000000000004';

reset role;
update public.producer_pages set published_at = null where producer_id = '30000000-0000-0000-0000-000000000006';
-- 公開中のページの表示名は、空にできない。関数の中の条件(2つ目の守り)を確かめるため、断るトリガーを止めて空にする。
alter table public.producer_profiles disable trigger producer_profiles_reject_empty_display_name_while_public;
update public.producer_profiles set display_name = null where producer_id = '30000000-0000-0000-0000-000000000002';
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000001';
set local role anon;
select is(
  (select string_agg(right(producer_id::text, 1), ',' order by producer_id) from public.producer_list_public(100, 0)),
  '3,4', '準備中に戻したページ、表示名を空にしたページ、役割が外れた森びとは、並ばない'
);
select is_empty(
  $$select 1 from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000006'$$,
  '準備中に戻したページの情報は、ログインしていない人には、表からも読めない(FR-294、AUTH-039)'
);
reset role;
update public.producer_pages set hidden_at = now() where true;
update public.producer_profiles set display_name = null where true;
set local role anon;
select is_empty($$select 1 from public.producer_list_public(100, 0)$$, '公開している森びとがいないときは、行を返さない');
select is_empty($$select 1 from public.producer_list_public_newest(4)$$, '新しい順の関数も、公開している生産者がいないときは、行を返さない');

-- 1回に返すのは、100人までである。公開している森びとを、101人にして確かめる。
reset role;
insert into auth.users (id, email)
select ('01000000-0000-0000-0000-000000000' || lpad(n::text, 3, '0'))::uuid, 'many' || n || '@example.com' from generate_series(1, 101) n;
insert into public.members (id, auth_user_id, terms_agreed_at, withdrawn_at)
select ('02000000-0000-0000-0000-000000000' || lpad(n::text, 3, '0'))::uuid,
  ('01000000-0000-0000-0000-000000000' || lpad(n::text, 3, '0'))::uuid, now(), null
from generate_series(1, 101) n;
insert into public.producer_invitations (id, email, invited_by_admin_id, accepted_at)
select ('21000000-0000-0000-0000-000000000' || lpad(n::text, 3, '0'))::uuid, null, '00000000-0000-0000-0000-0000000000a2', now()
from generate_series(1, 101) n;
insert into public.producers (id, member_id, invitation_id, terms_agreed_at, removed_at)
select ('31000000-0000-0000-0000-000000000' || lpad(n::text, 3, '0'))::uuid,
  ('02000000-0000-0000-0000-000000000' || lpad(n::text, 3, '0'))::uuid,
  ('21000000-0000-0000-0000-000000000' || lpad(n::text, 3, '0'))::uuid, now(), null
from generate_series(1, 101) n;
update public.producer_profiles set display_name = '多い店' where producer_id::text like '31000000-%';
update public.producer_pages pg
set introduction = '紹介', offerings = '品',
    cover_photo_path = pg.producer_id::text || '/50000000-0000-0000-0000-000000000001.jpg',
    profile_photo_path = pg.producer_id::text || '/50000000-0000-0000-0000-000000000002.jpg',
    published_at = now()
where pg.producer_id::text like '31000000-%';
set local role anon;
select is(
  (select count(*)::integer || ' / ' || max(total_count) from public.producer_list_public(1000, 0)),
  '100 / 101', '公開している森びとが101人いても、1回に返すのは100人までで、全体の人数は101人と返す'
);

select is(
  (select count(*)::integer from public.producer_list_public_newest(1000)), 100, '新しい順の関数も、1回に返すのは100人までである'
);

select * from finish();
rollback;
