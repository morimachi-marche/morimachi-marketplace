-- 商品と森びとの検索(Issue #442。FR-297、FR-298)。
-- 探す対象は、商品の一覧(SCR-008)に出ている商品と、森びとの一覧(SCR-063)に出ている森びとだけである。
-- そのため、一覧の関数と検索の関数は、同じ中身の関数を使い、一覧に出す条件と並ぶ順を、1か所だけに書く。
-- 一覧に出す条件を変えたとき(管理者による停止を足すときなど)に、検索の結果だけが古い条件のまま残らないようにするためである。
-- 商品のデータを持つのは「商品と送料」(SYS-035)、森びとのデータを持つのは「生産者」(SYS-034)である。

-- 検索の言葉を、空白で区切った言葉の並びにする。全角の空白でも区切る。
-- 次のときは、null を返す(検索の関数は、null のとき、何も返さない)。
--   言葉がない(空、空白だけ)。全体が50文字を超える。区切った言葉が5つを超える。
-- 上限を置くのは、ログインしていない人が呼べる関数で、長い言葉や多くの言葉の、重い検索を送り続けられないようにするためである。
create function private.search_terms(p_keyword text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  with split as (
    select array_remove(regexp_split_to_array(p_keyword, '[[:space:]　]+'), '') as terms
  )
  select case
    when p_keyword is null then null
    when char_length(p_keyword) > 50 then null
    when cardinality(terms) = 0 then null
    when cardinality(terms) > 5 then null
    else terms
  end
  from split;
$$;

grant execute on function private.search_terms(text) to anon, authenticated;

-- 文に、言葉が含まれるかを返す。英字の大文字と小文字は区別しない。
-- 「%」「_」「\」は、文字として探す(「%」だけの検索で、すべてが見つからないようにするため)。文が空(null)のときは、含まれないと返す。
create function private.search_text_contains(p_text text, p_term text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_text ilike
      '%' || replace(replace(replace(p_term, '\', '\\'), '%', '\%'), '_', '\_') || '%',
    false
  );
$$;

grant execute on function private.search_text_contains(text, text) to anon, authenticated;

-- 購入者に見せる商品の一覧の中身。public.product_list_public(一覧)と、public.product_search_public(検索)が使う。
-- 条件と並ぶ順は、前の public.product_list_public(20261223200000_public_products.sql)と同じである。足したのは、言葉での絞り込みだけである。
--   p_terms: 検索の言葉の並び。すべての言葉が、名前か説明のどちらかに含まれる商品だけにする(FR-297)。null のときは、絞り込まない。
create function private.product_list_public_matching(
  p_producer_id uuid,
  p_only_available boolean,
  p_exclude_product_id uuid,
  p_terms text[],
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
      and (
        p_terms is null
        or not exists (
          select 1
          from unnest(p_terms) as t (term)
          where not (
            private.search_text_contains(p.name, t.term)
            or private.search_text_contains(p.description, t.term)
          )
        )
      )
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

grant execute on function private.product_list_public_matching(uuid, boolean, uuid, text[], integer, integer)
  to anon, authenticated;

-- 購入者に見せる商品の一覧(SCR-008 など)。引数と返す値は、前と同じである。中身を、上の関数に移した。
create or replace function public.product_list_public(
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
  select *
  from private.product_list_public_matching(
    p_producer_id, p_only_available, p_exclude_product_id, null, p_limit, p_offset
  );
$$;

-- 商品の検索(SCR-064。FR-297)。商品の一覧に出ている商品のうち、検索の言葉のすべてが、名前か説明に含まれる商品を返す。
-- 並ぶ順は、商品の一覧と同じである。検索の言葉が受け付けられないとき(private.search_terms が null)は、何も返さない。
-- 販売停止中と在庫切れの商品は、商品の一覧に出ているため、結果にも出る。
create function public.product_search_public(p_keyword text, p_limit integer, p_offset integer)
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
  select m.*
  from private.product_list_public_matching(
    null, false, null, private.search_terms(p_keyword), p_limit, p_offset
  ) m
  where private.search_terms(p_keyword) is not null;
$$;

grant execute on function public.product_search_public(text, integer, integer) to anon, authenticated;

-- 森びとの一覧の中身。private.producer_list_public_at(一覧)と、private.producer_search_public_at(検索)が使う。
-- 条件と並ぶ順は、前の private.producer_list_public_at(20261224150000_producer_list_public.sql)と同じである。
-- 足したのは、言葉での絞り込みだけである。
--   p_terms: 検索の言葉の並び。すべての言葉が、表示名、売っているもの、紹介文、紹介の記事の見出しと本文の、どれかに含まれる
--            森びとだけにする(FR-297)。言葉ごとに、含まれる場所が違ってもよい。null のときは、絞り込まない。
create function private.producer_list_public_matching(
  p_at timestamptz,
  p_terms text[],
  p_limit integer,
  p_offset integer
)
returns table (
  producer_id uuid,
  display_name text,
  offerings text,
  introduction_head text,
  profile_photo_path text,
  total_count bigint
)
language sql
stable
set search_path = ''
as $$
  select
    pg.producer_id,
    pp.display_name,
    pg.offerings,
    left(regexp_replace(pg.introduction, '\s+', ' ', 'g'), 120),
    pg.profile_photo_path,
    count(*) over ()
  from public.producer_pages pg
  join public.producer_profiles pp on pp.producer_id = pg.producer_id
  where private.producer_page_is_public(pg.producer_id)
    and (
      p_terms is null
      or not exists (
        select 1
        from unnest(p_terms) as t (term)
        where not (
          private.search_text_contains(pp.display_name, t.term)
          or private.search_text_contains(pg.offerings, t.term)
          or private.search_text_contains(pg.introduction, t.term)
          or exists (
            select 1
            from public.producer_page_articles a
            where a.producer_id = pg.producer_id
              and (
                private.search_text_contains(a.heading, t.term)
                or private.search_text_contains(a.body, t.term)
              )
          )
        )
      )
    )
  order by
    private.producer_list_order_key(pg.producer_id, (p_at at time zone 'Asia/Tokyo')::date),
    pg.producer_id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

grant execute on function private.producer_list_public_matching(timestamptz, text[], integer, integer)
  to anon, authenticated;

-- 森びとの一覧(FR-296)の中身。引数と返す値は、前と同じである。中身を、上の関数に移した。
create or replace function private.producer_list_public_at(p_at timestamptz, p_limit integer, p_offset integer)
returns table (
  producer_id uuid,
  display_name text,
  offerings text,
  introduction_head text,
  profile_photo_path text,
  total_count bigint
)
language sql
stable
set search_path = ''
as $$
  select * from private.producer_list_public_matching(p_at, null, p_limit, p_offset);
$$;

-- 森びとの検索の中身。森びとの一覧に出ている森びとのうち、検索の言葉のすべてが含まれる森びとを、p_at の時刻の日の、日替わりの順に返す。
-- 検索の言葉が受け付けられないとき(private.search_terms が null)は、何も返さない。
-- 時刻を受け取る形にするのは、並ぶ順を、決まった時刻で確かめるためである。データの口(public)には出さない。
create function private.producer_search_public_at(
  p_at timestamptz,
  p_keyword text,
  p_limit integer,
  p_offset integer
)
returns table (
  producer_id uuid,
  display_name text,
  offerings text,
  introduction_head text,
  profile_photo_path text,
  total_count bigint
)
language sql
stable
set search_path = ''
as $$
  select m.*
  from private.producer_list_public_matching(
    p_at, private.search_terms(p_keyword), p_limit, p_offset
  ) m
  where private.search_terms(p_keyword) is not null;
$$;

grant execute on function private.producer_search_public_at(timestamptz, text, integer, integer)
  to anon, authenticated;

-- 森びとの検索(SCR-064。FR-297)。今の時刻の日の順で返す。Next.js のアプリが、ログインしていない人の立場で呼ぶ(AUTH-040)。
create function public.producer_search_public(p_keyword text, p_limit integer, p_offset integer)
returns table (
  producer_id uuid,
  display_name text,
  offerings text,
  introduction_head text,
  profile_photo_path text,
  total_count bigint
)
language sql
stable
set search_path = ''
as $$
  select * from private.producer_search_public_at(now(), p_keyword, p_limit, p_offset);
$$;

grant execute on function public.producer_search_public(text, integer, integer) to anon, authenticated;
