-- 森びとの一覧(Issue #440。FR-296)と、公開の条件へのプロフィール画像の追加(FR-290、FR-294)。
-- 森びとの一覧のカードには、プロフィール画像を示す。カバー画像は、売っているものの画像のため、商品のカードと見分けられない。
-- そのため、プロフィール画像を、ページの公開の条件に加える。データを持つのは「生産者」である(SYS-034)。

-- 生産者のページを公開しているかを返す(FR-294)。条件に、プロフィール画像を足す。
-- 表示名、紹介文、売っているもの、カバー画像、プロフィール画像がそろい、生産者の役割が外れておらず、管理者が非公開にしていないとき。
-- ページの情報(producer_pages)と紹介の記事(producer_page_articles)の、だれでも読める行ごとの決まりは、どちらもこの関数を使う。
create or replace function private.producer_page_is_public(p_producer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.producers p
    join public.producer_profiles pp on pp.producer_id = p.id
    join public.producer_pages pg on pg.producer_id = p.id
    where p.id = p_producer_id
      and p.removed_at is null
      and pg.hidden_at is null
      and pp.display_name is not null
      and pg.introduction is not null
      and pg.offerings is not null
      and pg.cover_photo_path is not null
      and pg.profile_photo_path is not null
  );
$$;

-- 非公開を解いたときに残す「足りない項目」(ENT-037)に、プロフィール画像を足す。
alter table public.producer_page_hide_records
  drop constraint producer_page_hide_records_missing_fields_check,
  add constraint producer_page_hide_records_missing_fields_check
    check (missing_fields <@ array['display_name', 'offerings', 'cover_photo', 'profile_photo', 'introduction']);

-- 生産者のページの非公開を解く(FR-304〜FR-307)。変えるのは、足りない項目に、プロフィール画像を足すことだけである。
-- ほかは、前の定義(20261223150000_producer_page_hides.sql)と同じである。
create or replace function public.producer_admin_unhide_page(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_producer_id uuid,
  p_reason text
)
returns public.producer_page_hide_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_page public.producer_pages%rowtype;
  v_removed boolean;
  v_display_name text;
  v_missing text[];
  v_notification_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return row('rejected', '{}')::public.producer_page_hide_result;
  end if;

  if not private.producer_page_hide_reason_is_valid(p_reason) then
    return row('invalid_reason', '{}')::public.producer_page_hide_result;
  end if;

  select * into v_page
  from public.producer_pages
  where producer_id = p_producer_id
  for update;
  if not found then
    return row('not_found', '{}')::public.producer_page_hide_result;
  end if;

  if v_page.hidden_at is null then
    return row('not_hidden', '{}')::public.producer_page_hide_result;
  end if;

  update public.producer_pages
  set hidden_at = null
  where producer_id = p_producer_id;

  select removed_at is not null into v_removed
  from public.producers
  where id = p_producer_id;

  select display_name into v_display_name
  from public.producer_profiles
  where producer_id = p_producer_id;

  -- 並びは、生産者の情報の画面(SCR-039)の欄の順である。
  v_missing := array_remove(array[
    case when v_display_name is null then 'display_name' end,
    case when v_page.offerings is null then 'offerings' end,
    case when v_page.cover_photo_path is null then 'cover_photo' end,
    case when v_page.profile_photo_path is null then 'profile_photo' end,
    case when v_page.introduction is null then 'introduction' end
  ], null);

  if not v_removed then
    v_notification_id := gen_random_uuid();
    insert into public.sent_notifications (id, kind, recipient_producer_id)
    values (v_notification_id, 'producer_page_unhidden', p_producer_id);
  end if;

  insert into public.producer_page_hide_records (
    producer_id, action, reason, changed_by_admin_id, missing_fields, notification_id
  )
  values (p_producer_id, 'unhidden', p_reason, v_admin_id, v_missing, v_notification_id);

  return row(
    'unhidden',
    case when v_notification_id is null then '{}'::uuid[] else array[v_notification_id] end
  )::public.producer_page_hide_result;
end;
$$;

-- 森びとの一覧の並びを決める値。同じ日の間は同じ値で、日が変わると、森びとごとに別の値に変わる。
-- 日替わりにするのは、どの森びとも、上に並ぶ日があるようにするためである。開くたびに順を変えると、ページを送ったときに、
-- 同じ森びとが2回出たり、出ない森びとができたりする。
create function private.producer_list_order_key(p_producer_id uuid, p_day date)
returns text
language sql
stable
set search_path = ''
as $$
  select md5(p_producer_id::text || to_char(p_day, 'YYYYMMDD'));
$$;

grant execute on function private.producer_list_order_key(uuid, date) to anon, authenticated;

-- 森びとの一覧(FR-296)の中身。ページを公開している森びと(FR-294)を、p_at の時刻の日の、日替わりの順に返す。
-- 準備中のページ、管理者が非公開にしたページ(FR-301)、役割が外れた森びと(FR-163)は、返さない。
-- Stripe が支払いの受け付けを有効にしていない森びとは、返す(商品の一覧と同じ扱い)。
--   p_at: 並ぶ順を決める時刻。日は、日本時間で数える。
--   p_limit、p_offset: 読む件数(1〜100)と、読み飛ばす件数。空のときは、1件と、0件(greatest は、空の値を除いて比べる)。
-- introduction_head は、紹介文の冒頭である。改行と続いた空白を1つの空白にし、120文字までを返す(カードには、2行までを示す)。
-- total_count は、公開している森びとの全体の人数である(ページ送りに使う)。読み飛ばす件数が全体を超えると、行がなく、人数も返らない。
-- 呼んだ人の立場で動かす。ログインした森びとや管理者が呼んでも、準備中のページが混ざらないよう、公開の条件をここにも書く。
-- 時刻を受け取る形にするのは、日の変わり目と並ぶ順を、決まった時刻で確かめるためである。データの口(public)には出さない。
create function private.producer_list_public_at(p_at timestamptz, p_limit integer, p_offset integer)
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
  order by
    private.producer_list_order_key(pg.producer_id, (p_at at time zone 'Asia/Tokyo')::date),
    pg.producer_id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

grant execute on function private.producer_list_public_at(timestamptz, integer, integer) to anon, authenticated;

-- 森びとの一覧(SCR-063。FR-296)。今の時刻の日の順で返す。Next.js のアプリが、ログインしていない人の立場で呼ぶ(AUTH-040)。
create function public.producer_list_public(p_limit integer, p_offset integer)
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
  select * from private.producer_list_public_at(now(), p_limit, p_offset);
$$;

grant execute on function public.producer_list_public(integer, integer) to anon, authenticated;
