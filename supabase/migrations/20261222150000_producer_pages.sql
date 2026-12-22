-- 生産者のページの情報(Issue #365。FR-014、FR-289、FR-290、FR-292〜FR-294、FR-332)。
-- 今の公開の情報の表(producer_profiles)は、役割が外れていない生産者の行を、だれでも読める。特定商取引法に基づく表記と、
-- 送料を求めるための項目は、ページが準備中でも要るためである。ページの中身を同じ表に置くと、準備中のページの中身も読めてしまう。
-- そのため、ページの中身だけを別の表に置き、公開の条件(FR-294)がそろった行だけを、だれでも読めるようにする(AUTH-039)。
-- 表示名は、表記のページと生産者の画面でも使うため、今の表に残す。紹介文は、新しい表に写す。
-- 文字の項目の長さと形は、Next.js のアプリの確かめ(src/modules/producer/page.ts、page-links.ts)と同じにする(SYS-017)。

create table public.producer_pages (
  producer_id uuid primary key references public.producers (id) on delete cascade,
  -- 紹介文(FR-014)。改行を入れられる。
  introduction text
    constraint producer_pages_introduction_check
      check (btrim(introduction) = introduction and char_length(introduction) between 1 and 2000),
  -- 売っているもの(FR-332)。生産者の一覧にも示す1行。
  offerings text
    constraint producer_pages_offerings_check
      check (btrim(offerings) = offerings and char_length(offerings) between 1 and 30 and offerings !~ '[\r\n]'),
  -- 画像の場所(FR-289、FR-290)。画像そのものは、ファイルの保存(producer-photos)に置く(SYS-015)。
  -- ほかの生産者が送った画像を使わせないため、自分の id の下の場所だけを通す。
  cover_photo_path text
    constraint producer_pages_cover_photo_path_check
      check (cover_photo_path ~ ('^' || producer_id::text || '/[0-9a-f-]{36}\.jpg$')),
  profile_photo_path text
    constraint producer_pages_profile_photo_path_check
      check (profile_photo_path ~ ('^' || producer_id::text || '/[0-9a-f-]{36}\.jpg$')),
  -- 店の情報(FR-292)。どれも、入れなくてよい。
  shop_address text
    constraint producer_pages_shop_address_check
      check (btrim(shop_address) = shop_address and char_length(shop_address) between 1 and 100 and shop_address !~ '[\r\n]'),
  business_hours text
    constraint producer_pages_business_hours_check
      check (btrim(business_hours) = business_hours and char_length(business_hours) between 1 and 100
        and business_hours !~ '[\r\n]'),
  closed_days text
    constraint producer_pages_closed_days_check
      check (btrim(closed_days) = closed_days and char_length(closed_days) between 1 and 50 and closed_days !~ '[\r\n]'),
  -- SNS とウェブサイトのリンク(FR-292、FR-293)。アカウントの名前(ID)で入れられたものも、アプリが URL に直してから渡す。
  -- どれも https:// で始まり、SNS は、そのサービスのドメインの URL だけを通す。
  instagram_url text
    constraint producer_pages_instagram_url_check
      check (instagram_url ~ '^https://www\.instagram\.com/[A-Za-z0-9._]{1,30}/$'),
  -- LINE 公式アカウントだけを通す。個人のアカウントを、だれでも見られるページに載せないためである。
  line_url text
    constraint producer_pages_line_url_check
      check (line_url ~ '^https://(line\.me/R/ti/p/%40[a-z0-9._-]{1,30}|lin\.ee/[A-Za-z0-9_-]{1,50}|page\.line\.me/[A-Za-z0-9._-]{1,50})$'),
  x_url text
    constraint producer_pages_x_url_check check (x_url ~ '^https://x\.com/[A-Za-z0-9_]{1,15}$'),
  facebook_url text
    constraint producer_pages_facebook_url_check
      check (char_length(facebook_url) <= 500
        and facebook_url ~ '^https://www\.facebook\.com/([A-Za-z0-9._~%/:@+-]+|profile\.php\?id=[0-9]+)$'),
  website_url text
    constraint producer_pages_website_url_check
      check (char_length(website_url) <= 500
        and website_url ~ '^https://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]+)?/[!-~]*$'),
  updated_at timestamptz not null default now()
);

alter table public.producer_pages enable row level security;

-- 生産者のページを公開しているかを返す(FR-294)。表示名、紹介文、売っているもの、カバー画像がそろい、生産者の役割が外れていないとき。
-- 行ごとの決まりの中で使う。定義した者の権限で動くため、中で読む表の行ごとの決まりは働かない。
create function private.producer_page_is_public(p_producer_id uuid)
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
      and pp.display_name is not null
      and pg.introduction is not null
      and pg.offerings is not null
      and pg.cover_photo_path is not null
  );
$$;

grant execute on function private.producer_page_is_public(uuid) to anon, authenticated;

-- 読めるのは、公開しているページを、だれでも。準備中のページは、その生産者と管理者だけ。
-- 表への書き込みの権限は、どの立場にも出さない。生産者は、下の書き込みの関数で、自分の行だけを書く。
grant select on public.producer_pages to anon, authenticated;

create policy producer_pages_select_public on public.producer_pages
  for select
  to anon, authenticated
  using (private.producer_page_is_public(producer_id));

create policy producer_pages_select_own on public.producer_pages
  for select
  to authenticated
  using (producer_id = (select private.producer_current_producer_id()));

create policy producer_pages_select_admin on public.producer_pages
  for select
  to authenticated
  using ((select private.account_current_admin_id()) is not null);

-- 生産者の役割が付いたときに、項目が空のまま行を作る(producer_profiles と同じ形)。
create function public.producer_pages_create_row()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.producer_pages (producer_id) values (new.id);
  return new;
end;
$$;

create trigger producer_pages_create_row
  after insert on public.producers
  for each row
  execute function public.producer_pages_create_row();

-- 今いる生産者(役割が外れた生産者を含む)の行を作り、紹介文を写す。
insert into public.producer_pages (producer_id, introduction)
select producer_id, introduction from public.producer_profiles;

-- 前の紹介文の列(producer_profiles.introduction)と、前の保存の関数(producer_save_page)は、ここでは消さない。
-- マイグレーションを適用してから、新しいコードを公開するまでの間、適用前のコードが、この列を読み、この関数を呼ぶためである
-- (開発の進め方(CONTRIBUTING.md)の「マイグレーションの適用」)。列と関数は、新しいコードを本番に公開したあとの、別のマイグレーションで消す。
-- その間に前の関数で保存された紹介文が、新しい表にも入るように、前の関数を、両方に書く形に直す。
create or replace function public.producer_save_page(
  p_display_name text default null,
  p_introduction text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  -- 新しい保存の関数と同じ順(ページの情報の表、生産者の情報の表)で行を押さえる。順が違うと、同時に動いたときに、互いに待ち合って止まる。
  perform 1 from public.producer_pages where producer_id = v_producer_id for update;

  begin
    update public.producer_profiles
    set display_name = p_display_name,
        introduction = p_introduction,
        updated_at = now()
    where producer_id = v_producer_id;
    if not found then
      raise exception 'producer_profile_missing';
    end if;
    update public.producer_pages
    set introduction = p_introduction,
        updated_at = now()
    where producer_id = v_producer_id;
  exception
    when check_violation then
      return 'invalid';
  end;
  return 'saved';
end;
$$;

-- 生産者のページの画像を置く場所。だれでも見てよいため、公開の場所にする。URL は推測できない名前にする(SYS-025)。
-- 商品の写真(product-photos)と分けるのは、使われていない画像を消す処理が、データを持つモジュールごとに動くためである(OPS-043)。
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('producer-photos', 'producer-photos', true, 10485760, array['image/jpeg']);

-- 生産者は、自分の id の下にだけ、画像を置ける(商品の写真と同じ)。読む、書き換える、消す決まりは作らない。
create policy producer_photos_insert_own on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'producer-photos'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
    and split_part(name, '/', 1) = (select private.producer_current_producer_id())::text
  );

-- 新しく登録する画像が、ファイルの保存にあるかを返す。置いてから23時間を過ぎた画像は、ないものとして扱う。
-- 使われていない画像は、1日を過ぎると消されるため(OPS-043)、消される直前の画像を登録させないためである。
create function private.producer_new_photo_exists(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'producer-photos'
      and o.name = p_path
      and o.created_at > now() - interval '23 hours'
  );
$$;

-- 書き込みの関数の形は、20261209030000_producer_profiles.sql の書き込みの関数と同じである。

-- ページに載せること(表示名、売っているもの、紹介文、カバー画像、プロフィール画像)を保存する(FR-014、FR-289、FR-290、FR-332)。
-- どれも、渡さないと空にする。公開の条件がそろわない値も保存でき、そのときはページが準備中になる(FR-294)。
-- 返す値は、saved、invalid、not_producer のほかに、新しく登録する画像がないときの cover_photo_missing、profile_photo_missing。
-- 名前は、前の保存の関数(producer_save_page)と分ける。同じ名前にすると、データの口が、どちらを呼ぶかを決められない。
create function public.producer_save_page_content(
  p_display_name text default null,
  p_offerings text default null,
  p_introduction text default null,
  p_cover_photo_path text default null,
  p_profile_photo_path text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_cover_photo_path text;
  v_profile_photo_path text;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  -- 同じ生産者の保存が同時に動いたときに、片方が終わるのを待たせる。
  select cover_photo_path, profile_photo_path
  into v_cover_photo_path, v_profile_photo_path
  from public.producer_pages
  where producer_id = v_producer_id
  for update;
  if not found then
    raise exception 'producer_page_missing';
  end if;

  -- すでに登録している画像は、確かめない(置いてから時間がたっていてよい)。
  if p_cover_photo_path is distinct from v_cover_photo_path
    and p_cover_photo_path is not null
    and not private.producer_new_photo_exists(p_cover_photo_path) then
    return 'cover_photo_missing';
  end if;
  if p_profile_photo_path is distinct from v_profile_photo_path
    and p_profile_photo_path is not null
    and not private.producer_new_photo_exists(p_profile_photo_path) then
    return 'profile_photo_missing';
  end if;

  begin
    update public.producer_pages
    set introduction = p_introduction,
        offerings = p_offerings,
        cover_photo_path = p_cover_photo_path,
        profile_photo_path = p_profile_photo_path,
        updated_at = now()
    where producer_id = v_producer_id;
    update public.producer_profiles
    set display_name = p_display_name,
        updated_at = now()
    where producer_id = v_producer_id;
    if not found then
      raise exception 'producer_profile_missing';
    end if;
  exception
    when check_violation then
      return 'invalid';
  end;
  return 'saved';
end;
$$;

grant execute on function public.producer_save_page_content(text, text, text, text, text) to authenticated;

-- 店の情報と、SNS とウェブサイトのリンクを保存する(FR-292、FR-293)。どれも、渡さないと空にする。
create function public.producer_save_shop(
  p_shop_address text default null,
  p_business_hours text default null,
  p_closed_days text default null,
  p_instagram_url text default null,
  p_line_url text default null,
  p_x_url text default null,
  p_facebook_url text default null,
  p_website_url text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  begin
    update public.producer_pages
    set shop_address = p_shop_address,
        business_hours = p_business_hours,
        closed_days = p_closed_days,
        instagram_url = p_instagram_url,
        line_url = p_line_url,
        x_url = p_x_url,
        facebook_url = p_facebook_url,
        website_url = p_website_url,
        updated_at = now()
    where producer_id = v_producer_id;
  exception
    when check_violation then
      return 'invalid';
  end;
  if not found then
    raise exception 'producer_page_missing';
  end if;
  return 'saved';
end;
$$;

grant execute on function public.producer_save_shop(text, text, text, text, text, text, text, text) to authenticated;

-- どの生産者のページにも使われておらず、置いてから1日を過ぎた画像の場所を返す(OPS-043)。古いものから、p_limit 件まで。
-- 消すのは、呼んだ側が、ファイルの保存の操作で行う(表の行だけを消すと、ファイルが残るため)。
create function public.producer_list_unused_photos(p_limit integer)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'producer-photos'
    and o.created_at < now() - interval '1 day'
    and not exists (
      select 1
      from public.producer_pages pg
      where o.name in (pg.cover_photo_path, pg.profile_photo_path)
    )
  order by o.created_at, o.name
  limit p_limit;
$$;

grant execute on function public.producer_list_unused_photos(integer) to service_role;
