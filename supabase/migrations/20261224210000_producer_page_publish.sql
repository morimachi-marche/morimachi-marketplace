-- 生産者が、自分のページを公開し、準備中に戻す(Issue #445。FR-294、FR-334、FR-335)。
-- これまでは、公開の5つの項目(表示名、紹介文、売っているもの、カバー画像、プロフィール画像)がそろって保存した時点で、
-- ページが公開されていた。生産者が公開を決める操作がなく、書きかけの内容が公開されることがあり、自分で下げることもできなかった。
-- 公開した日時を持ち、生産者が「公開する」を押したページだけを公開する。データを持つのは「生産者」である(SYS-034)。

-- 公開した日時。空は準備中である。今あるページは、すべて準備中から始まる(検証と本番に、公開中のページはない)。
-- 公開中のページは、公開の項目を空にできない(FR-294)。表示名は別の表(producer_profiles)にあるため、下のトリガーで守る。
alter table public.producer_pages
  add column published_at timestamptz,
  add constraint producer_pages_published_content_check
    check (
      published_at is null
      or (
        introduction is not null
        and offerings is not null
        and cover_photo_path is not null
        and profile_photo_path is not null
      )
    );

-- 公開中のページの表示名は、空にできない(FR-294)。前の保存の関数(producer_save_page)など、どの書き込みにも働くように、
-- 表のトリガーで断る。書き込みの関数が「入力が決まりに合わない」と返せるように、表の決まりと同じエラー(check_violation)にする。
-- ページの情報の表を読むため、定義した者(postgres)の権限で動かす。
create function private.producer_reject_empty_display_name_while_public()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.producer_pages where producer_id = new.producer_id and published_at is not null
  ) then
    raise exception 'producer_page_public_display_name_required'
      using errcode = 'check_violation',
        detail = '公開中のページの表示名は、空にできない(FR-294)';
  end if;
  return new;
end;
$$;

revoke execute on function private.producer_reject_empty_display_name_while_public() from public;

create trigger producer_profiles_reject_empty_display_name_while_public
  before update on public.producer_profiles
  for each row
  when (new.display_name is null)
  execute function private.producer_reject_empty_display_name_while_public();

-- 生産者のページを公開しているかを返す(FR-294)。条件に、生産者が公開したこと(公開した日時)を足す。
-- 生産者が公開し、表示名、紹介文、売っているもの、カバー画像、プロフィール画像がそろい、生産者の役割が外れておらず、
-- 管理者が非公開にしていないとき。5つの項目は、公開中は空にできないが、ここでも確かめる(2つ目の守り)。
-- ページの情報、紹介の記事の行ごとの決まりと、生産者の一覧、検索は、どれもこの関数を使う。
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
      and pg.published_at is not null
      and pp.display_name is not null
      and pg.introduction is not null
      and pg.offerings is not null
      and pg.cover_photo_path is not null
      and pg.profile_photo_path is not null
  );
$$;

-- プロフィール(表示名、売っているもの、紹介文、カバー画像、プロフィール画像)を保存する(FR-014、FR-289、FR-290、FR-332)。
-- 変えるのは、公開中のページで、公開の項目を空にする保存を断ることだけである(public_field_required を返す。FR-294)。
-- 保存しても、ページは公開されない。公開は、下の producer_publish_page で行う。
-- 準備中のページは、これまでどおり、どの項目も空で保存できる。ほかは、前の定義(20261222150000_producer_pages.sql)と同じである。
create or replace function public.producer_save_page_content(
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
  v_published_at timestamptz;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  -- 同じ生産者の保存が同時に動いたときに、片方が終わるのを待たせる。
  select cover_photo_path, profile_photo_path, published_at
  into v_cover_photo_path, v_profile_photo_path, v_published_at
  from public.producer_pages
  where producer_id = v_producer_id
  for update;
  if not found then
    raise exception 'producer_page_missing';
  end if;

  if v_published_at is not null
    and (
      p_display_name is null
      or p_offerings is null
      or p_introduction is null
      or p_cover_photo_path is null
      or p_profile_photo_path is null
    ) then
    return 'public_field_required';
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

-- 公開する関数が返す値。missing_fields は、status が missing のときの、足りない公開の項目である(ほかは空の並び)。
-- 値は、非公開の記録の「足りない項目」(producer_page_hide_records.missing_fields)と同じ名前にする。
create type public.producer_page_publish_result as (
  status text,
  missing_fields text[]
);

-- 生産者が、自分のページを公開する(SCR-039。FR-334)。だれのページかは、ログインの状態から決め、引数では受け取らない
-- (ほかの生産者のページを公開できないようにするため)。
-- (1) 最初に、生産者のページの情報の行を押さえる(保存、管理者の非公開、役割が外れたときの削除と同じ行)。
-- (2) 管理者が非公開にしている間は、公開できない(FR-304。非公開を解けるのは、管理者だけである)。
-- (3) 公開の5つの項目がそろっていないときは、公開せず、足りない項目を返す。並びは、生産者の情報の画面(SCR-039)の欄の順である。
-- 返す値: status は published(公開した)、already_public(すでに公開している)、hidden(管理者が非公開にしている)、
-- missing(項目が足りない)、not_producer(役割が外れていない生産者でない)。
-- 行を書くため、定義した者(postgres)の権限で動かす。
create function public.producer_publish_page()
returns public.producer_page_publish_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_page public.producer_pages%rowtype;
  v_display_name text;
  v_missing text[];
begin
  if v_producer_id is null then
    return row('not_producer', '{}')::public.producer_page_publish_result;
  end if;

  select * into v_page
  from public.producer_pages
  where producer_id = v_producer_id
  for update;
  if not found then
    raise exception 'producer_page_missing';
  end if;

  if v_page.hidden_at is not null then
    return row('hidden', '{}')::public.producer_page_publish_result;
  end if;

  if v_page.published_at is not null then
    return row('already_public', '{}')::public.producer_page_publish_result;
  end if;

  select display_name into v_display_name
  from public.producer_profiles
  where producer_id = v_producer_id;

  v_missing := array_remove(array[
    case when v_display_name is null then 'display_name' end,
    case when v_page.offerings is null then 'offerings' end,
    case when v_page.cover_photo_path is null then 'cover_photo' end,
    case when v_page.profile_photo_path is null then 'profile_photo' end,
    case when v_page.introduction is null then 'introduction' end
  ], null);
  if cardinality(v_missing) > 0 then
    return row('missing', v_missing)::public.producer_page_publish_result;
  end if;

  update public.producer_pages
  set published_at = now()
  where producer_id = v_producer_id;

  return row('published', '{}')::public.producer_page_publish_result;
end;
$$;

revoke execute on function public.producer_publish_page() from public;
grant execute on function public.producer_publish_page() to authenticated;

-- 生産者が、公開中の自分のページを、準備中に戻す(SCR-039。FR-335)。内容は消さない。もう一度、公開できる。
-- 呼び方と、(1) は、公開する関数と同じである。管理者が非公開にしている間は、受け付けない(お客さんの表示が変わらないため)。
-- 返す値: unpublished(準備中に戻した)、not_public(公開していない)、hidden(管理者が非公開にしている)、
-- not_producer(役割が外れていない生産者でない)。
create function public.producer_unpublish_page()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_page public.producer_pages%rowtype;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  select * into v_page
  from public.producer_pages
  where producer_id = v_producer_id
  for update;
  if not found then
    raise exception 'producer_page_missing';
  end if;

  if v_page.hidden_at is not null then
    return 'hidden';
  end if;

  if v_page.published_at is null then
    return 'not_public';
  end if;

  update public.producer_pages
  set published_at = null
  where producer_id = v_producer_id;

  return 'unpublished';
end;
$$;

revoke execute on function public.producer_unpublish_page() from public;
grant execute on function public.producer_unpublish_page() to authenticated;

-- 生産者の役割が外れたときに、公開した日時も消す(TRN-041)。ページの情報を削除するのと同じ更新で消す
-- (公開中のページは、公開の項目を空にできないため)。ほかは、前の定義(20261223170000_producer_page_role_removal.sql)と同じである。
create or replace function private.producer_delete_page_on_role_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.producer_pages where producer_id = new.id for update;

  update public.producer_pages
  set introduction = null,
      offerings = null,
      cover_photo_path = null,
      profile_photo_path = null,
      shop_address = null,
      business_hours = null,
      closed_days = null,
      instagram_url = null,
      line_url = null,
      x_url = null,
      facebook_url = null,
      website_url = null,
      published_at = null,
      updated_at = now()
  where producer_id = new.id;

  delete from public.producer_page_articles
  where producer_id = new.id;

  update public.producer_profiles
  set display_name = null,
      introduction = null,
      updated_at = now()
  where producer_id = new.id;

  return null;
end;
$$;

-- 役割が外れた生産者のページの情報に、公開した日時も書き込ませない(役割を外す操作と同時に動いた公開が、削除のあとに書き込まないようにするため)。
drop trigger producer_pages_reject_write_after_role_removal on public.producer_pages;

create trigger producer_pages_reject_write_after_role_removal
  before update on public.producer_pages
  for each row
  when (
    new.introduction is not null
    or new.offerings is not null
    or new.cover_photo_path is not null
    or new.profile_photo_path is not null
    or new.shop_address is not null
    or new.business_hours is not null
    or new.closed_days is not null
    or new.instagram_url is not null
    or new.line_url is not null
    or new.x_url is not null
    or new.facebook_url is not null
    or new.website_url is not null
    or new.published_at is not null
  )
  execute function private.producer_reject_page_write_after_role_removal();

-- 非公開を解いたときの記録(ENT-037)に、そのとき生産者がページを公開していたかを足す。
-- 非公開を解くと、ページは、非公開にする前の状態に戻る(公開していたページは公開に、準備中のページは準備中に。FR-305)。
-- 通知(IF-111)を送り直しても同じ文面にするため、解いた時点の値を残す(IF-105)。
-- これまでの記録は、足りない項目がなければ公開に戻っていたため、その値を入れる。
alter table public.producer_page_hide_records
  add column page_published boolean;

update public.producer_page_hide_records
set page_published = (cardinality(missing_fields) = 0)
where action = 'unhidden';

alter table public.producer_page_hide_records
  add constraint producer_page_hide_records_page_published_action_check
    check ((action = 'unhidden') = (page_published is not null));

-- 生産者のページの非公開を解く(FR-304〜FR-307)。変えるのは、解いた時点で生産者がページを公開していたかを、記録に残すことだけである。
-- ほかは、前の定義(20261224150000_producer_list_public.sql)と同じである。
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
    producer_id, action, reason, changed_by_admin_id, missing_fields, page_published, notification_id
  )
  values (
    p_producer_id, 'unhidden', p_reason, v_admin_id, v_missing, v_page.published_at is not null, v_notification_id
  );

  return row(
    'unhidden',
    case when v_notification_id is null then '{}'::uuid[] else array[v_notification_id] end
  )::public.producer_page_hide_result;
end;
$$;
