-- 商品(ENT-009。Issue #398)。森びと(生産者)が商品を登録し、下書きを公開し、販売を止め、コピーするための表と書き込みの関数。
-- 決定は、議事録_2026_1218(下書き、受け渡しの方法、日時の指定、注文のときの質問、販売に必要な許可の確認)と、
-- 議事録_2026_1220(キャンセル料の率、購入者の都合の返品を受けるか、受け取る場所、準備の日数、当日の注文の締め切りの時刻)にある。
-- 「出品」は、下書きを公開することである(TRN-046)。
-- 表への書き込みの権限は、どの立場にも出さない。森びとは、下の書き込みの関数で、自分の商品だけを書く(AUTH-039、AUTH-040)。
-- 表に直接書けると、公開の条件(森びとの特定商取引法に基づく表記、発送元の都道府県、停止されていないこと)を確かめずに公開できるためである。
-- 購入者に見せる読み取りと、管理者の非公開は、それぞれの作業(「商品の一覧と商品ページ」「商品の非公開と、非公開を解く」)で足す。

-- 森びとが新しく公開できるかを返す。今は、役割が外れていないことだけを確かめる。
-- 管理者の停止と、答える期限での停止(FR-018、FR-115)は、停止の操作を作る作業(機能の「管理者の機能」)で、ここに確かめを足す。
-- 公開の関数の中だけで使う。生産者の表を読むため、定義した者(postgres)の権限で動かす。データの口に出さないため、private に置く。
create function private.product_producer_can_publish(p_producer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.producers
    where id = p_producer_id
      and removed_at is null
  );
$$;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references public.producers (id),
  -- 下書き(draft)か、公開(published)か。公開した商品は、下書きに戻さない。売るのをやめるときは、販売を止める(FR-033)。
  status text not null default 'draft'
    constraint products_status_check check (status in ('draft', 'published')),

  -- 商品のこと(FR-020)。下書きでは、どれも空でよい。
  name text
    constraint products_name_check
      check (btrim(name) = name and char_length(name) between 1 and 40),
  description text
    constraint products_description_check
      check (btrim(description) = description and char_length(description) between 1 and 3000),
  -- 消費税を含む総額(FR-021)。下限の50円は、Stripe が日本円で受け付ける最小の額である。
  price integer
    constraint products_price_check check (price between 50 and 9999999),
  stock integer
    constraint products_stock_check check (stock between 0 and 99999),
  -- 商品の表示(食品や化粧品に必要な表示。FR-022)。入れなくてよい。
  labeling text
    constraint products_labeling_check
      check (btrim(labeling) = labeling and char_length(labeling) between 1 and 3000),
  -- 消費税の税率(FR-037)。standard(標準税率)、reduced(軽減税率)、exempt(対象外)。
  tax_rate text
    constraint products_tax_rate_check check (tax_rate in ('standard', 'reduced', 'exempt')),
  -- 1回の注文で買える数量の上限(FR-025)。
  max_quantity smallint
    constraint products_max_quantity_check check (max_quantity between 1 and 99),

  -- 受け渡しの方法。shipping(発送する)、pickup(店で受け取る)。1つの商品は、どちらか1つ(議事録_2026_1220)。
  fulfillment_method text
    constraint products_fulfillment_method_check check (fulfillment_method in ('shipping', 'pickup')),

  -- 発送する商品の送料(FR-024、FR-284)。free(送料無料)、flat(全国一律)、regional(地域別)。
  shipping_fee_type text
    constraint products_shipping_fee_type_check check (shipping_fee_type in ('free', 'flat', 'regional')),
  -- 全国一律の送料の額(税込み)。
  flat_shipping_fee integer
    constraint products_flat_shipping_fee_check check (flat_shipping_fee between 1 and 99999),
  -- 地域別の荷物のサイズと、クール宅急便か。
  regional_size smallint
    constraint products_regional_size_check check (regional_size in (60, 80, 100, 120, 140, 160, 180, 200)),
  regional_cool boolean,
  -- 「北海道と沖縄には送らない」。送料無料と全国一律の商品だけ(FR-284)。
  no_hokkaido_okinawa boolean not null default false,
  -- 引渡時期(注文から何日以内に発送するか。FR-280)。発送する商品だけ。
  delivery_days smallint
    constraint products_delivery_days_check check (delivery_days between 1 and 30),

  -- 日時の指定を受けるか。店で受け取る商品は、必ず受ける(購入者が受け取る日を選ぶ)。
  accepts_delivery_date boolean not null default false,
  -- 準備の日数。購入者が選べる日は、注文の日の、この日数のあとからである。選べる日の終わりは、注文の日の28日後(議事録_2026_1220)。
  -- 店で受け取る商品は0日(注文の当日)から、発送する商品は1日から。
  preparation_days smallint
    constraint products_preparation_days_check check (preparation_days between 0 and 27),
  -- 当日の受け取りを、何時までの注文で受けるか(日本時間)。準備の日数が0日の商品だけ。
  -- この時刻を過ぎた注文では、選べる日は翌日からになる。店が閉まったあとの当日の注文で、受け取れないのにキャンセル料がかかる形を防ぐ。
  same_day_order_deadline time
    constraint products_same_day_order_deadline_check
      check (same_day_order_deadline = date_trunc('minute', same_day_order_deadline)),

  -- 店で受け取る商品の、受け取る場所(議事録_2026_1220)。
  pickup_place text
    constraint products_pickup_place_check
      check (btrim(pickup_place) = pickup_place and char_length(pickup_place) between 1 and 200),
  -- キャンセル料の率(百分率)。店で受け取る商品だけ。受け取る日の当日のキャンセルと、来なかったときに、森びとが確定できる上限(議事録_2026_1220)。
  cancellation_fee_percent smallint
    constraint products_cancellation_fee_percent_check check (cancellation_fee_percent between 0 and 100),
  -- 購入者の都合の返品を受けるか(議事録_2026_1220)。商品の不具合の申し出は、これに関わらず受ける。
  accepts_buyer_returns boolean,

  -- 注文のときの質問と、答えを必須にするか(議事録_2026_1218)。
  order_question text
    constraint products_order_question_check
      check (btrim(order_question) = order_question and char_length(order_question) between 1 and 200),
  order_answer_required boolean not null default false,

  -- 販売に必要な許可を確かめた日時。下書きを公開するときに記録する(議事録_2026_1220)。
  license_confirmed_at timestamptz,
  -- 森びとが販売を止めているか(FR-033)。
  sales_stopped boolean not null default false,
  published_at timestamptz,
  -- 版の番号。保存と、在庫を変える処理(注文で減らす、取り消しで戻す)のたびに1つ上げる。保存の関数は、画面を開いたときの版の番号を受け取り、
  -- 違うときは保存しない(楽観的ロック)。画面を開いている間に注文で減った在庫や、ほかのタブで直した値を、開いたときの値で上書きしないためである。
  -- 公開と、販売の停止と再開は、保存が書き換えない列だけを変えるため、上げない。
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- 送料の決め方に合わない値を持たない(ENT-009)。
  constraint products_flat_shipping_fee_shape_check
    check (shipping_fee_type = 'flat' or flat_shipping_fee is null),
  constraint products_regional_shape_check
    check (shipping_fee_type = 'regional' or (regional_size is null and regional_cool is null)),
  -- クール宅急便で選べるサイズは、120まで(FR-024)。
  constraint products_regional_cool_size_check
    check (regional_cool is not true or regional_size <= 120),
  constraint products_no_hokkaido_okinawa_check
    check (not no_hokkaido_okinawa or coalesce(shipping_fee_type in ('free', 'flat'), false)),

  -- 店で受け取る商品は、送料と引渡時期を持たず、日時の指定を必ず受ける。
  constraint products_pickup_shape_check
    check (
      fulfillment_method is distinct from 'pickup'
      or (shipping_fee_type is null and delivery_days is null and accepts_delivery_date)
    ),
  -- 受け取る場所とキャンセル料の率は、店で受け取る商品だけが持つ。
  constraint products_pickup_only_check
    check (fulfillment_method = 'pickup' or (pickup_place is null and cancellation_fee_percent is null)),
  -- 準備の日数は、日時の指定を受ける商品だけが持ち、0日は店で受け取る商品だけ。
  constraint products_preparation_days_shape_check
    check (
      preparation_days is null
      or (accepts_delivery_date and (preparation_days >= 1 or fulfillment_method = 'pickup'))
    ),
  constraint products_same_day_order_deadline_shape_check
    check (same_day_order_deadline is null or preparation_days = 0),
  constraint products_order_answer_required_check
    check (not order_answer_required or order_question is not null),
  -- 販売を止めるのは、公開した商品だけ。
  constraint products_sales_stopped_check
    check (status = 'published' or not sales_stopped),

  -- 公開した商品は、出品の条件(FR-036)のうち、商品の項目をすべて満たす。公開した商品を直すときも、この条件を外せない。
  -- 森びとの項目(特定商取引法に基づく表記、発送元の都道府県)は、公開の関数で確かめる。どちらも、一度入れると空にできない
  -- (FR-012、FR-028)。
  constraint products_published_check
    check (
      status = 'draft'
      or (
        name is not null and description is not null and price is not null and stock is not null
        and tax_rate is not null and max_quantity is not null and fulfillment_method is not null
        and accepts_buyer_returns is not null and license_confirmed_at is not null and published_at is not null
        and (
          (
            fulfillment_method = 'shipping'
            and shipping_fee_type is not null
            and (shipping_fee_type <> 'flat' or flat_shipping_fee is not null)
            and (shipping_fee_type <> 'regional' or (regional_size is not null and regional_cool is not null))
            and delivery_days is not null
            and (not accepts_delivery_date or preparation_days is not null)
          )
          or (
            fulfillment_method = 'pickup'
            and pickup_place is not null and cancellation_fee_percent is not null and preparation_days is not null
            and (preparation_days <> 0 or same_day_order_deadline is not null)
          )
        )
      )
    )
);

create index products_producer_id_idx on public.products (producer_id);

alter table public.products enable row level security;

-- 森びとは、自分の商品だけを読める(「読み書きできる範囲」の「生産者と商品」)。下書きも含む。
grant select on public.products to authenticated;

create policy products_select_own on public.products
  for select
  to authenticated
  using (producer_id = (select private.producer_current_producer_id()));

-- 書き込みの関数は、ログインしている森びとが、その人のログインの状態で呼ぶ(AUTH-040)。関数は、今のログインの状態が、役割が外れていない
-- 森びとのものであることを確かめ、その森びとの商品だけを書く(AUTH-039)。表への書き込みの権限がないため、定義した者(postgres)の権限で動かす。
-- ほかの森びとの商品の id を渡されたときは、記録にない商品と同じく not_found を返す(ほかの森びとの商品があるかを知らせないため)。
-- 入力の確かめは Next.js のアプリでも行い、ここでは表の決まり(check)で、もう一度確かめる(SYS-017)。

-- 保存と、コピーの結果。status: saved(保存した)、invalid(入力が決まりに合わない。公開した商品で、公開の条件を外す入力を含む)、
-- conflict(画面を開いたあとに、商品が変わった)、fulfillment_locked(公開した商品の受け渡しの方法を変えようとした)、
-- not_found(自分の商品にない)、not_producer(ログインを終えた、役割が外れていない森びとでない)。
-- product_id と version は、saved のときの商品の id と、保存したあとの版の番号である。
create type public.product_save_result as (
  status text,
  product_id uuid,
  version integer
);

-- 商品を保存する。p_product_id が空のときは、新しい下書きを作る。空でないときは、その商品を、渡した値で置き換える(渡さない値と空の値は、空にする)。
-- 下書きでは多くの項目が空のため、空でよい引数は、既定の値を空にする(値がないときは渡さない。送り先の住所の建物名と同じ形)。
-- 下書きは、必須の項目が空でも保存できる。公開した商品は、公開の条件を満たす値でだけ保存できる(products_published_check)。
-- 直すときは、画面を開いたときの版の番号(p_expected_version)を渡す。違うときは conflict を返し、保存しない。
-- 公開した商品は、受け渡しの方法を変えられない(fulfillment_locked)。変えるときは、コピーして別の商品にする(FR-312、FR-313)。
-- 受け渡しの方法が変わると、送料、キャンセル料、日の選び方が変わり、別の商品と同じになるためである。公開の条件のうち森びとの項目
-- (発送元の都道府県)を、公開の関数の1か所で確かめるだけで守れるためでもある。
-- 停止されている森びとも、すでにある商品を直せる(FR-018)。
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
  p_order_question text default null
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
  -- 真偽の値を空で渡されたときは、決まりに合わない入力とする(表の列は空を持てないため)。
  if p_no_hokkaido_okinawa is null or p_accepts_delivery_date is null or p_order_answer_required is null then
    return row('invalid', null, null)::public.product_save_result;
  end if;

  begin
    if p_product_id is null then
      insert into public.products (
        producer_id, name, description, price, stock, labeling, tax_rate, max_quantity, fulfillment_method,
        shipping_fee_type, flat_shipping_fee, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days,
        accepts_delivery_date, preparation_days, same_day_order_deadline, pickup_place, cancellation_fee_percent,
        accepts_buyer_returns, order_question, order_answer_required
      )
      values (
        v_producer_id, p_name, p_description, p_price, p_stock, p_labeling, p_tax_rate, p_max_quantity,
        p_fulfillment_method, p_shipping_fee_type, p_flat_shipping_fee, p_regional_size, p_regional_cool,
        p_no_hokkaido_okinawa, p_delivery_days, p_accepts_delivery_date, p_preparation_days,
        p_same_day_order_deadline, p_pickup_place, p_cancellation_fee_percent, p_accepts_buyer_returns,
        p_order_question, p_order_answer_required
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
  boolean, smallint, smallint, time, text, smallint, boolean, text
) to authenticated;

-- 下書きを公開する(出品。FR-036、TRN-046)。p_license_confirmed は、販売に必要な許可を確かめたというチェックである。
-- 返す値: published(公開した)、not_draft(下書きでない)、cannot_publish(新しく公開できない森びと)、
-- license_not_confirmed(許可を確かめたチェックがない)、legal_notice_missing(森びとの特定商取引法に基づく表記がない)、
-- shipping_origin_missing(発送する商品で、森びとの発送元の都道府県がない)、incomplete(商品の項目が公開の条件を満たさない)、
-- not_found、not_producer。
-- 確かめる順は、画面に示す順である。森びとの項目は、商品の画面では直せないため、商品の項目より先に示す。
create function public.product_publish(p_product_id uuid, p_license_confirmed boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_product public.products%rowtype;
  v_profile public.producer_profiles%rowtype;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;
  -- 同じ商品の保存と公開が同時に動いたときに、片方が終わるのを待たせる。
  select * into v_product
  from public.products
  where id = p_product_id
    and producer_id = v_producer_id
  for update;
  if not found then
    return 'not_found';
  end if;
  if v_product.status <> 'draft' then
    return 'not_draft';
  end if;
  if not private.product_producer_can_publish(v_producer_id) then
    return 'cannot_publish';
  end if;
  if p_license_confirmed is not true then
    return 'license_not_confirmed';
  end if;

  select * into v_profile
  from public.producer_profiles
  where producer_id = v_producer_id;
  if v_profile.seller_type is null then
    return 'legal_notice_missing';
  end if;
  if v_product.fulfillment_method = 'shipping' and v_profile.shipping_prefecture_code is null then
    return 'shipping_origin_missing';
  end if;

  begin
    update public.products
    set status = 'published',
        license_confirmed_at = now(),
        published_at = now(),
        updated_at = now()
    where id = p_product_id;
  exception
    when check_violation then
      return 'incomplete';
  end;
  return 'published';
end;
$$;

grant execute on function public.product_publish(uuid, boolean) to authenticated;

-- 販売を止める、または再開する(FR-033)。公開した商品だけ。止めても、すでにある注文は変えない(FR-216)。
-- 返す値: saved、not_published(公開した商品でない)、invalid(p_stopped が空)、not_found、not_producer。
create function public.product_set_sales_stopped(p_product_id uuid, p_stopped boolean)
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
  if p_stopped is null then
    return 'invalid';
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
  set sales_stopped = p_stopped,
      updated_at = now()
  where id = p_product_id;
  return 'saved';
end;
$$;

grant execute on function public.product_set_sales_stopped(uuid, boolean) to authenticated;

-- 商品をコピーして、同じ内容の下書きを作る(議事録_2026_1218)。販売に必要な許可を確かめた日時は、引き継がない(議事録_2026_1220)。
-- 公開と販売の停止の状態も、引き継がない(新しい下書きのため)。
create function public.product_copy(p_product_id uuid)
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
    accepts_buyer_returns, order_question, order_answer_required
  )
  select
    producer_id, name, description, price, stock, labeling, tax_rate, max_quantity, fulfillment_method,
    shipping_fee_type, flat_shipping_fee, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days,
    accepts_delivery_date, preparation_days, same_day_order_deadline, pickup_place, cancellation_fee_percent,
    accepts_buyer_returns, order_question, order_answer_required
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

grant execute on function public.product_copy(uuid) to authenticated;
