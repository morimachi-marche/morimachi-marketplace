-- 商品(Issue #398。ENT-009)を確かめる。
-- 森びとが自分の商品だけを読み書きでき、ほかの森びとの商品を読めず変えられないこと(AUTH-039、AUTH-040、TST-036)、
-- 送料の決め方と受け渡しの方法に合わない値を持てないこと(ENT-009)、下書きは必須の項目が空でも保存でき、公開は出品の条件(FR-036)と
-- 販売に必要な許可の確認を満たすときだけできること(TRN-046)、販売を止めて再開できること(FR-033)、販売を止めた商品に一言を添えられること(FR-326)、コピーで同じ内容の下書きを作れることを確かめる。
-- ログインしている人の求めは、立場を authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(228);

-- 表、関数の権限(AUTH-039〜AUTH-041、TST-036)。
select ok(
  has_table_privilege('authenticated', 'public.products', 'select')
  and has_table_privilege('anon', 'public.products', 'select')
  and not has_table_privilege('anon', 'public.products', 'insert, update, delete')
  and not has_table_privilege('authenticated', 'public.products', 'insert, update, delete')
  and not has_table_privilege('service_role', 'public.products', 'select, insert, update, delete'),
  '商品の表は、anon と authenticated が読めるだけで、どの立場も直接は書けない'
);
select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '商品の書き込みの関数は、authenticated だけが呼べる'
)
from unnest(array[
  'public.product_save(boolean, boolean, boolean, uuid, integer, text, text, integer, integer, text, text, smallint, text, text, integer, smallint, boolean, smallint, smallint, time, text, smallint, boolean, text, text, text[], smallint, integer)',
  'public.product_publish(uuid, boolean)',
  'public.product_set_sales_stopped(uuid, boolean, text)',
  'public.product_set_sales_stop_note(uuid, text)',
  'public.product_copy(uuid)',
  'public.product_archive(uuid)',
  'public.product_unarchive(uuid)',
  'public.product_delete_draft(uuid)'
]::regprocedure[]) f;
select hasnt_function('public', 'product_set_sales_stopped', array['uuid', 'boolean'],
  '一言のない、前の販売の停止の関数は残っていない(一言を書かずに止める口を残さない)');
select ok(
  not has_function_privilege('anon', 'private.product_producer_can_publish(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.product_producer_can_publish(uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.product_producer_can_publish(uuid)', 'execute'),
  '新しく公開できるかを返す関数は、どの立場も直接は呼べない(公開の関数の中だけで使う)'
);
select policies_are(
  'public', 'products', array['products_select_admin', 'products_select_own', 'products_select_public'],
  '商品の表の行ごとの決まりは、森びとが自分の商品を読むもの、公開した商品をだれでも読むもの、管理者が公開したことのある商品を読むものだけである'
);

-- 用意: 会員 M(d1。生産者でない)、森びと P1(11。2段階目を終えた 11、ログインの途中 12)、森びと P2(21)、
-- 役割が外れた森びと PR(31。会員は退会していない)、オーナー O(a1)。
delete from public.products;
delete from public.login_sessions;
delete from public.producer_fee_rate_changes;
delete from public.producer_stripe_notices;
delete from public.sent_notifications;
delete from public.second_factor_removals;
delete from public.expiring_links;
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
insert into auth.sessions (id, user_id, aal) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'aal1'),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', 'aal2'),
  ('10000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', 'aal1'),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', 'aal2'),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', null, now()),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', now(), now()),
  ('10000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', null, now()),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', now(), now()),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', now(), now());
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000003';

-- 写真のファイル(Issue #413)。森びと P1 と P2 の、1番から9番までを、送ったばかりの写真として置く。
create function pg_temp.photo(p_producer integer, p_number integer) returns text language sql immutable as $$
  select '30000000-0000-0000-0000-00000000000' || p_producer || '/40000000-0000-0000-0000-00000000000' || p_number || '.jpg';
$$;
grant execute on function pg_temp.photo(integer, integer) to authenticated;
insert into storage.objects (bucket_id, name)
select 'product-photos', pg_temp.photo(producer, number)
from generate_series(1, 2) producer, generate_series(1, 9) number;

-- 保存の関数を、項目の名前で呼ぶための道具。p に入っていない項目は空(真偽の値は false)で渡す。
-- 版の番号を渡さないときは、今の版の番号を渡す(画面を開いた直後に保存したときと同じ)。
create function pg_temp.save(p_id uuid, p jsonb, p_version integer default null)
returns public.product_save_result
language sql
as $$
  select public.product_save(
    p_no_hokkaido_okinawa => coalesce((p ->> 'no_hokkaido_okinawa')::boolean, false),
    p_accepts_delivery_date => coalesce((p ->> 'accepts_delivery_date')::boolean, false),
    p_order_answer_required => coalesce((p ->> 'order_answer_required')::boolean, false),
    p_product_id => p_id,
    p_expected_version => coalesce(p_version, (select version from public.products where id = p_id)),
    p_name => p ->> 'name', p_description => p ->> 'description', p_price => (p ->> 'price')::integer,
    p_stock => (p ->> 'stock')::integer, p_labeling => p ->> 'labeling', p_tax_rate => p ->> 'tax_rate',
    p_max_quantity => (p ->> 'max_quantity')::smallint, p_fulfillment_method => p ->> 'fulfillment_method',
    p_shipping_fee_type => p ->> 'shipping_fee_type', p_flat_shipping_fee => (p ->> 'flat_shipping_fee')::integer,
    p_regional_size => (p ->> 'regional_size')::smallint, p_regional_cool => (p ->> 'regional_cool')::boolean,
    p_delivery_days => (p ->> 'delivery_days')::smallint, p_preparation_days => (p ->> 'preparation_days')::smallint,
    p_same_day_order_deadline => (p ->> 'same_day_order_deadline')::time, p_pickup_place => p ->> 'pickup_place',
    p_cancellation_fee_percent => (p ->> 'cancellation_fee_percent')::smallint,
    p_accepts_buyer_returns => (p ->> 'accepts_buyer_returns')::boolean, p_order_question => p ->> 'order_question',
    p_unit_label => coalesce(p ->> 'unit_label', '個'),
    p_free_shipping_min_quantity => (p ->> 'free_shipping_min_quantity')::smallint,
    p_return_fee => (p ->> 'return_fee')::integer,
    -- 写真は、番号の並び(photos)で渡し、今の森びとの写真の場所に直す。場所をそのまま渡すときは photo_paths を使う。
    p_photo_paths => array(select jsonb_array_elements_text(p -> 'photo_paths')) || array(
      select private.producer_current_producer_id() || '/40000000-0000-0000-0000-00000000000' || number || '.jpg'
      from jsonb_array_elements_text(p -> 'photos') with ordinality as photo (number, position)
      order by position
    )
  );
$$;
grant execute on function pg_temp.save(uuid, jsonb, integer) to anon, authenticated;

-- 公開の条件を満たす、発送する商品と、店で受け取る商品の値。発送する商品は、数量の上限を持たない(上限がなくても公開できる。FR-036)。
create function pg_temp.shipping() returns jsonb language sql as $$
  select '{"name": "りんご 5kg", "description": "朝どりのりんごです。", "price": 3000, "stock": 10,
           "tax_rate": "reduced", "fulfillment_method": "shipping", "shipping_fee_type": "flat",
           "flat_shipping_fee": 800, "delivery_days": 3, "accepts_buyer_returns": false, "photos": [1, 2]}'::jsonb;
$$;
create function pg_temp.pickup() returns jsonb language sql as $$
  select '{"name": "おにぎりの詰め合わせ", "description": "注文を受けてから握ります。", "price": 300, "stock": 20,
           "tax_rate": "reduced", "max_quantity": 10, "fulfillment_method": "pickup", "accepts_delivery_date": true,
           "preparation_days": 0, "same_day_order_deadline": "15:00", "pickup_place": "森町森1-1 おにぎり屋",
           "cancellation_fee_percent": 20, "accepts_buyer_returns": false,
           "order_question": "種類と数を書いてください", "order_answer_required": true, "photos": [3]}'::jsonb;
$$;
grant execute on function pg_temp.shipping() to authenticated;
grant execute on function pg_temp.pickup() to authenticated;

-- 合わない値は、表の決まりで持てない(ENT-009)。下書きでも同じである。
create function pg_temp.insert_p2(p jsonb, p_status text default 'draft') returns void language sql as $$
  insert into public.products (
    producer_id, status, name, description, price, stock, tax_rate, max_quantity, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days,
    accepts_delivery_date, preparation_days, same_day_order_deadline, pickup_place, cancellation_fee_percent,
    accepts_buyer_returns, order_question, order_answer_required, sales_stopped, license_confirmed_at, published_at,
    photo_paths, free_shipping_min_quantity, return_fee
  )
  values (
    '30000000-0000-0000-0000-000000000002', p_status, p ->> 'name', p ->> 'description', (p ->> 'price')::integer,
    (p ->> 'stock')::integer, p ->> 'tax_rate', (p ->> 'max_quantity')::smallint, p ->> 'fulfillment_method',
    p ->> 'shipping_fee_type', (p ->> 'flat_shipping_fee')::integer, (p ->> 'regional_size')::smallint,
    (p ->> 'regional_cool')::boolean, coalesce((p ->> 'no_hokkaido_okinawa')::boolean, false),
    (p ->> 'delivery_days')::smallint, coalesce((p ->> 'accepts_delivery_date')::boolean, false),
    (p ->> 'preparation_days')::smallint, (p ->> 'same_day_order_deadline')::time, p ->> 'pickup_place',
    (p ->> 'cancellation_fee_percent')::smallint, (p ->> 'accepts_buyer_returns')::boolean, p ->> 'order_question',
    coalesce((p ->> 'order_answer_required')::boolean, false), coalesce((p ->> 'sales_stopped')::boolean, false),
    case when p_status <> 'draft' then now() end, case when p_status <> 'draft' then now() end,
    array(select pg_temp.photo(2, number::integer) from jsonb_array_elements_text(p -> 'photos') number),
    (p ->> 'free_shipping_min_quantity')::smallint, (p ->> 'return_fee')::integer
  );
$$;

select throws_ok($$select pg_temp.insert_p2('{"shipping_fee_type": "free", "flat_shipping_fee": 500}')$$,
  '23514', null, '全国一律でない商品は、送料の額を持てない');
select throws_ok($$select pg_temp.insert_p2('{"shipping_fee_type": "flat", "regional_size": 60}')$$,
  '23514', null, '地域別でない商品は、サイズを持てない');
select throws_ok($$select pg_temp.insert_p2('{"shipping_fee_type": "regional", "regional_size": 140, "regional_cool": true}')$$,
  '23514', null, 'クール宅急便は、140以上のサイズを持てない(FR-024)');
select throws_ok($$select pg_temp.insert_p2('{"shipping_fee_type": "regional", "no_hokkaido_okinawa": true}')$$,
  '23514', null, '地域別の商品は、「北海道と沖縄には送らない」を選べない(FR-284)');
select throws_ok(
  $$select pg_temp.insert_p2('{"shipping_fee_type": "flat", "flat_shipping_fee": 800, "free_shipping_min_quantity": 1}')$$,
  '23514', null, '送料無料になる数は、2から(1個の注文は、まとめて買う注文でない。FR-346)');
select throws_ok($$select pg_temp.insert_p2('{"shipping_fee_type": "free", "free_shipping_min_quantity": 3}')$$,
  '23514', null, '送料無料の商品は、送料無料になる数を持てない(FR-346)');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "pickup", "accepts_delivery_date": true, "free_shipping_min_quantity": 3}')$$,
  '23514', null, '店で受け取る商品は、送料無料になる数を持てない(FR-346)');
select throws_ok(
  $$select pg_temp.insert_p2('{"shipping_fee_type": "regional", "max_quantity": 2, "free_shipping_min_quantity": 3}')$$,
  '23514', null, '送料無料になる数は、数量の上限より大きくできない(その数を買えないため。FR-346)');
select lives_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "shipping", "shipping_fee_type": "free", "accepts_buyer_returns": true, "price": 3000, "return_fee": 3000}')$$,
  '返品を受ける、送料無料の商品は、価格までの返品の手数料を持てる(FR-347)');
select lives_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "shipping", "shipping_fee_type": "regional", "free_shipping_min_quantity": 2, "accepts_buyer_returns": true, "return_fee": 0}')$$,
  '送料無料になる数を入れた商品は、返品の手数料を持てる(0円も。価格のない下書きでも)');
-- 上の2つの商品は、あとの確かめ(ほかの森びとの商品)に混ざらないよう、消しておく。
delete from public.products where producer_id = '30000000-0000-0000-0000-000000000002' and return_fee is not null;
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "shipping", "shipping_fee_type": "free", "accepts_buyer_returns": true, "price": 3000, "return_fee": 3001}')$$,
  '23514', null, '返品の手数料は、価格より大きくできない(FR-347)');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "shipping", "shipping_fee_type": "free", "accepts_buyer_returns": true, "return_fee": -1}')$$,
  '23514', null, '返品の手数料は、0円より小さくできない');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "shipping", "shipping_fee_type": "free", "accepts_buyer_returns": false, "return_fee": 800}')$$,
  '23514', null, '返品を受けない商品は、返品の手数料を持てない');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "shipping", "shipping_fee_type": "free", "return_fee": 800}')$$,
  '23514', null, '返品を受けるかを選んでいない商品は、返品の手数料を持てない');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "shipping", "shipping_fee_type": "flat", "flat_shipping_fee": 800, "accepts_buyer_returns": true, "return_fee": 800}')$$,
  '23514', null, '送料をもらう商品(送料無料になる数がない)は、返品の手数料を持てない(もらった送料を返さないため)');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "pickup", "accepts_delivery_date": true, "accepts_buyer_returns": true, "return_fee": 100}')$$,
  '23514', null, '店で受け取る商品は、返品の手数料を持てない');
select throws_ok(
  $$select pg_temp.insert_p2('{"shipping_fee_type": "free", "accepts_buyer_returns": true, "return_fee": 800}')$$,
  '23514', null, '受け渡しの方法がない商品は、返品の手数料を持てない');
select throws_ok($$select pg_temp.insert_p2('{"no_hokkaido_okinawa": true}')$$,
  '23514', null, '送料の決め方がない商品は、「北海道と沖縄には送らない」を選べない');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "pickup", "accepts_delivery_date": true, "shipping_fee_type": "free"}')$$,
  '23514', null, '店で受け取る商品は、送料の決め方を持てない');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "pickup", "accepts_delivery_date": true, "delivery_days": 3}')$$,
  '23514', null, '店で受け取る商品は、引渡時期を持てない');
select throws_ok($$select pg_temp.insert_p2('{"fulfillment_method": "pickup"}')$$,
  '23514', null, '店で受け取る商品は、日時の指定を必ず受ける');
select throws_ok($$select pg_temp.insert_p2('{"fulfillment_method": "shipping", "pickup_place": "森町"}')$$,
  '23514', null, '発送する商品は、受け取る場所を持てない');
select throws_ok($$select pg_temp.insert_p2('{"fulfillment_method": "shipping", "cancellation_fee_percent": 20}')$$,
  '23514', null, '発送する商品は、キャンセル料の率を持てない');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "shipping", "accepts_delivery_date": true, "preparation_days": 0}')$$,
  '23514', null, '発送する商品は、準備の日数を0日にできない');
select throws_ok($$select pg_temp.insert_p2('{"preparation_days": 3}')$$,
  '23514', null, '日時の指定を受けない商品は、準備の日数を持てない');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "pickup", "accepts_delivery_date": true, "preparation_days": 28}')$$,
  '23514', null, '準備の日数は、27日まで(選べる日の終わりは、注文の日の28日後)');
select throws_ok(
  $$select pg_temp.insert_p2('{"fulfillment_method": "pickup", "accepts_delivery_date": true, "preparation_days": 1, "same_day_order_deadline": "15:00"}')$$,
  '23514', null, '準備の日数が0日でない商品は、当日の注文の締め切りの時刻を持てない');
select throws_ok($$select pg_temp.insert_p2('{"order_answer_required": true}')$$,
  '23514', null, '注文のときの質問がない商品は、答えを必須にできない');
select throws_ok($$select pg_temp.insert_p2('{"sales_stopped": true}')$$,
  '23514', null, '下書きは、販売を止めた状態にできない');
select throws_ok($$select pg_temp.insert_p2(pg_temp.shipping() || '{"sales_stopped": true}', 'hidden')$$,
  '23514', null, '商品の状態は、下書き、公開、非公開のどれかである');
select throws_ok($$select pg_temp.insert_p2('{"fulfillment_method": "pickup", "accepts_delivery_date": true, "cancellation_fee_percent": 101}')$$,
  '23514', null, 'キャンセル料の率は、100%まで');
select throws_ok($$select pg_temp.insert_p2('{"price": 49}')$$,
  '23514', null, '価格は、50円から(Stripe が日本円で受け付ける最小の額)');
select throws_ok($$select pg_temp.insert_p2(pg_temp.shipping() - 'name', 'published')$$,
  '23514', null, '公開した商品は、商品の名前がないと持てない(FR-036)');
select throws_ok($$select pg_temp.insert_p2(pg_temp.shipping() - 'delivery_days', 'published')$$,
  '23514', null, '公開した発送する商品は、引渡時期がないと持てない(FR-280)');
select throws_ok($$select pg_temp.insert_p2(pg_temp.shipping() - 'flat_shipping_fee', 'published')$$,
  '23514', null, '公開した全国一律の商品は、送料の額がないと持てない');
select throws_ok(
  $$select pg_temp.insert_p2(pg_temp.shipping() || '{"accepts_delivery_date": true}', 'published')$$,
  '23514', null, '公開した、日時の指定を受ける発送する商品は、準備の日数がないと持てない');
select throws_ok($$select pg_temp.insert_p2(pg_temp.pickup() - 'pickup_place', 'published')$$,
  '23514', null, '公開した店で受け取る商品は、受け取る場所がないと持てない');
select throws_ok($$select pg_temp.insert_p2(pg_temp.pickup() - 'cancellation_fee_percent', 'published')$$,
  '23514', null, '公開した店で受け取る商品は、キャンセル料の率がないと持てない');
select throws_ok($$select pg_temp.insert_p2(pg_temp.pickup() - 'same_day_order_deadline', 'published')$$,
  '23514', null, '公開した、準備の日数が0日の商品は、当日の注文の締め切りの時刻がないと持てない');
select throws_ok($$select pg_temp.insert_p2(pg_temp.pickup() - 'accepts_buyer_returns', 'published')$$,
  '23514', null, '公開した商品は、購入者の都合の返品を受けるかがないと持てない');
select lives_ok($$select pg_temp.insert_p2(pg_temp.shipping(), 'published')$$,
  '公開の条件を満たす発送する商品は、公開した状態で持てる');
select lives_ok($$select pg_temp.insert_p2(pg_temp.pickup(), 'published')$$,
  '公開の条件を満たす店で受け取る商品は、公開した状態で持てる');

-- ログインしていない人。
set local role anon;
select is((select count(*)::integer from public.products), 2,
  'ログインしていない人が読めるのは、公開した商品だけである(細かい条件は products_public.test.sql で確かめる)');
select throws_ok($$select public.product_publish(gen_random_uuid(), true)$$, '42501', null,
  'ログインしていない人は、商品の書き込みの関数を呼べない');

-- 生産者でない会員と、ログインの途中の森びと。
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is((pg_temp.save(null, pg_temp.shipping())).status, 'not_producer', '生産者でない会員は、商品を保存できない');
select is(
  (select count(*)::integer from public.products), 2, '生産者でない会員が読めるのは、公開した商品だけである'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000012", "role": "authenticated", "aal": "aal1"}';
select is((pg_temp.save(null, pg_temp.shipping())).status, 'not_producer',
  '2段階目を終えていない森びとは、商品を保存できない(AUTH-013)');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000031", "session_id": "10000000-0000-0000-0000-000000000031", "role": "authenticated", "aal": "aal2"}';
select is((pg_temp.save(null, pg_temp.shipping())).status, 'not_producer', '役割が外れた森びとは、商品を保存できない');

-- 森びと P1。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.products), 2,
  '森びとが読めるほかの森びとの商品は、公開したものだけである'
);
select throws_ok(
  $$insert into public.products (producer_id) values ('30000000-0000-0000-0000-000000000001')$$,
  '42501', null, '森びとは、商品の表に直接は書けない'
);

create temporary table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into ids select 'empty', (pg_temp.save(null, '{}')).product_id;
select isnt((select id from ids where name = 'empty'), null, '下書きは、項目がすべて空でも保存できる');
select is((select version from public.products where id = (select id from ids where name = 'empty')), 1,
  '新しい下書きの版の番号は、1である');
select is((pg_temp.save((select id from ids where name = 'empty'), '{"fulfillment_method": "shipping"}')).status,
  'saved', '下書きは、受け渡しの方法を選んで保存できる');
select is(
  (pg_temp.save((select id from ids where name = 'empty'),
    '{"fulfillment_method": "pickup", "accepts_delivery_date": true}')).status,
  'saved', '下書きは、受け渡しの方法を変えられる(変えられないのは、公開した商品だけ)'
);
select is((select status from public.products where id = (select id from ids where name = 'empty')), 'draft',
  '保存した商品は、下書きである');
select is((pg_temp.save(null, '{"price": 10}')).status, 'invalid', '決まりに合わない値は、下書きでも保存しない');
select is(
  (public.product_save(p_no_hokkaido_okinawa => null, p_accepts_delivery_date => false,
    p_order_answer_required => false)).status,
  'invalid', '真偽の値を空で渡すと、保存しない'
);
select is(
  (select count(*)::integer from public.products where producer_id = '30000000-0000-0000-0000-000000000001'), 1,
  '保存しなかったときは、商品を作らない'
);

insert into ids select 'ship', (pg_temp.save(null, pg_temp.shipping() - 'name')).product_id;
insert into ids select 'pick', (pg_temp.save(null, pg_temp.pickup() - 'same_day_order_deadline')).product_id;

-- 公開(出品。FR-036、TRN-046)。
select is(public.product_publish((select id from ids where name = 'ship'), false), 'license_not_confirmed',
  '販売に必要な許可を確かめたチェックがないと、公開できない');
select is(public.product_publish((select id from ids where name = 'ship'), true), 'legal_notice_missing',
  '特定商取引法に基づく表記がない森びとは、公開できない(FR-012)');
reset role;
update public.producer_profiles
set seller_type = 'individual', seller_name = '森びと1', postal_code = '4370201', prefecture_code = 22,
    address_line = '周智郡森町森1-1', phone = '0538000000'
where producer_id = '30000000-0000-0000-0000-000000000001';
set local role authenticated;
select is(public.product_publish((select id from ids where name = 'ship'), true), 'shipping_origin_missing',
  '発送元の都道府県がない森びとは、発送する商品を公開できない(FR-028)');
select is(public.product_publish((select id from ids where name = 'pick'), true), 'incomplete',
  '準備の日数が0日で、当日の注文の締め切りの時刻がない商品は、公開できない');
select is((pg_temp.save((select id from ids where name = 'pick'), pg_temp.pickup())).status, 'saved',
  '下書きを直して保存できる');
select is(public.product_publish((select id from ids where name = 'pick'), true), 'published',
  '発送元の都道府県がない森びとも、店で受け取る商品は公開できる');
select is((select version from public.products where id = (select id from ids where name = 'pick')), 2,
  '公開しても、版の番号は変わらない(保存で1から2になったまま)');
select is(
  (pg_temp.save((select id from ids where name = 'pick'), pg_temp.shipping())).status, 'fulfillment_locked',
  '公開した商品は、受け渡しの方法を変えられない(発送元の都道府県のない発送する商品を公開させない)'
);
select is((select fulfillment_method from public.products where id = (select id from ids where name = 'pick')),
  'pickup', '受け渡しの方法を変えられなかった商品は、前のまま');
select ok(
  (select status = 'published' and license_confirmed_at is not null and published_at is not null
   from public.products where id = (select id from ids where name = 'pick')),
  '公開すると、販売に必要な許可を確かめた日時と、公開した日時を記録する'
);
select is(public.product_publish((select id from ids where name = 'pick'), true), 'not_draft',
  '公開した商品は、もう一度公開できない');

reset role;
update public.producer_profiles set shipping_prefecture_code = 22
where producer_id = '30000000-0000-0000-0000-000000000001';
set local role authenticated;
select is(public.product_publish((select id from ids where name = 'ship'), true), 'incomplete',
  '商品の名前がない商品は、公開できない');
select is((select status from public.products where id = (select id from ids where name = 'ship')), 'draft',
  '公開できなかった商品は、下書きのまま');
select is((pg_temp.save((select id from ids where name = 'ship'), pg_temp.shipping())).status, 'saved',
  '足りない項目を入れて保存できる');
select is(public.product_publish((select id from ids where name = 'ship'), true), 'published',
  '出品の条件をすべて満たすと、公開できる');

-- 停止されている森びとは、新しく公開できない(FR-018)。停止の確かめは、停止の操作を作る作業で足すため、ここでは関数を一時的に置き換える。
reset role;
create or replace function private.product_producer_can_publish(p_producer_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$ select false; $$;
set local role authenticated;
select is(public.product_publish((select id from ids where name = 'empty'), true), 'cannot_publish',
  '新しく公開できない森びとは、公開できない');

-- 公開した商品を直す。
select is((pg_temp.save((select id from ids where name = 'ship'), pg_temp.shipping() - 'name')).status, 'invalid',
  '公開した商品は、公開の条件を外す値では保存しない');
select is((select name from public.products where id = (select id from ids where name = 'ship')), 'りんご 5kg',
  '保存しなかったときは、前の値のまま');
select is(
  (pg_temp.save((select id from ids where name = 'ship'), pg_temp.shipping() || '{"price": 3200}')).status, 'saved',
  '公開した商品も、公開の条件を満たす値で直せる(停止されている森びとも、すでにある商品は直せる)'
);

-- 販売の停止と再開(FR-033)。
select is(public.product_set_sales_stopped((select id from ids where name = 'empty'), true), 'not_published',
  '下書きは、販売を止められない');
select is(public.product_set_sales_stopped((select id from ids where name = 'ship'), true), 'saved',
  '公開した商品の販売を止められる');
select is((select sales_stopped from public.products where id = (select id from ids where name = 'ship')), true,
  '販売を止めた商品は、販売停止中になる');
select is(public.product_set_sales_stopped((select id from ids where name = 'ship'), false), 'saved',
  '販売を再開できる');
select is((select version from public.products where id = (select id from ids where name = 'ship')), 3,
  '販売の停止と再開では、版の番号は変わらない(保存した2回で3になったまま)');

-- 版の番号(楽観的ロック)。画面を開いたあとに変わった商品は、保存しない。
select is(
  (pg_temp.save((select id from ids where name = 'ship'), pg_temp.shipping() || '{"stock": 1}', 2)).status,
  'conflict', '画面を開いたときの版の番号が今と違うときは、保存しない'
);
select is((select stock from public.products where id = (select id from ids where name = 'ship')), 10,
  '保存しなかったときは、在庫の数を、開いたときの値で上書きしない');
select is(
  (public.product_save(p_no_hokkaido_okinawa => false, p_accepts_delivery_date => false,
    p_order_answer_required => false, p_product_id => (select id from ids where name = 'ship'))).status,
  'conflict', '直すときに版の番号を渡さないと、保存しない'
);
select row_eq(
  $$select (s).status, (s).version from (select pg_temp.save((select id from ids where name = 'ship'), pg_temp.shipping()) s) x$$,
  row('saved'::text, 4),
  '今の版の番号で保存すると、版の番号を1つ上げて返す'
);
select is((select sales_stopped from public.products where id = (select id from ids where name = 'ship')), false,
  '再開した商品は、販売停止中でなくなる');

-- コピー。
insert into ids select 'copy', (public.product_copy((select id from ids where name = 'pick'))).product_id;
select is((select version from public.products where id = (select id from ids where name = 'copy')), 1,
  'コピーの版の番号は、1から始まる');
select row_eq(
  $$select status, name, price, pickup_place, preparation_days, same_day_order_deadline, cancellation_fee_percent,
           order_answer_required, license_confirmed_at, published_at, sales_stopped
    from public.products where id = (select id from ids where name = 'copy')$$,
  row('draft'::text, 'おにぎりの詰め合わせ'::text, 300, '森町森1-1 おにぎり屋'::text, 0::smallint, '15:00'::time,
      20::smallint, true, null::timestamptz, null::timestamptz, false),
  'コピーは、同じ内容の下書きで、販売に必要な許可を確かめた日時は引き継がない'
);

-- 非公開(FR-324)。森びとが、公開した商品を非公開にし、非公開のまま保存し、公開に戻す。状態の値は archived である。
-- 非公開にしても、販売を止めたかどうかは変わらず、公開に戻すと、非公開にする前の状態に戻る。
select is(public.product_archive((select id from ids where name = 'empty')), 'not_published',
  '下書きは、非公開にできない(削除する)');
select is(public.product_archive((select id from ids where name = 'ship')), 'archived',
  '公開した商品を非公開にできる');
select row_eq(
  $$select status, sales_stopped, version from public.products where id = (select id from ids where name = 'ship')$$,
  row('archived'::text, false, 4),
  '販売中の商品を非公開にしても、販売を止めた状態にはならない。版の番号は変わらない(保存で4になったまま)'
);
select is(public.product_archive((select id from ids where name = 'ship')), 'not_published',
  '非公開の商品は、もう一度非公開にできない');
select is(public.product_set_sales_stopped((select id from ids where name = 'ship'), true), 'not_published',
  '非公開の商品は、販売を止められない');
select is(public.product_set_sales_stopped((select id from ids where name = 'ship'), false), 'not_published',
  '非公開の商品は、販売を再開する操作の対象でない');
select is((pg_temp.save((select id from ids where name = 'ship'), pg_temp.shipping() || '{"price": 100}')).status,
  'saved', '非公開の商品を、非公開のまま保存できる');
select row_eq(
  $$select status, price, sales_stopped, version from public.products where id = (select id from ids where name = 'ship')$$,
  row('archived'::text, 100, false, 5),
  '保存した非公開の商品は、非公開のままで、値が変わり、版の番号が上がる'
);
select is((pg_temp.save((select id from ids where name = 'ship'), pg_temp.shipping(), 4)).status,
  'conflict', '非公開の商品も、画面を開いたときの版の番号が今と違うときは、保存しない');
select is((pg_temp.save((select id from ids where name = 'ship'), pg_temp.shipping() - 'name')).status,
  'invalid', '非公開の商品は、出品の条件を満たさない値では保存できない(公開に戻した商品が、条件を欠かないようにする)');
select is((pg_temp.save((select id from ids where name = 'ship'), pg_temp.pickup())).status,
  'fulfillment_locked', '非公開の商品は、受け渡しの方法を変えられない(公開した商品と同じ)');
select row_eq(
  $$select name, price, fulfillment_method, version from public.products where id = (select id from ids where name = 'ship')$$,
  row('りんご 5kg'::text, 100, 'shipping'::text, 5),
  '保存しなかった非公開の商品は、前の値のまま'
);
select is((pg_temp.save((select id from ids where name = 'ship'), pg_temp.shipping())).status,
  'saved', '非公開の商品を、もとの値に保存し直せる');
select is(public.product_publish((select id from ids where name = 'ship'), true), 'not_draft',
  '非公開の商品は、下書きを公開する関数では公開に戻せない');
select is(public.product_delete_draft((select id from ids where name = 'ship')), 'not_draft',
  '非公開の商品は、削除できない');
insert into ids select 'ship-copy', (public.product_copy((select id from ids where name = 'ship'))).product_id;
select row_eq(
  $$select status, sales_stopped, name from public.products where id = (select id from ids where name = 'ship-copy')$$,
  row('draft'::text, false, 'りんご 5kg'::text),
  '非公開の商品をコピーすると、同じ内容の下書きができる'
);
select is(public.product_unarchive((select id from ids where name = 'pick')), 'not_archived',
  '公開した商品は、公開に戻す操作の対象でない');
select is(public.product_unarchive((select id from ids where name = 'empty')), 'not_archived',
  '下書きは、公開に戻す操作の対象でない');
select is(public.product_unarchive((select id from ids where name = 'ship')), 'restored',
  '非公開の商品を、公開に戻せる');
select row_eq(
  $$select status, sales_stopped, version from public.products where id = (select id from ids where name = 'ship')$$,
  row('published'::text, false, 6),
  '販売中だった商品は、公開に戻すと、販売中に戻る。公開に戻す操作では、版の番号は変わらない(保存した2回で6)'
);

-- 下書きの削除(FR-323)。
select is(public.product_delete_draft((select id from ids where name = 'pick')), 'not_draft',
  '公開した商品は、削除できない(注文と通知の記録につながるため)');
select is((select count(*)::integer from public.products where id = (select id from ids where name = 'pick')), 1,
  '削除できなかった公開した商品は、残る');
select is(public.product_delete_draft((select id from ids where name = 'ship-copy')), 'deleted',
  '下書きを削除できる');
select is((select count(*)::integer from public.products where id = (select id from ids where name = 'ship-copy')), 0,
  '削除した下書きは、なくなる');
select is(public.product_delete_draft((select id from ids where name = 'ship-copy')), 'not_found',
  '削除した下書きは、もう一度削除できない');

-- ほかの森びとの商品。
reset role;
insert into ids select 'p2', id from public.products
where producer_id = '30000000-0000-0000-0000-000000000002' and fulfillment_method = 'shipping';
set local role authenticated;
select is((select count(*)::integer from public.products where id = (select id from ids where name = 'p2')), 1,
  '森びとは、ほかの森びとの公開した商品を、購入者と同じく読める(下書きを読めないことは products_public.test.sql。TST-036)');
select is((pg_temp.save((select id from ids where name = 'p2'), '{}')).status, 'not_found',
  'ほかの森びとの商品は、保存できない');
select is(public.product_publish((select id from ids where name = 'p2'), true), 'not_found',
  'ほかの森びとの商品は、公開の関数でも見つからない');
select is(public.product_set_sales_stopped((select id from ids where name = 'p2'), true), 'not_found',
  'ほかの森びとの商品の販売は、止められない');
select is((public.product_copy((select id from ids where name = 'p2'))).status, 'not_found',
  'ほかの森びとの商品は、コピーできない');
select is(public.product_archive((select id from ids where name = 'p2')), 'not_found',
  'ほかの森びとの商品は、非公開にできない');
reset role;
with draft as (
  insert into public.products (producer_id) values ('30000000-0000-0000-0000-000000000002') returning id
)
insert into ids select 'p2-draft', id from draft;
update public.products set status = 'archived', sales_stopped = true where id = (
  select id from public.products where producer_id = '30000000-0000-0000-0000-000000000002'
    and fulfillment_method = 'pickup' and status = 'published');
insert into ids select 'p2-archived', id from public.products
where producer_id = '30000000-0000-0000-0000-000000000002' and status = 'archived';
set local role authenticated;
select is(public.product_unarchive((select id from ids where name = 'p2-archived')), 'not_found',
  'ほかの森びとの非公開の商品は、公開に戻せない');
select is(public.product_delete_draft((select id from ids where name = 'p2-draft')), 'not_found',
  'ほかの森びとの下書きは、削除できない');

-- 数え方(FR-322)。
insert into ids select 'unit', (public.product_save(p_no_hokkaido_okinawa => false, p_accepts_delivery_date => false,
  p_order_answer_required => false)).product_id;
select is((select unit_label from public.products where id = (select id from ids where name = 'unit')), '個',
  '数え方を渡さないときは、「個」になる');
select is((pg_temp.save((select id from ids where name = 'unit'), '{"unit_label": "パック"}')).status, 'saved',
  '数え方を保存できる');
select is((select unit_label from public.products where id = (select id from ids where name = 'unit')), 'パック',
  '保存した数え方を持つ');
insert into ids select 'unit-copy', (public.product_copy((select id from ids where name = 'unit'))).product_id;
select is((select unit_label from public.products where id = (select id from ids where name = 'unit-copy')), 'パック',
  'コピーは、数え方を引き継ぐ');
select is((pg_temp.save((select id from ids where name = 'unit'), '{"unit_label": "12345678901"}')).status, 'invalid',
  '10文字を超える数え方は、保存しない');
select is((pg_temp.save((select id from ids where name = 'unit'), '{"unit_label": " 個"}')).status, 'invalid',
  '前後に空白のある数え方は、保存しない');
select is(
  (public.product_save(p_no_hokkaido_okinawa => false, p_accepts_delivery_date => false,
    p_order_answer_required => false, p_unit_label => null)).status,
  'invalid', '数え方を空で渡すと、保存しない');
insert into ids select 'unit-new', (pg_temp.save(null, '{"unit_label": "本"}')).product_id;
select is((select unit_label from public.products where id = (select id from ids where name = 'unit-new')), '本',
  '新しい商品を、数え方を入れて保存できる');

-- 販売を止めた商品に添える、森びとの一言(FR-326)。
create temp table pick_version as select version from public.products where id = (select id from ids where name = 'pick');
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), true, '次は6月ごろに販売します'), 'saved',
  '販売を止めるときに、一言を添えられる');
select row_eq(
  $$select sales_stopped, sales_stop_note, version from public.products where id = (select id from ids where name = 'pick')$$,
  row(true, '次は6月ごろに販売します'::text, (select version from pick_version)),
  '販売を止めた商品は、一言を持つ。版の番号は変わらない'
);
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), true, repeat('あ', 40)), 'saved',
  '止めている商品に止める操作をすると、一言だけを直せる。40文字まで入る');
select is((select sales_stop_note from public.products where id = (select id from ids where name = 'pick')), repeat('あ', 40),
  '直した一言を持つ');
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), true, repeat('あ', 41)), 'invalid',
  '40文字を超える一言は、保存しない');
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), true, E'次は6月\nごろです'), 'invalid',
  '改行のある一言は、保存しない');
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), true, E'次は6月\rごろです'), 'invalid',
  '復帰の文字のある一言は、保存しない');
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), true, ' 次は6月'), 'invalid',
  '前後に空白のある一言は、保存しない');
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), true, ''), 'invalid',
  '空の文字の一言は、保存しない(一言がないときは null を渡す)');
select is((select sales_stop_note from public.products where id = (select id from ids where name = 'pick')), repeat('あ', 40),
  '保存しなかったときは、前の一言のまま');
select is(public.product_set_sales_stopped((select id from ids where name = 'ship'), true, repeat('あ', 41)), 'invalid',
  '一言が決まりに合わないときは、販売も止めない');
select row_eq(
  $$select sales_stopped, sales_stop_note from public.products where id = (select id from ids where name = 'ship')$$,
  row(false, null::text),
  '一言が決まりに合わなかった商品は、販売中のままである'
);
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), false, '書き換え'), 'saved',
  '販売を再開できる(再開のときに渡した一言は使わない)');
select row_eq(
  $$select sales_stopped, sales_stop_note from public.products where id = (select id from ids where name = 'pick')$$,
  row(false, repeat('あ', 40)),
  '再開しても、一言は消さず、書き換えもしない(次に止めるときに使う)'
);
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), true), 'saved',
  '一言を渡さずに、販売を止められる');
select row_eq(
  $$select sales_stopped, sales_stop_note from public.products where id = (select id from ids where name = 'pick')$$,
  row(true, null::text),
  '一言を渡さずに止めると、前の一言は消える(森びとが欄を空にして止めたとき)'
);
select is(public.product_set_sales_stopped((select id from ids where name = 'empty'), true, '次は6月'), 'not_published',
  '下書きには、一言を書けない');
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), true, '冬に戻ります'), 'saved',
  '一言を書き直せる');

-- 止めている商品の一言だけを直す関数。販売の停止と再開は変えない。
select is(public.product_set_sales_stop_note((select id from ids where name = 'pick'), '春に戻ります'), 'saved',
  '止めている商品の一言を直せる');
select row_eq(
  $$select sales_stopped, sales_stop_note, version from public.products where id = (select id from ids where name = 'pick')$$,
  row(true, '春に戻ります'::text, (select version from pick_version)),
  '一言を直しても、販売は止まったままで、版の番号は変わらない'
);
select is(public.product_set_sales_stop_note((select id from ids where name = 'pick'), repeat('あ', 41)), 'invalid',
  '一言を直す関数も、40文字を超える一言は保存しない');
select is(public.product_set_sales_stop_note((select id from ids where name = 'pick'), E'春に\n戻ります'), 'invalid',
  '一言を直す関数も、改行のある一言は保存しない');
select is((select sales_stop_note from public.products where id = (select id from ids where name = 'pick')), '春に戻ります',
  '保存しなかったときは、前の一言のまま');
select is(public.product_set_sales_stop_note((select id from ids where name = 'ship'), '次は6月'), 'not_stopped',
  '販売中の商品の一言は、直す操作では変えない(欄を開いたあとに別の画面で再開した商品を、また止めないため)');
select row_eq(
  $$select sales_stopped, sales_stop_note from public.products where id = (select id from ids where name = 'ship')$$,
  row(false, null::text),
  '一言を直す操作を断った販売中の商品は、販売中のままで、一言も変わらない'
);
select is(public.product_set_sales_stop_note((select id from ids where name = 'empty'), '次は6月'), 'not_published',
  '下書きの一言は、直せない');
select is(public.product_set_sales_stop_note((select id from ids where name = 'pick'), '冬に戻ります'), 'saved',
  '一言を、もとに戻せる');
insert into ids select 'pick-copy', (public.product_copy((select id from ids where name = 'pick'))).product_id;
select is((select sales_stop_note from public.products where id = (select id from ids where name = 'pick-copy')), null,
  'コピーは、一言を引き継がない(新しい下書きは、販売を止めていないため)');
select is(public.product_archive((select id from ids where name = 'pick')), 'archived',
  '販売を止めて、一言を書いた商品を、非公開にできる');
select row_eq(
  $$select status, sales_stopped, sales_stop_note from public.products where id = (select id from ids where name = 'pick')$$,
  row('archived'::text, true, '冬に戻ります'::text),
  '非公開にしても、販売を止めた状態と、一言は変わらない'
);
select is(public.product_set_sales_stopped((select id from ids where name = 'pick'), true, '次は6月'), 'not_published',
  '非公開の商品には、一言を書けない');
select is(public.product_set_sales_stop_note((select id from ids where name = 'pick'), '次は6月'), 'not_published',
  '非公開の商品の一言は、編集できない');
select is(public.product_unarchive((select id from ids where name = 'pick')), 'restored',
  '販売を止めていた商品を、公開に戻せる');
select row_eq(
  $$select status, sales_stopped, sales_stop_note from public.products where id = (select id from ids where name = 'pick')$$,
  row('published'::text, true, '冬に戻ります'::text),
  '販売を止めていた商品は、公開に戻すと、販売停止中に戻り、一言も残る'
);
select is(public.product_set_sales_stopped((select id from ids where name = 'p2'), true, '次は6月'), 'not_found',
  'ほかの森びとの商品には、一言を書けない');
reset role;
update public.products set sales_stopped = true where id = (select id from ids where name = 'p2');
set local role authenticated;
select is(public.product_set_sales_stop_note((select id from ids where name = 'p2'), '次は6月'), 'not_found',
  'ほかの森びとの、止めている商品の一言は、直せない');
reset role;
update public.products set sales_stopped = false where id = (select id from ids where name = 'p2');
set local role authenticated;

reset role;
select row_eq(
  $$select name, price, sales_stopped, sales_stop_note from public.products where id = (select id from ids where name = 'p2')$$,
  row('りんご 5kg'::text, 3000, false, null::text),
  '森びとの書き込みは、ほかの森びとの商品を変えない'
);
select row_eq(
  $$select (select status from public.products where id = (select id from ids where name = 'p2-archived')),
           (select count(*)::integer from public.products where id = (select id from ids where name = 'p2-draft'))$$,
  row('archived'::text, 1),
  '森びとの非公開にする操作と削除の操作は、ほかの森びとの商品を変えない'
);

-- 商品の写真(Issue #413。FR-328〜FR-331)。
-- 送れる場所は、自分の id の下の、決まった形の名前だけである(SYS-025)。
reset role;
select row_eq(
  $$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'product-photos'$$,
  row(true, 10485760::bigint, array['image/jpeg']),
  '写真の置き場所は公開で、10MB までの JPEG だけを受け取る'
);
insert into storage.buckets (id, name) values ('other', 'other');
-- 送ってからの時間が違う写真: a(22時間)、b(25時間)は P1、c(1000日)は P2。
insert into storage.objects (bucket_id, name, created_at) values
  ('product-photos', '30000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-00000000000a.jpg', now() - interval '22 hours'),
  ('product-photos', '30000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-00000000000b.jpg', now() - interval '25 hours'),
  ('product-photos', '30000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-00000000000c.jpg', now() - interval '1000 days'),
  ('other', '30000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-00000000000d.jpg', now() - interval '27 hours'),
  ('other', '30000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-00000000000e.jpg', now());
create function pg_temp.old(p_producer integer, p_letter text) returns text language sql immutable as $$
  select '30000000-0000-0000-0000-00000000000' || p_producer || '/50000000-0000-0000-0000-00000000000' || p_letter || '.jpg';
$$;
grant execute on function pg_temp.old(integer, text) to authenticated;

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('product-photos', '30000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, 'ログインしていない人は、写真を置けない');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('product-photos', '30000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, '森びとでない会員は、写真を置けない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000031", "session_id": "10000000-0000-0000-0000-000000000031", "role": "authenticated", "aal": "aal2"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('product-photos', '30000000-0000-0000-0000-000000000003/60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, '役割が外れた森びとは、写真を置けない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('product-photos', '30000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.jpg')$$,
  '森びとは、自分の id の下に写真を置ける');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('product-photos', '30000000-0000-0000-0000-000000000002/60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, 'ほかの森びとの id の下には、写真を置けない');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('product-photos', '30000000-0000-0000-0000-000000000001/photo.html')$$,
  '42501', null, '決まった形でない名前では、写真を置けない');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('other', '30000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000002.jpg')$$,
  '42501', null, 'ほかの置き場所には、写真を置けない');

-- 保存。並び順のまま持つ。
insert into ids select 'photo', (pg_temp.save(null, '{"photos": [3, 1, 2]}')).product_id;
select is(
  (select photo_paths from public.products where id = (select id from ids where name = 'photo')),
  array[pg_temp.photo(1, 3), pg_temp.photo(1, 1), pg_temp.photo(1, 2)],
  '下書きに、写真を選んだ順のまま保存できる');
select is((pg_temp.save((select id from ids where name = 'photo'), '{"photos": [2, 3]}')).status, 'saved',
  '写真を外し、並べ替えて保存できる');
select is(
  (select photo_paths from public.products where id = (select id from ids where name = 'photo')),
  array[pg_temp.photo(1, 2), pg_temp.photo(1, 3)],
  '外した写真はなくなり、並べ替えた順になる');
select is((pg_temp.save(null, '{"photos": [1, 2, 3, 4, 5, 6, 7, 8]}')).status, 'saved', '写真は、8枚まで保存できる');
select is((pg_temp.save(null, '{"photos": [1, 2, 3, 4, 5, 6, 7, 8, 9]}')).status, 'invalid', '写真は、9枚では保存できない');
select is((pg_temp.save(null, '{"photos": [1, 1]}')).status, 'invalid', '同じ写真を2枚は保存できない');
select is(
  (pg_temp.save(null, jsonb_build_object('photo_paths', jsonb_build_array(pg_temp.photo(2, 1))))).status,
  'invalid', 'ほかの森びとが送った写真は、自分の商品に保存できない');
select is(
  (public.product_save(p_no_hokkaido_okinawa => false, p_accepts_delivery_date => false, p_order_answer_required => false,
    p_photo_paths => array[null, pg_temp.photo(1, 1)])).status,
  'photo_missing', '写真の場所に、空の値を入れられない');
select is(
  (public.product_save(p_no_hokkaido_okinawa => false, p_accepts_delivery_date => false, p_order_answer_required => false,
    p_photo_paths => null)).status,
  'invalid', '写真の場所の並びを空(null)で渡すと、保存しない');
select is(
  (pg_temp.save(null, '{"photo_paths": ["30000000-0000-0000-0000-000000000001/70000000-0000-0000-0000-000000000001.jpg"]}')).status,
  'photo_missing', 'ファイルの保存にない写真は、保存できない');
select is(
  (pg_temp.save((select id from ids where name = 'photo'),
    '{"photo_paths": ["30000000-0000-0000-0000-000000000001/70000000-0000-0000-0000-000000000001.jpg"]}')).status,
  'photo_missing', 'すでにある商品にも、ファイルの保存にない写真は足せない');
select is(
  (pg_temp.save(null, jsonb_build_object('photo_paths', jsonb_build_array(pg_temp.old(1, 'e'))))).status,
  'photo_missing', 'ほかの置き場所のファイルは、商品の写真にできない');
select is(
  (pg_temp.save(null, jsonb_build_object('photo_paths', jsonb_build_array(pg_temp.old(1, 'a'))))).status,
  'saved', '送ってから23時間までの写真は、保存できる');
select is(
  (pg_temp.save(null, jsonb_build_object('photo_paths', jsonb_build_array(pg_temp.old(1, 'b'))))).status,
  'photo_missing', '送ってから23時間を過ぎた写真は、新しく足せない(消される直前の写真を使わせない)');

-- 公開。写真が1枚もない商品は公開できず、公開した商品の写真を0枚にできない(FR-036)。
-- 上のテストで、だれも公開できない形に変えた関数を、公開できる形に戻す。
reset role;
create or replace function private.product_producer_can_publish(p_producer_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$ select true; $$;
set local role authenticated;
insert into ids select 'no-photo', (pg_temp.save(null, pg_temp.shipping() - 'photos')).product_id;
select is(public.product_publish((select id from ids where name = 'no-photo'), true), 'incomplete',
  '写真が1枚もない商品は、公開できない');
select is((pg_temp.save((select id from ids where name = 'no-photo'), pg_temp.shipping())).status, 'saved',
  '写真を足して、保存できる');
select is(public.product_publish((select id from ids where name = 'no-photo'), true), 'published',
  '写真を足すと、公開できる');
select is((pg_temp.save((select id from ids where name = 'no-photo'), pg_temp.shipping() - 'photos')).status, 'invalid',
  '公開した商品の写真を、0枚にする保存はできない');

-- コピー(FR-313)。写真も引き継ぎ、片方で外しても、もう片方には残る。
insert into ids select 'photo-copy', (public.product_copy((select id from ids where name = 'no-photo'))).product_id;
select is(
  (select photo_paths from public.products where id = (select id from ids where name = 'photo-copy')),
  array[pg_temp.photo(1, 1), pg_temp.photo(1, 2)],
  'コピーした下書きは、写真を同じ順で引き継ぐ');
select is((pg_temp.save((select id from ids where name = 'photo-copy'), '{}')).status, 'saved',
  'コピーした下書きの写真を、すべて外せる');
select is(
  (select photo_paths from public.products where id = (select id from ids where name = 'no-photo')),
  array[pg_temp.photo(1, 1), pg_temp.photo(1, 2)],
  'コピーで写真を外しても、もとの商品の写真は残る');

-- 数量の上限のない商品と、まとめて買うと送料無料になる数(FR-025、FR-036、FR-346)。
insert into ids
select 'free', (pg_temp.save(null, pg_temp.shipping() || '{"free_shipping_min_quantity": 3}')).product_id;
select row_eq(
  $$select max_quantity, free_shipping_min_quantity from public.products where id = (select id from ids where name = 'free')$$,
  row(null::smallint, 3::smallint),
  '数量の上限を空にし、送料無料になる数を入れて、保存できる');
select is(public.product_publish((select id from ids where name = 'free'), true), 'published',
  '数量の上限のない商品を、公開できる(FR-036)');
select is(
  (pg_temp.save((select id from ids where name = 'free'),
    pg_temp.shipping() || '{"max_quantity": 2, "free_shipping_min_quantity": 3}')).status,
  'invalid', '送料無料になる数を、数量の上限より大きくする保存はできない');
select is(
  (pg_temp.save((select id from ids where name = 'free'),
    pg_temp.shipping() - 'flat_shipping_fee' || '{"shipping_fee_type": "free", "free_shipping_min_quantity": 3}')).status,
  'invalid', '送料無料の商品に、送料無料になる数を持たせる保存はできない');
select is(
  (pg_temp.save((select id from ids where name = 'free'), pg_temp.shipping() || '{"free_shipping_min_quantity": 1}')).status,
  'invalid', '送料無料になる数を、1にする保存はできない');
select is(
  (select free_shipping_min_quantity from public.products where id = (select id from ids where name = 'free')),
  3::smallint, '保存できなかった商品の送料無料になる数は、前のまま');
select is(
  (pg_temp.save((select id from ids where name = 'free'),
    pg_temp.shipping() || '{"max_quantity": 3, "free_shipping_min_quantity": 3}')).status,
  'saved', '送料無料になる数は、数量の上限と同じ数にできる');
insert into ids select 'free-copy', (public.product_copy((select id from ids where name = 'free'))).product_id;
select row_eq(
  $$select max_quantity, free_shipping_min_quantity from public.products where id = (select id from ids where name = 'free-copy')$$,
  row(3::smallint, 3::smallint),
  'コピーした下書きは、数量の上限と、送料無料になる数を引き継ぐ(FR-313)');
select is(
  (pg_temp.save((select id from ids where name = 'free-copy'),
    pg_temp.shipping() - 'flat_shipping_fee'
      || '{"shipping_fee_type": "regional", "regional_size": 60, "regional_cool": false, "free_shipping_min_quantity": 2}')).status,
  'saved', '地域別の商品も、送料無料になる数を持てる');
select is(
  (pg_temp.save((select id from ids where name = 'free-copy'), pg_temp.shipping())).status,
  'saved', '送料無料になる数を、空に戻せる');
select is(
  (select free_shipping_min_quantity from public.products where id = (select id from ids where name = 'free-copy')),
  null::smallint, '空に戻した商品は、送料無料になる数を持たない');

-- 返品の手数料(FR-347)。
insert into ids
select 'fee', (pg_temp.save(null,
  pg_temp.shipping() - 'flat_shipping_fee'
    || '{"shipping_fee_type": "free", "accepts_buyer_returns": true, "return_fee": 800}')).product_id;
select is(
  (select return_fee from public.products where id = (select id from ids where name = 'fee')),
  800, '返品を受ける、送料無料の商品に、返品の手数料を入れて、保存できる');
select is(
  (pg_temp.save((select id from ids where name = 'fee'),
    pg_temp.shipping() - 'flat_shipping_fee'
      || '{"shipping_fee_type": "free", "accepts_buyer_returns": true, "return_fee": 3001}')).status,
  'invalid', '返品の手数料を、価格より大きくする保存はできない');
select is(
  (pg_temp.save((select id from ids where name = 'fee'),
    pg_temp.shipping() - 'flat_shipping_fee'
      || '{"shipping_fee_type": "free", "accepts_buyer_returns": true, "return_fee": 800, "price": 500}')).status,
  'invalid', '価格を、返品の手数料より小さくする保存はできない');
select is(
  (pg_temp.save((select id from ids where name = 'fee'),
    pg_temp.shipping() - 'flat_shipping_fee' || '{"shipping_fee_type": "free", "return_fee": 800}')).status,
  'invalid', '返品を受けない商品に、返品の手数料を持たせる保存はできない');
select is(
  (pg_temp.save((select id from ids where name = 'fee'),
    pg_temp.shipping() || '{"accepts_buyer_returns": true, "return_fee": 800}')).status,
  'invalid', '送料をもらう商品(送料無料になる数がない)に、返品の手数料を持たせる保存はできない');
select is(
  (select return_fee from public.products where id = (select id from ids where name = 'fee')),
  800, '保存できなかった商品の返品の手数料は、前のまま');
select is(
  (pg_temp.save((select id from ids where name = 'fee'),
    pg_temp.shipping() || '{"accepts_buyer_returns": true, "free_shipping_min_quantity": 3, "return_fee": 3000}')).status,
  'saved', '送料無料になる数を入れた商品は、価格と同じ額の返品の手数料を持てる');
insert into ids select 'fee-copy', (public.product_copy((select id from ids where name = 'fee'))).product_id;
select is(
  (select return_fee from public.products where id = (select id from ids where name = 'fee-copy')),
  3000, 'コピーした下書きは、返品の手数料を引き継ぐ(FR-313)');
select is(
  (pg_temp.save((select id from ids where name = 'fee-copy'), pg_temp.shipping())).status,
  'saved', '返品の手数料を、空に戻せる');
select is(
  (select return_fee from public.products where id = (select id from ids where name = 'fee-copy')),
  null::integer, '空に戻した商品は、返品の手数料を持たない');

-- すでに持っている写真は、送ってから時間がたっていても、そのまま保存できる。
reset role;
update public.products set photo_paths = array[pg_temp.old(1, 'b')] where id = (select id from ids where name = 'photo');
set local role authenticated;
select is(
  (pg_temp.save((select id from ids where name = 'photo'),
    jsonb_build_object('photo_paths', jsonb_build_array(pg_temp.old(1, 'b')), 'name', 'みかん'))).status,
  'saved', 'すでに持っている写真は、送ってから時間がたっていても、そのまま保存できる');
select throws_ok($$select * from public.product_list_unused_photos(10)$$, '42501', null,
  '使われていない写真の一覧は、森びとは呼べない');

-- 使われていない写真(OPS-043)。使われている b と、1日を過ぎていない a と、ほかの置き場所の d は返さない。
reset role;
set local role service_role;
select results_eq(
  $$select path from public.product_list_unused_photos(1000) path where path like '30000000-0000-0000-0000-00000000000%'$$,
  $$values ('30000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-00000000000c.jpg')$$,
  'どの商品にも使われておらず、置いてから1日を過ぎた写真だけを返す');
reset role;
update public.products set photo_paths = '{}' where id = (select id from ids where name = 'photo');
set local role service_role;
select results_eq(
  $$select * from public.product_list_unused_photos(1)$$,
  $$values ('30000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-00000000000c.jpg')$$,
  '件数を限ると、古いものから返す');
select is(
  (select count(*)::integer from public.product_list_unused_photos(1000) path where path like '30000000-0000-0000-0000-00000000000%'), 2,
  '商品から外した写真は、使われていない写真になる');
reset role;

select * from finish();
rollback;
