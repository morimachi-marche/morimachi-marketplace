-- トップページのセクション(Issue #436)。管理者が、見出しを付けて選んだ商品か生産者の並びを、トップページ(SCR-061)に示す。
-- セクションのデータを持つのは「管理者の機能」(SYS-041)である。商品と生産者は、持つモジュールの読み取り
-- (private.product_list_public_matching、private.producer_list_public_matching)で読む(SYS-043)。
-- セクションに出すのは、商品の一覧(SCR-008)に出ている商品と、生産者の一覧(SCR-063)に出ている生産者だけである。
-- 出す条件を、一覧と別に書かない。一覧に出す条件を変えたとき(管理者による停止を足すときなど)に、
-- トップページだけが古い条件のまま残らないようにするためである。

-- 一覧の中身の関数に、id での絞り込み(p_ids)を足す。条件と並ぶ順は、前(20261224180000_search.sql)と同じである。
--   p_ids: この id の商品だけにする。null のときは、絞り込まない。空の並びのときは、何も返さない。
create function private.product_list_public_matching(
  p_producer_id uuid,
  p_only_available boolean,
  p_exclude_product_id uuid,
  p_terms text[],
  p_ids uuid[],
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
      and (p_ids is null or p.id = any (p_ids))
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

grant execute on function private.product_list_public_matching(uuid, boolean, uuid, text[], uuid[], integer, integer)
  to anon, authenticated;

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
    p_producer_id, p_only_available, p_exclude_product_id, null, null, p_limit, p_offset
  );
$$;

create or replace function public.product_search_public(p_keyword text, p_limit integer, p_offset integer)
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
    null, false, null, private.search_terms(p_keyword), null, p_limit, p_offset
  ) m
  where private.search_terms(p_keyword) is not null;
$$;

drop function private.product_list_public_matching(uuid, boolean, uuid, text[], integer, integer);

--   p_ids: この id の生産者だけにする。null のときは、絞り込まない。空の並びのときは、何も返さない。
create function private.producer_list_public_matching(
  p_at timestamptz,
  p_terms text[],
  p_ids uuid[],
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
    and (p_ids is null or pg.producer_id = any (p_ids))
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

grant execute on function private.producer_list_public_matching(timestamptz, text[], uuid[], integer, integer)
  to anon, authenticated;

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
  select * from private.producer_list_public_matching(p_at, null, null, p_limit, p_offset);
$$;

create or replace function private.producer_search_public_at(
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
    p_at, private.search_terms(p_keyword), null, p_limit, p_offset
  ) m
  where private.search_terms(p_keyword) is not null;
$$;

drop function private.producer_list_public_matching(timestamptz, text[], integer, integer);

-- セクション。10個まで。見出しと、見出しの下の一言(任意)と、並べるものの種類(商品か生産者)を持つ。
-- 文字の項目の長さは、Next.js のアプリの確かめ(src/modules/admin/home-sections.ts)と同じにする(SYS-017)。
create table public.home_sections (
  id uuid primary key default gen_random_uuid(),
  -- 並べるものの種類。作ったあとは変えない(変えると、選んだものが種類と合わなくなるため。下の外部キーが止める)。
  kind text not null
    constraint home_sections_kind_check check (kind in ('product', 'producer')),
  heading text not null
    constraint home_sections_heading_check
      check (btrim(heading) = heading and char_length(heading) between 1 and 40 and heading !~ '[\r\n]'),
  -- 見出しの下の一言。ないときは、空の文字にする。
  note text not null default ''
    constraint home_sections_note_check
      check (btrim(note) = note and char_length(note) <= 80 and note !~ '[\r\n]'),
  -- トップページに並べる順。小さいものから並べる。削除で番号が空いても、詰めない。
  sort_order integer not null
    constraint home_sections_sort_order_check check (sort_order >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 順を変えるときは、ずれるセクションを1つの update で書き換える。文の終わりに確かめるため、後から確かめられる決まりにする。
  constraint home_sections_sort_order_key unique (sort_order) deferrable initially immediate,
  -- 下の表が、セクションの種類と合うものだけを持てるよう、id と種類の組を指させる。
  constraint home_sections_id_kind_key unique (id, kind)
);

-- セクションに並べるもの。1つのセクションに24件まで。商品か生産者の、どちらか1つを指す。
-- 同じ商品、同じ生産者は、1つのセクションに1回だけ入れられる。
-- 商品か生産者の行が消えたときは、ここからも消える。
create table public.home_section_items (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null,
  kind text not null,
  product_id uuid references public.products (id) on delete cascade,
  producer_id uuid references public.producers (id) on delete cascade,
  -- セクションの中で並べる順。小さいものから並べる。削除で番号が空いても、詰めない。
  sort_order integer not null
    constraint home_section_items_sort_order_check check (sort_order >= 1),
  created_at timestamptz not null default now(),
  constraint home_section_items_section_fkey
    foreign key (section_id, kind) references public.home_sections (id, kind) on delete cascade,
  constraint home_section_items_target_check check (
    (kind = 'product' and product_id is not null and producer_id is null)
    or (kind = 'producer' and producer_id is not null and product_id is null)
  ),
  constraint home_section_items_product_key unique (section_id, product_id),
  constraint home_section_items_producer_key unique (section_id, producer_id),
  constraint home_section_items_sort_order_key unique (section_id, sort_order) deferrable initially immediate
);

create index home_section_items_product_idx on public.home_section_items (product_id);
create index home_section_items_producer_idx on public.home_section_items (producer_id);

alter table public.home_sections enable row level security;
alter table public.home_section_items enable row level security;

-- 表を読めるのは、管理者だけである(AUTH-039)。ログインしていない人と会員には、表を読む権限を出さない。
-- 管理者が選んだが、公開されていない商品と生産者の有無を、外から読めないようにするためである。
-- トップページは、下の、だれでも呼べる読み取りの関数だけを通す。
-- 表への書き込みの権限は、どの立場にも出さない。管理者は、下の書き込みの関数で書く。
grant select on public.home_sections, public.home_section_items to authenticated;

create policy home_sections_select_admin on public.home_sections
  for select
  to authenticated
  using ((select private.account_current_admin_id()) is not null);

create policy home_section_items_select_admin on public.home_section_items
  for select
  to authenticated
  using ((select private.account_current_admin_id()) is not null);

-- 見出しと一言の形を確かめる(表の決まりと同じ)。
create function private.admin_home_section_text_is_valid(p_heading text, p_note text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    btrim(p_heading) = p_heading and char_length(p_heading) between 1 and 40 and p_heading !~ '[\r\n]'
    and btrim(p_note) = p_note and char_length(p_note) <= 80 and p_note !~ '[\r\n]',
    false
  );
$$;

revoke execute on function private.admin_home_section_text_is_valid(text, text) from public;

-- 商品か生産者が、今、一覧に出ているかを返す。セクションに足すときの確かめと、管理者の画面の表示に使う。
create function private.admin_home_section_target_is_listed(p_kind text, p_target_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case p_kind
    when 'product' then exists (
      select 1
      from private.product_list_public_matching(null, false, null, null, array[p_target_id], 1, 0)
    )
    when 'producer' then exists (
      select 1
      from private.producer_list_public_matching(now(), null, array[p_target_id], 1, 0)
    )
    else false
  end;
$$;

revoke execute on function private.admin_home_section_target_is_listed(text, uuid) from public;

-- 書き込みの関数は、どれも、次の順で動く。
-- (1) この画面が、ログインを終えた、外されていない管理者であることを確かめる(生産者の招待と同じ関数
--     producer_lock_signed_in_admin を使う)。オーナーとスタッフの両方を通す。
-- (2) セクションの書き込みを、1つのロック(pg_advisory_xact_lock)で順に並べる。2人の管理者が同時に操作しても、
--     10個と24件の上限と、並ぶ順を守るためである。押さえる順を1つにそろえるため、互いに待ち合って止まらない。
-- Next.js のアプリが、リクエストごとの検証(AUTH-030)のあと、管理用の鍵で呼ぶ(AUTH-041)。
-- 返す値の rejected は、この画面が、ログインを終えた管理者でないことを表す。

create function private.admin_lock_home_sections()
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('admin_home_sections', 0));
$$;

revoke execute on function private.admin_lock_home_sections() from public;

-- セクションを作る関数が返す値。section_id は、作ったセクションの id である(作らなかったときは null)。
create type public.admin_home_section_result as (
  status text,
  section_id uuid
);

-- セクションを作る。順は、いちばん後ろにする。
-- 返す値の status は、saved、invalid(種類、見出し、一言の形が違う)、limit_reached(すでに10個ある)、rejected。
create function public.admin_create_home_section(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_kind text,
  p_heading text,
  p_note text
)
returns public.admin_home_section_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id) is null then
    return row('rejected', null)::public.admin_home_section_result;
  end if;
  if p_kind is null or p_kind not in ('product', 'producer')
    or not private.admin_home_section_text_is_valid(p_heading, p_note) then
    return row('invalid', null)::public.admin_home_section_result;
  end if;

  perform private.admin_lock_home_sections();
  if (select count(*) from public.home_sections) >= 10 then
    return row('limit_reached', null)::public.admin_home_section_result;
  end if;

  insert into public.home_sections (kind, heading, note, sort_order)
  values (p_kind, p_heading, p_note, (select coalesce(max(sort_order), 0) + 1 from public.home_sections))
  returning id into v_id;
  return row('saved', v_id)::public.admin_home_section_result;
end;
$$;

revoke execute on function public.admin_create_home_section(uuid, uuid, text, text, text) from public;
grant execute on function public.admin_create_home_section(uuid, uuid, text, text, text) to service_role;

-- セクションの見出しと一言を変える。種類は変えられない。
-- 返す値は、saved、invalid、not_found、rejected。
create function public.admin_update_home_section(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_section_id uuid,
  p_heading text,
  p_note text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id) is null then
    return 'rejected';
  end if;
  if not private.admin_home_section_text_is_valid(p_heading, p_note) then
    return 'invalid';
  end if;

  perform private.admin_lock_home_sections();
  update public.home_sections
  set heading = p_heading, note = p_note, updated_at = now()
  where id = p_section_id;
  if not found then
    return 'not_found';
  end if;
  return 'saved';
end;
$$;

revoke execute on function public.admin_update_home_section(uuid, uuid, uuid, text, text) from public;
grant execute on function public.admin_update_home_section(uuid, uuid, uuid, text, text) to service_role;

-- セクションを削除する。並べたものも、一緒に消える。商品と生産者は、消えない。
-- 返す値は、deleted、not_found、rejected。
create function public.admin_delete_home_section(p_session_id uuid, p_auth_user_id uuid, p_section_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id) is null then
    return 'rejected';
  end if;

  perform private.admin_lock_home_sections();
  delete from public.home_sections where id = p_section_id;
  if not found then
    return 'not_found';
  end if;
  return 'deleted';
end;
$$;

revoke execute on function public.admin_delete_home_section(uuid, uuid, uuid) from public;
grant execute on function public.admin_delete_home_section(uuid, uuid, uuid) to service_role;

-- セクションを、並びの p_position 番目(1 から数える)に動かす。間のセクションは、1つずつずれる。順は、1 から詰めて振り直す。
-- 返す値は、moved、unchanged(すでにその位置にある)、invalid(位置が、1 からセクションの数までにない)、not_found、rejected。
create function public.admin_move_home_section(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_section_id uuid,
  p_position integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_from integer;
begin
  if public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id) is null then
    return 'rejected';
  end if;

  perform private.admin_lock_home_sections();
  select array_agg(id order by sort_order) into v_ids from public.home_sections;
  v_from := array_position(v_ids, p_section_id);
  if v_from is null then
    return 'not_found';
  end if;
  if p_position is null or p_position < 1 or p_position > cardinality(v_ids) then
    return 'invalid';
  end if;
  if v_from = p_position then
    return 'unchanged';
  end if;

  v_ids := array_remove(v_ids, p_section_id);
  v_ids := v_ids[1:p_position - 1] || p_section_id || v_ids[p_position:];
  update public.home_sections s
  set sort_order = o.position::integer
  from unnest(v_ids) with ordinality as o (id, position)
  where s.id = o.id
    and s.sort_order <> o.position;
  return 'moved';
end;
$$;

revoke execute on function public.admin_move_home_section(uuid, uuid, uuid, integer) from public;
grant execute on function public.admin_move_home_section(uuid, uuid, uuid, integer) to service_role;

-- セクションに、商品か生産者を足す。順は、いちばん後ろにする。p_target_id は、セクションの種類に合わせて、商品か生産者の id として読む。
-- 足せるのは、今、一覧に出ているものだけである(公開されていないものを、トップページに出すために選ぶことはないため)。
-- 返す値は、added、already_added(すでに入っている)、limit_reached(すでに24件ある)、
-- not_listed(一覧に出ていない。記録にない id も、これになる)、not_found(記録にないセクション)、rejected。
create function public.admin_add_home_section_item(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_section_id uuid,
  p_target_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
begin
  if public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id) is null then
    return 'rejected';
  end if;

  perform private.admin_lock_home_sections();
  select kind into v_kind from public.home_sections where id = p_section_id;
  if not found then
    return 'not_found';
  end if;
  if p_target_id is null or not private.admin_home_section_target_is_listed(v_kind, p_target_id) then
    return 'not_listed';
  end if;
  if exists (
    select 1
    from public.home_section_items
    where section_id = p_section_id
      and (product_id = p_target_id or producer_id = p_target_id)
  ) then
    return 'already_added';
  end if;
  if (select count(*) from public.home_section_items where section_id = p_section_id) >= 24 then
    return 'limit_reached';
  end if;

  insert into public.home_section_items (section_id, kind, product_id, producer_id, sort_order)
  values (
    p_section_id,
    v_kind,
    case when v_kind = 'product' then p_target_id end,
    case when v_kind = 'producer' then p_target_id end,
    (select coalesce(max(sort_order), 0) + 1 from public.home_section_items where section_id = p_section_id)
  );
  return 'added';
end;
$$;

revoke execute on function public.admin_add_home_section_item(uuid, uuid, uuid, uuid) from public;
grant execute on function public.admin_add_home_section_item(uuid, uuid, uuid, uuid) to service_role;

-- セクションから、並べたものを外す。商品と生産者は、消えない。
-- 返す値は、removed、not_found、rejected。
create function public.admin_remove_home_section_item(p_session_id uuid, p_auth_user_id uuid, p_item_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id) is null then
    return 'rejected';
  end if;

  perform private.admin_lock_home_sections();
  delete from public.home_section_items where id = p_item_id;
  if not found then
    return 'not_found';
  end if;
  return 'removed';
end;
$$;

revoke execute on function public.admin_remove_home_section_item(uuid, uuid, uuid) from public;
grant execute on function public.admin_remove_home_section_item(uuid, uuid, uuid) to service_role;

-- 並べたものを、そのセクションの中で、p_position 番目(1 から数える)に動かす。順は、1 から詰めて振り直す。
-- 返す値は、moved、unchanged、invalid、not_found、rejected。
create function public.admin_move_home_section_item(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_item_id uuid,
  p_position integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_section_id uuid;
  v_ids uuid[];
  v_from integer;
begin
  if public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id) is null then
    return 'rejected';
  end if;

  perform private.admin_lock_home_sections();
  select section_id into v_section_id from public.home_section_items where id = p_item_id;
  if not found then
    return 'not_found';
  end if;
  select array_agg(id order by sort_order) into v_ids
  from public.home_section_items
  where section_id = v_section_id;
  v_from := array_position(v_ids, p_item_id);
  if p_position is null or p_position < 1 or p_position > cardinality(v_ids) then
    return 'invalid';
  end if;
  if v_from = p_position then
    return 'unchanged';
  end if;

  v_ids := array_remove(v_ids, p_item_id);
  v_ids := v_ids[1:p_position - 1] || p_item_id || v_ids[p_position:];
  update public.home_section_items i
  set sort_order = o.position::integer
  from unnest(v_ids) with ordinality as o (id, position)
  where i.id = o.id
    and i.sort_order <> o.position;
  return 'moved';
end;
$$;

revoke execute on function public.admin_move_home_section_item(uuid, uuid, uuid, integer) from public;
grant execute on function public.admin_move_home_section_item(uuid, uuid, uuid, integer) to service_role;

-- セクションの、一覧に出ている商品を、管理者が決めた順に返す。下の、だれでも呼べる関数と、管理者の一覧の関数が使う。
--   p_section_id: このセクションだけにする。null のときは、すべてのセクション。
-- position は、セクションの中で、出ているものだけを 1 から数えた順である。section_total は、そのセクションで出ているものの数である。
-- セクションの表を読むため、定義した者(postgres)の権限で動かす。データの口(public)には出さない。
create function private.admin_home_section_listed_products(p_section_id uuid)
returns table (
  section_id uuid,
  item_position bigint,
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
  section_total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    row_number() over (partition by s.id order by i.sort_order),
    m.id, m.producer_id, m.name, m.price, m.stock, m.unit_label, m.photo_path, m.fulfillment_method,
    m.shipping_fee_type, m.flat_shipping_fee, m.regional_size, m.regional_cool, m.sales_stopped,
    m.producer_accepts_orders, m.published_at,
    count(*) over (partition by s.id)
  from public.home_sections s
  cross join lateral private.product_list_public_matching(
    null, false, null, null,
    coalesce(
      (select array_agg(x.product_id) from public.home_section_items x where x.section_id = s.id),
      '{}'::uuid[]
    ),
    24, 0
  ) m
  join public.home_section_items i on i.section_id = s.id and i.product_id = m.id
  where s.kind = 'product'
    and (p_section_id is null or s.id = p_section_id);
$$;

revoke execute on function private.admin_home_section_listed_products(uuid) from public;

-- セクションの、一覧に出ている生産者を、管理者が決めた順に返す。形は、上の商品の関数と同じである。
-- 画像は、カバー画像(販売するものに関わる画像)を返す。トップページのセクションに並べるのは、商品とサービスで、
-- 生産者を選んだセクションでも、生産者の顔やロゴ(プロフィール画像)ではなく、売っているものやサービスの画像を見せるためである。
-- カバー画像は、生産者のページの公開の条件に入っているため(FR-294)、一覧に出ている生産者は、必ず持つ。
-- プロフィール画像は、商品のカードと同じく、店の名前の横に小さく示すために返す。
create function private.admin_home_section_listed_producers(p_section_id uuid)
returns table (
  section_id uuid,
  item_position bigint,
  producer_id uuid,
  display_name text,
  offerings text,
  introduction_head text,
  cover_photo_path text,
  profile_photo_path text,
  section_total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    row_number() over (partition by s.id order by i.sort_order),
    m.producer_id, m.display_name, m.offerings, m.introduction_head, pg.cover_photo_path, m.profile_photo_path,
    count(*) over (partition by s.id)
  from public.home_sections s
  cross join lateral private.producer_list_public_matching(
    now(), null,
    coalesce(
      (select array_agg(x.producer_id) from public.home_section_items x where x.section_id = s.id),
      '{}'::uuid[]
    ),
    24, 0
  ) m
  join public.home_section_items i on i.section_id = s.id and i.producer_id = m.producer_id
  join public.producer_pages pg on pg.producer_id = m.producer_id
  where s.kind = 'producer'
    and (p_section_id is null or s.id = p_section_id);
$$;

revoke execute on function private.admin_home_section_listed_producers(uuid) from public;

-- トップページ(SCR-061)に出すセクションを、管理者が決めた順に返す。出すものが1件もないセクションは、返さない。
-- Next.js のアプリが、ログインしていない人の立場で呼ぶ(AUTH-040)。
-- セクションの表を読むため、定義した者(postgres)の権限で動かす。返すのは、トップページに出る内容だけである。
create function public.admin_list_home_sections_public()
returns table (
  section_id uuid,
  kind text,
  heading text,
  note text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.kind, s.heading, s.note
  from public.home_sections s
  where exists (select 1 from private.admin_home_section_listed_products(s.id))
    or exists (select 1 from private.admin_home_section_listed_producers(s.id))
  order by s.sort_order;
$$;

revoke execute on function public.admin_list_home_sections_public() from public;
grant execute on function public.admin_list_home_sections_public() to anon, authenticated;

-- セクションに出す商品を返す。
--   p_section_id: このセクションだけにする。null のときは、すべてのセクション(トップページ)。
--   p_per_section: セクションごとに返す数の上限(1〜24)。トップページは8、セクションのすべてを並べるページは24で呼ぶ。
create function public.admin_list_home_section_products_public(p_section_id uuid, p_per_section integer)
returns table (
  section_id uuid,
  item_position bigint,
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
  section_total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.*
  from private.admin_home_section_listed_products(p_section_id) l
  where l.item_position <= least(greatest(p_per_section, 1), 24)
  order by l.section_id, l.item_position;
$$;

revoke execute on function public.admin_list_home_section_products_public(uuid, integer) from public;
grant execute on function public.admin_list_home_section_products_public(uuid, integer) to anon, authenticated;

-- セクションに出す生産者を返す。引数は、上の商品の関数と同じである。
create function public.admin_list_home_section_producers_public(p_section_id uuid, p_per_section integer)
returns table (
  section_id uuid,
  item_position bigint,
  producer_id uuid,
  display_name text,
  offerings text,
  introduction_head text,
  cover_photo_path text,
  profile_photo_path text,
  section_total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.*
  from private.admin_home_section_listed_producers(p_section_id) l
  where l.item_position <= least(greatest(p_per_section, 1), 24)
  order by l.section_id, l.item_position;
$$;

revoke execute on function public.admin_list_home_section_producers_public(uuid, integer) from public;
grant execute on function public.admin_list_home_section_producers_public(uuid, integer) to anon, authenticated;

-- 管理者の画面のセクションの一覧。登録した数と、そのうちトップページに出ている数を返す。
-- 管理者が、自分のログインの状態で呼ぶ(AUTH-040)。管理者でない人には、何も返さない。
create function public.admin_list_home_sections()
returns table (
  section_id uuid,
  kind text,
  heading text,
  note text,
  item_count bigint,
  listed_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id, s.kind, s.heading, s.note,
    (select count(*) from public.home_section_items i where i.section_id = s.id),
    (select count(*) from private.admin_home_section_listed_products(s.id))
      + (select count(*) from private.admin_home_section_listed_producers(s.id))
  from public.home_sections s
  where private.account_current_admin_id() is not null
  order by s.sort_order;
$$;

revoke execute on function public.admin_list_home_sections() from public;
grant execute on function public.admin_list_home_sections() to authenticated;

-- 管理者の画面の、セクションに並べたものの一覧。一覧に出ていないものも返し、出ているかを listed で示す。
-- 商品は、公開していないものを管理者が表から読めないため、定義した者(postgres)の権限で読む。管理者でない人には、何も返さない。
-- name は、商品の名前か、生産者の表示名(ないときは空の文字)。photo_path は、商品の1枚目の写真か、生産者のカバー画像
-- (トップページのセクションに出す画像と同じ。ないときは null)。
create function public.admin_list_home_section_items(p_section_id uuid)
returns table (
  item_id uuid,
  target_id uuid,
  name text,
  photo_path text,
  listed boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id,
    coalesce(i.product_id, i.producer_id),
    coalesce(p.name, pp.display_name, ''),
    coalesce(p.photo_paths[1], pg.cover_photo_path),
    private.admin_home_section_target_is_listed(i.kind, coalesce(i.product_id, i.producer_id))
  from public.home_section_items i
  left join public.products p on p.id = i.product_id
  left join public.producer_profiles pp on pp.producer_id = i.producer_id
  left join public.producer_pages pg on pg.producer_id = i.producer_id
  where i.section_id = p_section_id
    and private.account_current_admin_id() is not null
  order by i.sort_order;
$$;

revoke execute on function public.admin_list_home_section_items(uuid) from public;
grant execute on function public.admin_list_home_section_items(uuid) to authenticated;
