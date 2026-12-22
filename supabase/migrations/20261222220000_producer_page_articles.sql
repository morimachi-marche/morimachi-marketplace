-- 生産者のページの紹介の記事(Issue #419。FR-291)。画像、見出し、本文の組を、生産者ごとに10件まで持つ。
-- 記事は、ページの情報(producer_pages)と同じく、公開しているページ(FR-294)のものだけを、だれでも読める。
-- 準備中のページの記事は、その生産者と管理者だけが読める(AUTH-039)。
-- 文字の項目の長さは、Next.js のアプリの確かめ(src/modules/producer/page-articles.ts)と同じにする(SYS-017)。

create table public.producer_page_articles (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references public.producers (id) on delete cascade,
  -- ページに並べる順。小さいものから並べる。削除で番号が空いても、詰めない。
  sort_order integer not null
    constraint producer_page_articles_sort_order_check check (sort_order >= 1),
  -- 画像の場所。画像そのものは、ページの画像と同じ置き場所(producer-photos)に置く(SYS-015)。
  -- ほかの生産者が送った画像を使わせないため、自分の id の下の場所だけを通す。
  photo_path text not null
    constraint producer_page_articles_photo_path_check
      check (photo_path ~ ('^' || producer_id::text || '/[0-9a-f-]{36}\.jpg$')),
  heading text not null
    constraint producer_page_articles_heading_check
      check (btrim(heading) = heading and char_length(heading) between 1 and 40 and heading !~ '[\r\n]'),
  -- 本文。改行を入れられる。
  body text not null
    constraint producer_page_articles_body_check
      check (btrim(body) = body and char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 順を変えるときは、ずれる記事を1つの update で書き換える。文の終わりに確かめるため、後から確かめられる決まりにする。
  constraint producer_page_articles_sort_order_key unique (producer_id, sort_order) deferrable initially immediate
);

alter table public.producer_page_articles enable row level security;

-- 読めるのは、公開しているページの記事を、だれでも。準備中のページの記事は、その生産者と管理者だけ。
-- 表への書き込みの権限は、どの立場にも出さない。生産者は、下の書き込みの関数で、自分の記事だけを書く。
grant select on public.producer_page_articles to anon, authenticated;

create policy producer_page_articles_select_public on public.producer_page_articles
  for select
  to anon, authenticated
  using (private.producer_page_is_public(producer_id));

create policy producer_page_articles_select_own on public.producer_page_articles
  for select
  to authenticated
  using (producer_id = (select private.producer_current_producer_id()));

create policy producer_page_articles_select_admin on public.producer_page_articles
  for select
  to authenticated
  using ((select private.account_current_admin_id()) is not null);

-- 書き込みの関数は、どれも、最初に、その生産者のページの情報の行(producer_pages)を押さえる。
-- 同じ生産者の登録、削除、並べ替えが同時に動いたときに、片方が終わるのを待たせ、10件の上限と順を守るためである。
-- 押さえる順を1つにそろえるため、互いに待ち合って止まらない。

-- 記事を登録する(FR-291)。順は、いちばん後ろにする。
-- 返す値は、saved、invalid、photo_missing(画像が、ファイルの保存にない)、limit_reached(すでに10件ある)、not_producer。
create function public.producer_create_page_article(
  p_photo_path text,
  p_heading text,
  p_body text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_count integer;
  v_last integer;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  perform 1 from public.producer_pages where producer_id = v_producer_id for update;
  if not found then
    raise exception 'producer_page_missing';
  end if;

  select count(*), coalesce(max(sort_order), 0)
  into v_count, v_last
  from public.producer_page_articles
  where producer_id = v_producer_id;
  if v_count >= 10 then
    return 'limit_reached';
  end if;

  if p_photo_path is not null and not private.producer_new_photo_exists(p_photo_path) then
    return 'photo_missing';
  end if;

  begin
    insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body)
    values (v_producer_id, v_last + 1, p_photo_path, p_heading, p_body);
  exception
    when check_violation or not_null_violation then
      return 'invalid';
  end;
  return 'saved';
end;
$$;

grant execute on function public.producer_create_page_article(text, text, text) to authenticated;

-- 記事を更新する(FR-291)。順は変えない。
-- 返す値は、saved、invalid、photo_missing、not_found(自分の記事にない)、not_producer。
create function public.producer_update_page_article(
  p_article_id uuid,
  p_photo_path text,
  p_heading text,
  p_body text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_photo_path text;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  perform 1 from public.producer_pages where producer_id = v_producer_id for update;
  if not found then
    raise exception 'producer_page_missing';
  end if;

  select photo_path into v_photo_path
  from public.producer_page_articles
  where id = p_article_id
    and producer_id = v_producer_id;
  if not found then
    return 'not_found';
  end if;

  -- すでに登録している画像は、確かめない(置いてから時間がたっていてよい)。
  if p_photo_path is distinct from v_photo_path
    and p_photo_path is not null
    and not private.producer_new_photo_exists(p_photo_path) then
    return 'photo_missing';
  end if;

  begin
    update public.producer_page_articles
    set photo_path = p_photo_path,
        heading = p_heading,
        body = p_body,
        updated_at = now()
    where id = p_article_id;
  exception
    when check_violation or not_null_violation then
      return 'invalid';
  end;
  return 'saved';
end;
$$;

grant execute on function public.producer_update_page_article(uuid, text, text, text) to authenticated;

-- 記事を削除する(FR-291)。画像のファイルは、ここでは消さない。使われていない画像を消す処理が消す(OPS-043)。
-- 返す値は、deleted、not_found、not_producer。
create function public.producer_delete_page_article(p_article_id uuid)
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

  perform 1 from public.producer_pages where producer_id = v_producer_id for update;
  if not found then
    raise exception 'producer_page_missing';
  end if;

  delete from public.producer_page_articles
  where id = p_article_id
    and producer_id = v_producer_id;
  if not found then
    return 'not_found';
  end if;
  return 'deleted';
end;
$$;

grant execute on function public.producer_delete_page_article(uuid) to authenticated;

-- 記事を、並びの p_position 番目(1 から数える)に動かす(FR-291)。間の記事は、1つずつずれる。
-- 順は、1 から詰めて振り直す。返す値は、moved、unchanged(すでにその位置にある)、invalid(位置が、1 から記事の数までにない)、
-- not_found、not_producer。
create function public.producer_move_page_article(p_article_id uuid, p_position integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_ids uuid[];
  v_from integer;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  perform 1 from public.producer_pages where producer_id = v_producer_id for update;
  if not found then
    raise exception 'producer_page_missing';
  end if;

  -- 自分の記事を、今の並びの順に読む。
  select array_agg(id order by sort_order) into v_ids
  from public.producer_page_articles
  where producer_id = v_producer_id;
  v_from := array_position(v_ids, p_article_id);
  if v_from is null then
    return 'not_found';
  end if;
  if p_position is null or p_position < 1 or p_position > cardinality(v_ids) then
    return 'invalid';
  end if;
  if v_from = p_position then
    return 'unchanged';
  end if;

  v_ids := array_remove(v_ids, p_article_id);
  v_ids := v_ids[1:p_position - 1] || p_article_id || v_ids[p_position:];
  update public.producer_page_articles a
  set sort_order = o.position::integer
  from unnest(v_ids) with ordinality as o (id, position)
  where a.id = o.id
    and a.sort_order <> o.position;
  return 'moved';
end;
$$;

grant execute on function public.producer_move_page_article(uuid, integer) to authenticated;

-- 使われていない画像の一覧(OPS-043)に、記事の画像を足す。記事に使っている画像を、消さないためである。
-- 記事から外した画像と、削除した記事の画像は、どこにも使われていなければ、置いてから1日を過ぎると、ここに出る。
create or replace function public.producer_list_unused_photos(p_limit integer)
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
    and not exists (
      select 1
      from public.producer_page_articles a
      where a.photo_path = o.name
    )
  order by o.created_at, o.name
  limit p_limit;
$$;
