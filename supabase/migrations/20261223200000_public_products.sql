-- 購入者に見せる商品の読み取り(Issue #432。FR-031)。
-- 公開した商品を、ログインしていない人も読めるようにする。下書き、保管中の商品、役割が外れた森びとの商品は、だれにも見せない
-- (FR-163、FR-311、FR-325。「読み書きできる範囲」の「生産者と商品」)。
-- 「販売停止中」と「在庫切れ」の商品は、見せる(FR-034。TRN-042、TRN-047、TRN-049)。見せたうえで、注文を受け付けないことを示す。
-- 管理者の停止、答える期限での停止、商品の非公開は、まだ記録がない。それぞれを作る作業で、ここの条件に足す。

-- 森びとが、新しい注文を受け付けられるかを返す。役割が外れておらず、Stripe が支払いの受け付けを有効にしていることである
-- (「注文を受け付ける条件」の、森びとの条件。FR-011)。管理者の停止と、答える期限での停止は、停止を作る作業で、ここに足す。
-- 商品の一覧と商品ページの「販売停止中」の表示と、買える商品を先に並べる順に使う。購入手続きも、同じ関数で確かめる。
-- ログインしていない人は森びとの表を読めないため、定義した者(postgres)の権限で動かし、はい・いいえだけを返す。
-- Stripe のアカウントの ID、求められている情報、入金の状態は返さない。記録にない id には、いいえを返す。
create function public.producer_accepts_orders(p_producer_id uuid)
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
      and stripe_payments_enabled
  );
$$;

grant execute on function public.producer_accepts_orders(uuid) to anon, authenticated;

-- 公開した商品は、役割が外れていない森びとのものだけを、だれでも読める。
grant select on public.products to anon;

create policy products_select_public on public.products
  for select
  to anon, authenticated
  using (status = 'published' and private.producer_is_active(producer_id));

-- 一覧の並びに使う。公開した商品を、公開した日時の新しい順に読む。
create index products_published_at_idx on public.products (published_at desc) where status = 'published';

-- 購入者に見せる商品の一覧。商品の一覧(SCR-008)、森びとのページ(SCR-010)、トップページ、商品ページの下の「この森びとの商品」で使う。
-- 今買える商品(森びとが注文を受け付けられ、販売を止めておらず、在庫がある)を先に、販売停止中と在庫切れの商品を後ろに並べる。
-- 同じ組の中は、公開した日時の新しい順である。
--   p_producer_id: この森びとの商品だけにする。null のときは、すべての森びと。
--   p_only_available: true のときは、今買える商品だけにする。
--   p_exclude_product_id: この商品を除く(商品ページの下に、開いている商品を出さないため)。
--   p_limit、p_offset: 読む件数(1〜100)と、読み飛ばす件数。空のときは、1件と、0件(greatest は、空の値を除いて比べる)。
-- total_count は、条件に合う商品の全体の件数である(ページ送りに使う)。読み飛ばす件数が全体を超えると、行がなく、件数も返らない。
-- 呼んだ人の立場で動かす。ログインした森びとが呼んでも、自分の下書きと保管中の商品が混ざらないよう、条件をここにも書く。
create function public.product_list_public(
  p_producer_id uuid,
  p_only_available boolean,
  p_exclude_product_id uuid,
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  producer_id uuid,
  name text,
  price integer,
  stock integer,
  unit_label text,
  photo_path text,
  fulfillment_method text,
  shipping_fee_type text,
  flat_shipping_fee integer,
  regional_size smallint,
  regional_cool boolean,
  sales_stopped boolean,
  producer_accepts_orders boolean,
  published_at timestamptz,
  total_count bigint
)
language sql
stable
set search_path = ''
as $$
  with listed as (
    select p.*, public.producer_accepts_orders(p.producer_id) as accepts
    from public.products p
    where p.status = 'published'
      and private.producer_is_active(p.producer_id)
      and (p_producer_id is null or p.producer_id = p_producer_id)
      and (p_exclude_product_id is null or p.id <> p_exclude_product_id)
  ),
  marked as (
    select l.*, (l.accepts and not l.sales_stopped and l.stock > 0) as available
    from listed l
  )
  select
    m.id, m.producer_id, m.name, m.price, m.stock, m.unit_label, m.photo_paths[1], m.fulfillment_method,
    m.shipping_fee_type, m.flat_shipping_fee, m.regional_size, m.regional_cool, m.sales_stopped, m.accepts,
    m.published_at, count(*) over ()
  from marked m
  where m.available or not coalesce(p_only_available, false)
  order by m.available desc, m.published_at desc, m.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

grant execute on function public.product_list_public(uuid, boolean, uuid, integer, integer) to anon, authenticated;
