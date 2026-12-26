-- 返品の手数料を足す(Issue #459。FR-347)。
-- 購入者の都合の返品で、送料が0円だった注文の返金の額から引く額(円)。行きの送料と梱包にかかった分を、森びとが決める。
-- 送料をもらった注文では、もらった送料を返さない(FR-090)ため、この額は引かない。引いて返金する処理は、返金の機能で作る。

-- 0円から、価格まで。持てるのは、購入者の都合の返品を受ける、発送する商品のうち、送料が0円の注文がありうる商品だけ
-- (送料無料の商品と、まとめて買うと送料無料になる数を入れた商品)。入れない商品は、引かない。
alter table public.products
  add column return_fee integer
    constraint products_return_fee_check check (return_fee >= 0),
  add constraint products_return_fee_price_check
    check (return_fee is null or price is null or return_fee <= price),
  add constraint products_return_fee_shape_check
    check (
      return_fee is null
      or (
        coalesce(fulfillment_method = 'shipping', false)
        and coalesce(accepts_buyer_returns, false)
        and (coalesce(shipping_fee_type = 'free', false) or free_shipping_min_quantity is not null)
      )
    );


-- 保存の関数に、返品の手数料の引数を足す。引数の並びが変わるため、前の関数を消して、作り直す。
-- 中身は、返品の手数料を書き込むことのほかは、前と同じである(20261226150000_product_free_shipping.sql)。
drop function public.product_save(
  boolean, boolean, boolean, uuid, integer, text, text, integer, integer, text, text, smallint, text, text, integer, smallint,
  boolean, smallint, smallint, time, text, smallint, boolean, text, text, text[], smallint
);

create function public.product_save(
  p_no_hokkaido_okinawa boolean,
  p_accepts_delivery_date boolean,
  p_order_answer_required boolean,
  -- 空のときは、新しい下書きを作る。
  p_product_id uuid default null,
  -- 直すときに要る。画面を開いたときの版の番号。
  p_expected_version integer default null,
  p_name text default null,
  p_description text default null,
  p_price integer default null,
  p_stock integer default null,
  p_labeling text default null,
  p_tax_rate text default null,
  p_max_quantity smallint default null,
  p_fulfillment_method text default null,
  p_shipping_fee_type text default null,
  p_flat_shipping_fee integer default null,
  p_regional_size smallint default null,
  p_regional_cool boolean default null,
  p_delivery_days smallint default null,
  p_preparation_days smallint default null,
  p_same_day_order_deadline time default null,
  p_pickup_place text default null,
  p_cancellation_fee_percent smallint default null,
  p_accepts_buyer_returns boolean default null,
  p_order_question text default null,
  -- 数え方(個、パックなど)。渡さないときは「個」。
  p_unit_label text default '個',
  -- 写真の場所。並び順のまま持ち、1枚目を一覧に示す。渡さないときは、写真なし。
  p_photo_paths text[] default '{}',
  -- まとめて買うと送料無料になる数。渡さないときは、使わない。
  p_free_shipping_min_quantity smallint default null,
  -- 返品の手数料(円)。渡さないときは、引かない。
  p_return_fee integer default null
)
returns public.product_save_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_product_id uuid;
  v_version integer;
  v_status text;
  v_fulfillment_method text;
  v_photo_paths text[] := '{}';
begin
  if v_producer_id is null then
    return row('not_producer', null, null)::public.product_save_result;
  end if;
  -- 真偽の値、数え方、写真の場所の並びを空で渡されたときは、決まりに合わない入力とする(表の列は空を持てないため)。
  if p_no_hokkaido_okinawa is null or p_accepts_delivery_date is null or p_order_answer_required is null
    or p_unit_label is null or p_photo_paths is null then
    return row('invalid', null, null)::public.product_save_result;
  end if;

  begin
    if p_product_id is null then
      if not private.product_new_photos_exist(p_photo_paths) then
        return row('photo_missing', null, null)::public.product_save_result;
      end if;
      insert into public.products (
        producer_id, name, description, price, stock, labeling, tax_rate, max_quantity, fulfillment_method,
        shipping_fee_type, flat_shipping_fee, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days,
        accepts_delivery_date, preparation_days, same_day_order_deadline, pickup_place, cancellation_fee_percent,
        accepts_buyer_returns, order_question, order_answer_required, unit_label, photo_paths,
        free_shipping_min_quantity, return_fee
      )
      values (
        v_producer_id, p_name, p_description, p_price, p_stock, p_labeling, p_tax_rate, p_max_quantity,
        p_fulfillment_method, p_shipping_fee_type, p_flat_shipping_fee, p_regional_size, p_regional_cool,
        p_no_hokkaido_okinawa, p_delivery_days, p_accepts_delivery_date, p_preparation_days,
        p_same_day_order_deadline, p_pickup_place, p_cancellation_fee_percent, p_accepts_buyer_returns,
        p_order_question, p_order_answer_required, p_unit_label, p_photo_paths,
        p_free_shipping_min_quantity, p_return_fee
      )
      returning id, version into v_product_id, v_version;
    else
      select status, fulfillment_method, version, photo_paths
      into v_status, v_fulfillment_method, v_version, v_photo_paths
      from public.products
      where id = p_product_id
        and producer_id = v_producer_id
      for update;
      if not found then
        return row('not_found', null, null)::public.product_save_result;
      end if;
      -- 画面を開いたあとに保管された商品も、版の番号は変わらないため、版の番号より先に確かめる。
      if v_status = 'archived' then
        return row('archived', null, null)::public.product_save_result;
      end if;
      if p_expected_version is distinct from v_version then
        return row('conflict', null, null)::public.product_save_result;
      end if;
      if v_status = 'published' and p_fulfillment_method is distinct from v_fulfillment_method then
        return row('fulfillment_locked', null, null)::public.product_save_result;
      end if;
      -- この商品がすでに持つ写真は、確かめない(送ってから時間がたっていてよい)。
      if not private.product_new_photos_exist(
        array(select path from unnest(p_photo_paths) path where path <> all (v_photo_paths))
      ) then
        return row('photo_missing', null, null)::public.product_save_result;
      end if;
      update public.products
      set name = p_name,
          description = p_description,
          price = p_price,
          stock = p_stock,
          labeling = p_labeling,
          tax_rate = p_tax_rate,
          max_quantity = p_max_quantity,
          fulfillment_method = p_fulfillment_method,
          shipping_fee_type = p_shipping_fee_type,
          flat_shipping_fee = p_flat_shipping_fee,
          regional_size = p_regional_size,
          regional_cool = p_regional_cool,
          no_hokkaido_okinawa = p_no_hokkaido_okinawa,
          delivery_days = p_delivery_days,
          accepts_delivery_date = p_accepts_delivery_date,
          preparation_days = p_preparation_days,
          same_day_order_deadline = p_same_day_order_deadline,
          pickup_place = p_pickup_place,
          cancellation_fee_percent = p_cancellation_fee_percent,
          accepts_buyer_returns = p_accepts_buyer_returns,
          order_question = p_order_question,
          order_answer_required = p_order_answer_required,
          unit_label = p_unit_label,
          photo_paths = p_photo_paths,
          free_shipping_min_quantity = p_free_shipping_min_quantity,
          return_fee = p_return_fee,
          version = version + 1,
          updated_at = now()
      where id = p_product_id
      returning version into v_version;
      v_product_id := p_product_id;
    end if;
  exception
    when check_violation then
      return row('invalid', null, null)::public.product_save_result;
  end;
  return row('saved', v_product_id, v_version)::public.product_save_result;
end;
$$;

grant execute on function public.product_save(
  boolean, boolean, boolean, uuid, integer, text, text, integer, integer, text, text, smallint, text, text, integer, smallint,
  boolean, smallint, smallint, time, text, smallint, boolean, text, text, text[], smallint, integer
) to authenticated;


-- コピーで、返品の手数料も引き継ぐ(FR-313)。
-- 中身は、返品の手数料を引き継ぐことのほかは、前と同じである(20261226150000_product_free_shipping.sql)。
create or replace function public.product_copy(p_product_id uuid)
returns public.product_save_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_product_id uuid;
  v_version integer;
begin
  if v_producer_id is null then
    return row('not_producer', null, null)::public.product_save_result;
  end if;
  -- もとの商品の写真を外す保存と同時に動いたときに、コピーが終わるまで待たせる。
  -- 待たせないと、写真がどの商品にも使われていない間ができ、使われていない写真を消す処理が、コピーした写真を消すことがある。
  perform 1
  from public.products
  where id = p_product_id
    and producer_id = v_producer_id
  for share;
  insert into public.products (
    producer_id, name, description, price, stock, labeling, tax_rate, max_quantity, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days,
    accepts_delivery_date, preparation_days, same_day_order_deadline, pickup_place, cancellation_fee_percent,
    accepts_buyer_returns, order_question, order_answer_required, unit_label, photo_paths,
    free_shipping_min_quantity, return_fee
  )
  select
    producer_id, name, description, price, stock, labeling, tax_rate, max_quantity, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days,
    accepts_delivery_date, preparation_days, same_day_order_deadline, pickup_place, cancellation_fee_percent,
    accepts_buyer_returns, order_question, order_answer_required, unit_label, photo_paths,
    free_shipping_min_quantity, return_fee
  from public.products
  where id = p_product_id
    and producer_id = v_producer_id
  returning id, version into v_product_id, v_version;
  if v_product_id is null then
    return row('not_found', null, null)::public.product_save_result;
  end if;
  return row('saved', v_product_id, v_version)::public.product_save_result;
end;
$$;
