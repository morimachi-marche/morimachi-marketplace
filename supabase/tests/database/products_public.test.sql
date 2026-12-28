-- 購入者に見せる商品の読み取り(Issue #432。FR-031)を確かめる。
-- ログインしていない人が読めるのは、役割が外れていない森びとの、公開した商品だけであること(下書き、非公開の商品、役割が外れた
-- 森びとの商品は読めない。FR-163、FR-311、FR-325、AUTH-039)、ログインした人にも、ほかの森びとの下書きと非公開の商品を返さないこと
-- (TST-036)、森びとが注文を受け付けられるかの答え(FR-011)、一覧の並び(今買える商品が先)と絞り込みを確かめる。
-- ログインしている人の求めは、立場を authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(46);

select ok(
  bool_and(
    has_function_privilege('anon', f, 'execute')
    and has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '購入者に見せる読み取りの関数は、anon と authenticated だけが呼べる'
)
from unnest(array[
  'public.producer_accepts_orders(uuid)',
  'public.product_list_public(uuid, boolean, uuid, integer, integer)'
]::regprocedure[]) f;

-- 用意: 会員 M(d1)、森びと P1(11。支払いの受け付けが有効)、森びと P2(21。支払いの受け付けが無効)、
-- 役割が外れた森びと PR(31。支払いの受け付けは有効のまま)。
delete from public.login_sessions;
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
  ('00000000-0000-0000-0000-0000000000d1', 'member@example.com'),
  ('00000000-0000-0000-0000-000000000011', 'p1@example.com'),
  ('00000000-0000-0000-0000-000000000021', 'p2@example.com'),
  ('00000000-0000-0000-0000-000000000031', 'removed@example.com');
insert into public.admins (id, auth_user_id, role, removed_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'owner', null);
insert into public.members (id, auth_user_id, terms_agreed_at, withdrawn_at) values
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1', now(), null),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', now(), null),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000021', now(), null),
  ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000031', now(), null);
insert into public.producer_invitations (id, email, invited_by_admin_id, accepted_at) values
  ('20000000-0000-0000-0000-000000000001', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000002', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000003', null, '00000000-0000-0000-0000-0000000000a2', now());
insert into public.producers (id, member_id, invitation_id, terms_agreed_at, removed_at) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000012',
   '20000000-0000-0000-0000-000000000001', now(), null),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000022',
   '20000000-0000-0000-0000-000000000002', now(), null),
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000032',
   '20000000-0000-0000-0000-000000000003', now(), null);
update public.producers set stripe_payments_enabled = true
where id in ('30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003');
insert into auth.sessions (id, user_id, aal) values
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'aal1'),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', 'aal2'),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', 'aal2'),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', null, now()),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', now(), now()),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', now(), now()),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', now(), now());

-- 商品を置く道具。名前で見分ける。公開した日時は、今から p_hours_ago 時間前にする。
create function pg_temp.add(
  p_producer integer, p_name text, p_status text, p_stopped boolean, p_stock integer, p_hours_ago integer
) returns void language sql as $$
  insert into public.products (
    producer_id, status, name, description, price, stock, tax_rate, max_quantity, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, delivery_days, accepts_buyer_returns, sales_stopped,
    license_confirmed_at, published_at, photo_paths
  )
  values (
    ('30000000-0000-0000-0000-00000000000' || p_producer)::uuid, p_status, p_name, '説明', 1000, p_stock, 'reduced', 2,
    'shipping', 'flat', 800, 3, false, p_stopped,
    case when p_status = 'draft' then null else now() end,
    case when p_status = 'draft' then null else now() - make_interval(hours => p_hours_ago) end,
    array[
      '30000000-0000-0000-0000-00000000000' || p_producer || '/40000000-0000-0000-0000-000000000001.jpg',
      '30000000-0000-0000-0000-00000000000' || p_producer || '/40000000-0000-0000-0000-000000000002.jpg'
    ]
  );
$$;
-- 名前の並びを返す道具。一覧の関数の結果と、表を読んだ結果を、名前で比べる。
create function pg_temp.listed(
  p_producer integer default null, p_only_available boolean default false, p_exclude text default null,
  p_limit integer default 100, p_offset integer default 0
) returns text language sql as $$
  select coalesce(string_agg(l.name, ',' order by l.position), '')
  from (
    select name, row_number() over () as position
    from public.product_list_public(
      ('30000000-0000-0000-0000-00000000000' || p_producer)::uuid, p_only_available,
      (select id from public.products where name = p_exclude), p_limit, p_offset
    )
  ) l;
$$;
create function pg_temp.readable() returns text language sql as $$
  select coalesce(string_agg(name, ',' order by name), '') from public.products;
$$;
grant execute on function pg_temp.listed(integer, boolean, text, integer, integer) to anon, authenticated;
grant execute on function pg_temp.readable() to anon, authenticated;

-- P1: A(買える。24時間前)、B(森びとが販売を止めた。2時間前)、C(在庫が0。3時間前)、D(下書き)、E(非公開)、F(買える。1時間前)。
-- P2: G(在庫はあるが、森びとの支払いの受け付けが無効。4時間前)、I(下書き)。PR: H(公開したまま、役割が外れた)。
select pg_temp.add(1, 'A', 'published', false, 5, 24);
select pg_temp.add(1, 'B', 'published', true, 5, 2);
select pg_temp.add(1, 'C', 'published', false, 0, 3);
select pg_temp.add(1, 'D', 'draft', false, 5, 0);
select pg_temp.add(1, 'E', 'archived', true, 5, 5);
select pg_temp.add(1, 'F', 'published', false, 5, 1);
select pg_temp.add(2, 'G', 'published', false, 5, 4);
select pg_temp.add(2, 'I', 'draft', false, 5, 0);
select pg_temp.add(3, 'H', 'published', false, 5, 6);
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000003';

-- 森びとが注文を受け付けられるか(FR-011)。
set local role anon;
select is(public.producer_accepts_orders('30000000-0000-0000-0000-000000000001'), true,
  '役割が外れておらず、支払いの受け付けが有効な森びとは、注文を受け付けられる');
select is(public.producer_accepts_orders('30000000-0000-0000-0000-000000000002'), false,
  '支払いの受け付けが無効な森びとは、注文を受け付けられない');
select is(public.producer_accepts_orders('30000000-0000-0000-0000-000000000003'), false,
  '役割が外れた森びとは、支払いの受け付けが有効でも、注文を受け付けられない');
select is(public.producer_accepts_orders(gen_random_uuid()), false, '記録にない森びとは、注文を受け付けられない');
select is(public.producer_accepts_orders(null), false, 'id が空のときは、注文を受け付けられない');
select throws_ok($$select * from public.producers$$, '42501', null,
  'ログインしていない人は、森びとの表を読めないままである');

-- ログインしていない人が読める商品(FR-031)。
select is(pg_temp.readable(), 'A,B,C,F,G',
  'ログインしていない人は、役割が外れていない森びとの公開した商品を読める(販売停止中と在庫切れを含む。FR-034)');
select is((select count(*)::integer from public.products where name = 'D'), 0, 'ログインしていない人は、下書きを読めない(FR-311)');
select is((select count(*)::integer from public.products where name = 'E'), 0, 'ログインしていない人は、非公開の商品を読めない(FR-325)');
select is((select count(*)::integer from public.products where name = 'H'), 0,
  'ログインしていない人は、役割が外れた森びとの商品を読めない(FR-163)');
select throws_ok($$update public.products set price = 1 where name = 'A'$$, '42501', null,
  'ログインしていない人は、商品を書き換えられない');
select throws_ok($$delete from public.products where name = 'A'$$, '42501', null, 'ログインしていない人は、商品を消せない');

-- 一覧(SCR-008)。今買える商品(F、A)が先で、同じ組の中は公開した日時の新しい順。
select is(pg_temp.listed(), 'F,A,B,C,G', '一覧は、今買える商品を先に、販売停止中と在庫切れの商品を後ろに並べる');
select is(
  (select array_agg(distinct total_count) from public.product_list_public(null, false, null, 2, 0)), array[5::bigint],
  '一覧の全体の件数は、読む件数を絞っても、条件に合う商品の全体である'
);
select is(pg_temp.listed(p_only_available => true), 'F,A', '今買える商品だけにすると、販売停止中、在庫切れ、注文を受け付けられない森びとの商品が外れる');
select is(
  (select array_agg(distinct total_count) from public.product_list_public(null, true, null, 100, 0)), array[2::bigint],
  '今買える商品だけにしたときの全体の件数は、今買える商品の数である'
);
select is(pg_temp.listed(p_producer => 1), 'F,A,B,C', '森びとを指定すると、その森びとの公開した商品だけになる');
select is(pg_temp.listed(p_producer => 2), 'G', '支払いの受け付けが無効な森びとの商品も、一覧に出る(TRN-042)');
select is(pg_temp.listed(p_producer => 3), '', '役割が外れた森びとを指定しても、商品は出ない(FR-163)');
select is(pg_temp.listed(p_producer => 1, p_only_available => true, p_exclude => 'F'), 'A',
  '商品を除くと、その商品は出ない(商品ページの下の、同じ森びとの今買える商品)');
select is(pg_temp.listed(p_limit => 2, p_offset => 2), 'B,C', '読み飛ばす件数と読む件数で、続きのページを読める');
select is(pg_temp.listed(p_limit => 0), 'F', '読む件数が1より小さいときは、1件を読む');
select is(pg_temp.listed(p_limit => null, p_offset => null), 'F', '読む件数と読み飛ばす件数が空のときは、最初の1件を読む');
select is(pg_temp.listed(p_offset => -3), 'F,A,B,C,G', '読み飛ばす件数が負のときは、最初から読む');
select is(pg_temp.listed(p_offset => 5), '', '読み飛ばす件数が全体に届くと、行がない');
select is(
  (select row(photo_path, producer_accepts_orders, sales_stopped, stock, shipping_fee_type, flat_shipping_fee)::text
   from public.product_list_public(null, false, null, 100, 0) where name = 'B'),
  '(30000000-0000-0000-0000-000000000001/40000000-0000-0000-0000-000000000001.jpg,t,t,5,flat,800)',
  '一覧の行は、1枚目の写真、森びとが注文を受け付けられるか、販売を止めているか、在庫、送料の決め方を持つ'
);
select is(
  (select producer_accepts_orders from public.product_list_public(null, false, null, 100, 0) where name = 'G'), false,
  '支払いの受け付けが無効な森びとの商品は、注文を受け付けられないと返す'
);

-- 生産者でない会員。
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is(pg_temp.readable(), 'A,B,C,F,G', '会員が読める商品は、ログインしていない人と同じである');
select is(pg_temp.listed(), 'F,A,B,C,G', '会員が読む一覧は、ログインしていない人と同じである');

-- 森びと P1。自分の下書きと非公開の商品は読めるが、ほかの森びとの下書きは読めない(TST-036)。一覧には、自分の下書きと非公開の商品も出ない。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.readable(), 'A,B,C,D,E,F,G', '森びとは、自分の商品のすべてと、ほかの森びとの公開した商品を読める');
select is((select count(*)::integer from public.products where name = 'I'), 0, '森びとは、ほかの森びとの下書きを読めない(TST-036)');
select is(pg_temp.listed(), 'F,A,B,C,G', '森びとが読む一覧にも、自分の下書きと非公開の商品は出ない');
select is(pg_temp.listed(p_producer => 1), 'F,A,B,C', '森びとが自分を指定した一覧にも、自分の下書きと非公開の商品は出ない');

-- 役割が外れた森びと PR。自分の商品も読めない。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000031", "session_id": "10000000-0000-0000-0000-000000000031", "role": "authenticated", "aal": "aal2"}';
select is(pg_temp.readable(), 'A,B,C,F,G', '役割が外れた森びとが読める商品は、ログインしていない人と同じで、自分の商品は読めない');

-- 状態が変わると、読み取りも変わる。
reset role;
update public.products set stock = 0 where name = 'F';
update public.products set sales_stopped = false where name = 'B';
set local role anon;
select is(pg_temp.listed(), 'B,A,F,C,G', '在庫が0になった商品は後ろに、販売を再開した商品は前に移る');
reset role;
update public.producers set stripe_payments_enabled = true where id = '30000000-0000-0000-0000-000000000002';
set local role anon;
select is(pg_temp.listed(), 'B,G,A,F,C', '森びとの支払いの受け付けが有効になると、その森びとの商品は、今買える商品の組に入る');
reset role;
update public.producers set stripe_payments_enabled = false where id = '30000000-0000-0000-0000-000000000001';
set local role anon;
select is(pg_temp.listed(), 'G,F,B,C,A', '森びとの支払いの受け付けが無効になると、その森びとの商品は、すべて後ろに移る');
select is(pg_temp.listed(p_producer => 1, p_only_available => true), '', '注文を受け付けられない森びとには、今買える商品がない');
reset role;
update public.products set status = 'archived', sales_stopped = true where name = 'A';
set local role anon;
select is(pg_temp.readable(), 'B,C,F,G', '非公開にした商品は、ログインしていない人から読めなくなる(TRN-064)');
select is(pg_temp.listed(), 'G,F,B,C', '非公開にした商品は、一覧から外れる');
reset role;
update public.products set status = 'published' where name = 'A';
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000001';
set local role anon;
select is(pg_temp.readable(), 'G', '役割が外れると、その森びとの商品は、ログインしていない人から読めなくなる(TRN-045)');
select is(pg_temp.listed(), 'G', '役割が外れると、その森びとの商品は、一覧から外れる');
select is(public.producer_accepts_orders('30000000-0000-0000-0000-000000000001'), false,
  '役割が外れると、注文を受け付けられなくなる');
reset role;
update public.products set status = 'published', license_confirmed_at = now(), published_at = now() where name = 'D';
set local role anon;
select is((select count(*)::integer from public.products where name = 'D'), 0,
  '役割が外れた森びとの商品は、公開の状態でも読めない');

-- 読む件数の上限。
reset role;
select pg_temp.add(2, 'Z' || n, 'published', false, 5, 10) from generate_series(1, 101) n;
set local role anon;
select is(
  (select count(*)::integer from public.product_list_public(null, false, null, 1000, 0)), 100,
  '読む件数が100を超えるときは、100件を読む'
);

select * from finish();
rollback;
