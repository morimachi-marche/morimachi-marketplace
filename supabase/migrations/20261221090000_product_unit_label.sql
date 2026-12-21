-- 商品の数え方(FR-322)。在庫の数と、1回の注文で買える数の単位である。「個」のほかに、「パック」「本」「袋」など、
-- 森びとが商品に合う言葉を入れる。初めは「個」。商品ページと注文の画面で、数のあとに示す。

alter table public.products
  add column unit_label text not null default '個'
    constraint products_unit_label_check
      check (btrim(unit_label) = unit_label and char_length(unit_label) between 1 and 10);

-- 保存の関数に、数え方の引数を足す。引数の並びが変わるため、前の関数を消して、作り直す。
-- 中身は、数え方を書き込むことのほかは、前と同じである(20261220090000_products.sql)。
drop function public.product_save(
  boolean, boolean, boolean, uuid, integer, text, text, integer, integer, text, text, smallint, text, text, integer, smallint,
  boolean, smallint, smallint, time, text, smallint, boolean, text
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
  p_unit_label text default '個'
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
begin
  if v_producer_id is null then
    return row('not_producer', null, null)::public.product_save_result;
  end if;
  -- 真偽の値と数え方を空で渡されたときは、決まりに合わない入力とする(表の列は空を持てないため)。
  if p_no_hokkaido_okinawa is null or p_accepts_delivery_date is null or p_order_answer_required is null
    or p_unit_label is null then
    return row('invalid', null, null)::public.product_save_result;
  end if;

  begin
    if p_product_id is null then
      insert into public.products (
        producer_id, name, description, price, stock, labeling, tax_rate, max_quantity, fulfillment_method,
        shipping_fee_type, flat_shipping_fee, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days,
        accepts_delivery_date, preparation_days, same_day_order_deadline, pickup_place, cancellation_fee_percent,
        accepts_buyer_returns, order_question, order_answer_required, unit_label
      )
      values (
        v_producer_id, p_name, p_description, p_price, p_stock, p_labeling, p_tax_rate, p_max_quantity,
        p_fulfillment_method, p_shipping_fee_type, p_flat_shipping_fee, p_regional_size, p_regional_cool,
        p_no_hokkaido_okinawa, p_delivery_days, p_accepts_delivery_date, p_preparation_days,
        p_same_day_order_deadline, p_pickup_place, p_cancellation_fee_percent, p_accepts_buyer_returns,
        p_order_question, p_order_answer_required, p_unit_label
      )
      returning id, version into v_product_id, v_version;
    else
      select status, fulfillment_method, version into v_status, v_fulfillment_method, v_version
      from public.products
      where id = p_product_id
        and producer_id = v_producer_id
      for update;
      if not found then
        return row('not_found', null, null)::public.product_save_result;
      end if;
      if p_expected_version is distinct from v_version then
        return row('conflict', null, null)::public.product_save_result;
      end if;
      if v_status = 'published' and p_fulfillment_method is distinct from v_fulfillment_method then
        return row('fulfillment_locked', null, null)::public.product_save_result;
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
  boolean, smallint, smallint, time, text, smallint, boolean, text, text
) to authenticated;

-- コピーの関数は、数え方も引き継ぐ。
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
  insert into public.products (
    producer_id, name, description, price, stock, labeling, tax_rate, max_quantity, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days,
    accepts_delivery_date, preparation_days, same_day_order_deadline, pickup_place, cancellation_fee_percent,
    accepts_buyer_returns, order_question, order_answer_required, unit_label
  )
  select
    producer_id, name, description, price, stock, labeling, tax_rate, max_quantity, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days,
    accepts_delivery_date, preparation_days, same_day_order_deadline, pickup_place, cancellation_fee_percent,
    accepts_buyer_returns, order_question, order_answer_required, unit_label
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
