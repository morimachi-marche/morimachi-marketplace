-- 森びとが、商品を非公開にし、非公開のまま編集し、公開に戻せるようにする(FR-324、FR-325。議事録_2026_1227)。
-- 森びとの画面では、これまでの「保管中」を「非公開」と呼ぶ。状態の値(archived)と、関数の名前は変えない。
-- 変えるのは、次の3つである。
--   1. 非公開にしても、販売を止めたかどうかと、お客さんへの一言(FR-326)を変えない。
--      公開に戻すと、非公開にする前の状態(販売中か販売停止中)にそのまま戻る。
--   2. 非公開の商品を、保存できる。保存できるのは、公開した商品と同じく、出品の条件を満たす値だけである(FR-312)。
--   3. 1 のために、「保管中の商品は、いつも販売を止めた状態にする」決まりを外す。
-- これまでは、公開に戻すと必ず販売停止中になり、編集するには、いったん公開に戻す必要があった。
-- 非公開のまま編集できるため、森びとは、内容を直してから公開に戻せる。古い内容のまま売れることを、販売停止中に戻して防ぐ必要がなくなった。

-- すでに非公開(保管中)の商品は、販売を止めた状態のままである。公開に戻すと、これまでと同じく、販売停止中で戻る。
alter table public.products
  drop constraint products_archived_sales_stopped_check;

-- 公開した商品を非公開にする。販売を止めたかどうかと、一言は変えない。保存が書き換えない列だけを変えるため、版の番号を上げない。
-- すでにある注文は変えない(FR-216 と同じ扱い)。
--   archived: 非公開にした。not_published: 公開した商品でない(下書きと、非公開の商品)。
--   not_found: 自分の商品にない。not_producer: ログインを終えた、役割が外れていない森びとでない。
create or replace function public.product_archive(p_product_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_status text;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;
  select status into v_status
  from public.products
  where id = p_product_id
    and producer_id = v_producer_id
  for update;
  if not found then
    return 'not_found';
  end if;
  if v_status <> 'published' then
    return 'not_published';
  end if;
  update public.products
  set status = 'archived',
      updated_at = now()
  where id = p_product_id;
  return 'archived';
end;
$$;

-- 非公開の商品を公開に戻す関数(product_unarchive)は、変えない。状態だけを公開に戻し、販売を止めたかどうかと一言は変えないため、
-- 非公開にする前の状態に戻る(20261221120000_product_archive.sql)。

-- 保存の関数。非公開の商品も保存する。公開した商品と同じく、出品の条件を満たす値だけを保存し(表の決まりが、下書きでない商品に
-- 出品の条件の項目を求める)、受け渡しの方法は変えない。ほかは、前と同じである(20261227090000_product_return_fee.sql)。
create or replace function public.product_save(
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
      if p_expected_version is distinct from v_version then
        return row('conflict', null, null)::public.product_save_result;
      end if;
      -- 公開した商品と非公開の商品は、受け渡しの方法を変えない(FR-312)。
      if v_status <> 'draft' and p_fulfillment_method is distinct from v_fulfillment_method then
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
