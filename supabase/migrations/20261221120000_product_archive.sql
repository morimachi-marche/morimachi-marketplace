-- 商品の削除と保管(FR-323、FR-324。議事録_2026_1221)。古い商品や使わなくなった下書きが一覧にたまると、
-- 森びとが今売っている商品を探しにくくなるため、下書きは削除でき、公開した商品は保管して一覧から外せるようにする。
-- 公開した商品は、注文、返金、不審請求の記録と、通知の商品ページのリンク(FR-208、FR-258)につながるため、削除しない。

-- 商品の状態に、保管中(archived)を足す。保管中の商品は、公開(published)でないため、お客さんに見せる読み取りと
-- 注文(公開した商品だけを対象にする)から外れる。保管中の商品は、公開した商品と同じく、出品の条件の項目をすべて持つ。
alter table public.products
  drop constraint products_status_check,
  add constraint products_status_check check (status in ('draft', 'published', 'archived'));

-- 保管中の商品は、いつも販売を止めた状態にする。保管を解除して公開に戻したあとも、販売停止中のままにし、
-- 森びとが中身を確かめてから販売を再開するようにする(古い価格や在庫のまま、すぐに売れないようにするため)。
alter table public.products
  drop constraint products_sales_stopped_check,
  add constraint products_sales_stopped_check check (status <> 'draft' or not sales_stopped),
  add constraint products_archived_sales_stopped_check check (status <> 'archived' or sales_stopped);

-- 保存の関数は、保管中の商品を保存しない(archived を返す)。直すときは、保管を解除してから直す。
-- 中身は、保管中の確かめのほかは、前と同じである(20261221090000_product_unit_label.sql)。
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

-- 公開した商品を保管する(FR-324)。販売も止める。保管は、保存が書き換えない列だけを変えるため、版の番号を上げない
-- (販売の停止と同じ)。すでにある注文は変えない(FR-216 と同じ扱い)。
--   archived: 保管した。not_published: 公開した商品でない(下書きと、保管中の商品)。
--   not_found: 自分の商品にない。not_producer: ログインを終えた、役割が外れていない森びとでない。
create function public.product_archive(p_product_id uuid)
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
      sales_stopped = true,
      updated_at = now()
  where id = p_product_id;
  return 'archived';
end;
$$;

grant execute on function public.product_archive(uuid) to authenticated;

-- 保管を解除して、公開に戻す(FR-324)。販売停止中のままにする(森びとが中身を確かめてから再開する)。
--   restored: 公開に戻した。not_archived: 保管中の商品でない。not_found、not_producer: 保管と同じ。
create function public.product_unarchive(p_product_id uuid)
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
  if v_status <> 'archived' then
    return 'not_archived';
  end if;
  update public.products
  set status = 'published',
      updated_at = now()
  where id = p_product_id;
  return 'restored';
end;
$$;

grant execute on function public.product_unarchive(uuid) to authenticated;

-- 下書きを削除する(FR-323)。下書きは一度も売っていないため、行を消す。公開した商品と保管中の商品は消さない。
--   deleted: 削除した。not_draft: 下書きでない。not_found、not_producer: 保管と同じ。
create function public.product_delete_draft(p_product_id uuid)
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
  -- 同じ下書きの公開と削除が同時に動いたときに、片方が終わるのを待たせる(公開した商品を消さないため)。
  select status into v_status
  from public.products
  where id = p_product_id
    and producer_id = v_producer_id
  for update;
  if not found then
    return 'not_found';
  end if;
  if v_status <> 'draft' then
    return 'not_draft';
  end if;
  delete from public.products
  where id = p_product_id;
  return 'deleted';
end;
$$;

grant execute on function public.product_delete_draft(uuid) to authenticated;
