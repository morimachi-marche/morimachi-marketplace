-- トップページのカルーセル(Issue #448)。管理者が登録した画像を、トップページ(SCR-061)のいちばん上に、横に流して示す。
-- カルーセルのデータを持つのは「管理者の機能」(SYS-041)である。
-- 画像そのものは、Supabase のファイルの保存に置き、表は、場所だけを持つ(SYS-015)。
-- 画像を差し替えたり、削除したりしても、ファイルはその場で消さない。どの画像にも使われていないファイルは、1日1回の処理が消す(OPS-043)。

-- カルーセルの画像を置く場所。だれでも見てよいため、公開の場所にする。URL は推測できない名前にする(SYS-025)。
-- 商品の写真、生産者のページの画像と分けるのは、使われていない画像を消す処理が、データを持つモジュールごとに動くためである(OPS-043)。
-- 形式は JPEG だけにする(ブラウザーで JPEG に直してから送る)。大きさは 10MB まで。
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('home-carousel-photos', 'home-carousel-photos', true, 10485760, array['image/jpeg']);

-- 画像を置けるのは、ログインを終えた、外されていない管理者だけである(AUTH-039)。サイトが、その人のログインの状態で、
-- 送る URL を出すときに確かめられる(AUTH-040)。読む、書き換える、消す決まりは作らない。見るのは公開の URL で行い、
-- 消すのは定期実行の処理だけが行う。
create policy home_carousel_photos_insert_admin on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'home-carousel-photos'
    and name ~ '^[0-9a-f-]{36}\.jpg$'
    and (select private.account_current_admin_id()) is not null
  );

-- カルーセルの画像。8枚まで。画像の場所、写真の上に重ねて出す見出しと一言(任意)、押したときに移る先を持つ。
-- 文字の項目の形は、Next.js のアプリの確かめ(src/modules/admin/home-carousel.ts)と同じにする(SYS-017)。
create table public.home_carousel_slides (
  id uuid primary key default gen_random_uuid(),
  -- 画像の場所。同じファイルを、2枚に使わない(片方を差し替えても、ファイルが残るかどうかを、1枚ごとに決められるようにするため)。
  photo_path text not null
    constraint home_carousel_slides_photo_path_check check (photo_path ~ '^[0-9a-f-]{36}\.jpg$')
    constraint home_carousel_slides_photo_path_key unique,
  heading text not null
    constraint home_carousel_slides_heading_check
      check (btrim(heading) = heading and char_length(heading) between 1 and 20 and heading !~ '[\r\n]'),
  -- 見出しの下の一言。ないときは、空の文字にする。
  note text not null default ''
    constraint home_carousel_slides_note_check
      check (btrim(note) = note and char_length(note) <= 30 and note !~ '[\r\n]'),
  -- 押したときに移る先。このサイトの中のページだけを指せるよう、「/」で始まる道だけを持つ。
  -- 「//」で始まる値と、「\」を含む値は、ほかのサイトを指す URL として読まれることがあるため、持たせない。
  link_path text not null
    constraint home_carousel_slides_link_path_check
      check (
        char_length(link_path) <= 200
        and link_path ~ '^/[^/\\[:space:][:cntrl:]][^\\[:space:][:cntrl:]]*$'
      ),
  -- カルーセルに並べる順。小さいものから並べる。削除で番号が空いても、詰めない。
  sort_order integer not null
    constraint home_carousel_slides_sort_order_check check (sort_order >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 順を変えるときは、ずれる画像を1つの update で書き換える。文の終わりに確かめるため、後から確かめられる決まりにする。
  constraint home_carousel_slides_sort_order_key unique (sort_order) deferrable initially immediate
);

alter table public.home_carousel_slides enable row level security;

-- 表を読めるのは、管理者だけである(AUTH-039)。トップページは、下の、だれでも呼べる読み取りの関数を通す
-- (トップページのセクションと同じ形)。表への書き込みの権限は、どの立場にも出さない。管理者は、下の書き込みの関数で書く。
grant select on public.home_carousel_slides to authenticated;

create policy home_carousel_slides_select_admin on public.home_carousel_slides
  for select
  to authenticated
  using ((select private.account_current_admin_id()) is not null);

-- 見出し、一言、移る先の形を確かめる(表の決まりと同じ)。
create function private.admin_home_carousel_slide_is_valid(p_heading text, p_note text, p_link_path text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    btrim(p_heading) = p_heading and char_length(p_heading) between 1 and 20 and p_heading !~ '[\r\n]'
    and btrim(p_note) = p_note and char_length(p_note) <= 30 and p_note !~ '[\r\n]'
    and char_length(p_link_path) <= 200
    and p_link_path ~ '^/[^/\\[:space:][:cntrl:]][^\\[:space:][:cntrl:]]*$',
    false
  );
$$;

revoke execute on function private.admin_home_carousel_slide_is_valid(text, text, text) from public;

-- 新しく登録する画像が、ファイルの保存にあるかを返す。置いてから23時間を過ぎた画像は、ないものとして扱う。
-- 使われていない画像は、1日を過ぎると消されるため(OPS-043)、消される直前の画像を登録させないためである。
-- 名前の形も確かめる(形の違う名前を、表の決まりに届く前に断るため)。
create function private.admin_new_home_carousel_photo_exists(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_path ~ '^[0-9a-f-]{36}\.jpg$', false)
    and exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'home-carousel-photos'
        and o.name = p_path
        and o.created_at > now() - interval '23 hours'
    );
$$;

revoke execute on function private.admin_new_home_carousel_photo_exists(text) from public;

-- 書き込みの関数は、どれも、トップページのセクションの書き込みの関数(20261225090000_home_sections.sql)と同じ順で動く。
-- (1) この画面が、ログインを終えた、外されていない管理者であることを確かめる(producer_lock_signed_in_admin)。
--     オーナーとスタッフの両方を通す。
-- (2) カルーセルの書き込みを、1つのロック(pg_advisory_xact_lock)で順に並べる。2人の管理者が同時に操作しても、
--     8枚の上限と、並ぶ順を守るためである。
-- Next.js のアプリが、リクエストごとの検証(AUTH-030)のあと、管理用の鍵で呼ぶ(AUTH-041)。
-- 返す値の rejected は、この画面が、ログインを終えた管理者でないことを表す。

create function private.admin_lock_home_carousel()
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('admin_home_carousel', 0));
$$;

revoke execute on function private.admin_lock_home_carousel() from public;

-- 画像を登録する関数が返す値。slide_id は、登録した画像の id である(登録しなかったときは null)。
create type public.admin_home_carousel_slide_result as (
  status text,
  slide_id uuid
);

-- カルーセルに、画像を登録する。順は、いちばん後ろにする。
-- 返す値の status は、saved、invalid(見出し、一言、移る先の形が違う)、photo_missing(画像が、ファイルの保存にない。
-- 送り終えていない、送ってから時間がたった、または、すでにほかの1枚に使っている)、limit_reached(すでに8枚ある)、rejected。
create function public.admin_create_home_carousel_slide(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_photo_path text,
  p_heading text,
  p_note text,
  p_link_path text
)
returns public.admin_home_carousel_slide_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id) is null then
    return row('rejected', null)::public.admin_home_carousel_slide_result;
  end if;
  if not private.admin_home_carousel_slide_is_valid(p_heading, p_note, p_link_path) then
    return row('invalid', null)::public.admin_home_carousel_slide_result;
  end if;

  perform private.admin_lock_home_carousel();
  if not private.admin_new_home_carousel_photo_exists(p_photo_path)
    or exists (select 1 from public.home_carousel_slides where photo_path = p_photo_path) then
    return row('photo_missing', null)::public.admin_home_carousel_slide_result;
  end if;
  if (select count(*) from public.home_carousel_slides) >= 8 then
    return row('limit_reached', null)::public.admin_home_carousel_slide_result;
  end if;

  insert into public.home_carousel_slides (photo_path, heading, note, link_path, sort_order)
  values (
    p_photo_path, p_heading, p_note, p_link_path,
    (select coalesce(max(sort_order), 0) + 1 from public.home_carousel_slides)
  )
  returning id into v_id;
  return row('saved', v_id)::public.admin_home_carousel_slide_result;
end;
$$;

revoke execute on function public.admin_create_home_carousel_slide(uuid, uuid, text, text, text, text) from public;
grant execute on function public.admin_create_home_carousel_slide(uuid, uuid, text, text, text, text) to service_role;

-- カルーセルの画像の、画像、見出し、一言、移る先を変える。
-- 画像を差し替えるときは、新しい画像が、ファイルの保存にあることを確かめる。差し替えないときは、確かめない
-- (登録してから時間がたった画像を、そのまま使い続けられるようにするため)。
-- 返す値は、saved、invalid、photo_missing、not_found、rejected。
create function public.admin_update_home_carousel_slide(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_slide_id uuid,
  p_photo_path text,
  p_heading text,
  p_note text,
  p_link_path text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_photo_path text;
begin
  if public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id) is null then
    return 'rejected';
  end if;
  if not private.admin_home_carousel_slide_is_valid(p_heading, p_note, p_link_path) then
    return 'invalid';
  end if;

  perform private.admin_lock_home_carousel();
  select photo_path into v_photo_path from public.home_carousel_slides where id = p_slide_id;
  if not found then
    return 'not_found';
  end if;
  if p_photo_path is distinct from v_photo_path
    and (
      not private.admin_new_home_carousel_photo_exists(p_photo_path)
      or exists (select 1 from public.home_carousel_slides where photo_path = p_photo_path)
    ) then
    return 'photo_missing';
  end if;

  update public.home_carousel_slides
  set photo_path = p_photo_path, heading = p_heading, note = p_note, link_path = p_link_path, updated_at = now()
  where id = p_slide_id;
  return 'saved';
end;
$$;

revoke execute on function public.admin_update_home_carousel_slide(uuid, uuid, uuid, text, text, text, text) from public;
grant execute on function public.admin_update_home_carousel_slide(uuid, uuid, uuid, text, text, text, text)
  to service_role;

-- カルーセルから、画像を削除する。ファイルは、1日1回の処理が消す(OPS-043)。
-- 返す値は、deleted、not_found、rejected。
create function public.admin_delete_home_carousel_slide(p_session_id uuid, p_auth_user_id uuid, p_slide_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id) is null then
    return 'rejected';
  end if;

  perform private.admin_lock_home_carousel();
  delete from public.home_carousel_slides where id = p_slide_id;
  if not found then
    return 'not_found';
  end if;
  return 'deleted';
end;
$$;

revoke execute on function public.admin_delete_home_carousel_slide(uuid, uuid, uuid) from public;
grant execute on function public.admin_delete_home_carousel_slide(uuid, uuid, uuid) to service_role;

-- 画像を、並びの p_position 番目(1 から数える)に動かす。間の画像は、1つずつずれる。順は、1 から詰めて振り直す。
-- 返す値は、moved、unchanged(すでにその位置にある)、invalid(位置が、1 から画像の数までにない)、not_found、rejected。
create function public.admin_move_home_carousel_slide(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_slide_id uuid,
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

  perform private.admin_lock_home_carousel();
  select array_agg(id order by sort_order) into v_ids from public.home_carousel_slides;
  v_from := array_position(v_ids, p_slide_id);
  if v_from is null then
    return 'not_found';
  end if;
  if p_position is null or p_position < 1 or p_position > cardinality(v_ids) then
    return 'invalid';
  end if;
  if v_from = p_position then
    return 'unchanged';
  end if;

  v_ids := array_remove(v_ids, p_slide_id);
  v_ids := v_ids[1:p_position - 1] || p_slide_id || v_ids[p_position:];
  update public.home_carousel_slides s
  set sort_order = o.position::integer
  from unnest(v_ids) with ordinality as o (id, position)
  where s.id = o.id
    and s.sort_order <> o.position;
  return 'moved';
end;
$$;

revoke execute on function public.admin_move_home_carousel_slide(uuid, uuid, uuid, integer) from public;
grant execute on function public.admin_move_home_carousel_slide(uuid, uuid, uuid, integer) to service_role;

-- トップページ(SCR-061)に出すカルーセルの画像を、管理者が決めた順に返す。
-- Next.js のアプリが、ログインしていない人の立場で呼ぶ(AUTH-040)。
-- 表を読むため、定義した者(postgres)の権限で動かす。返すのは、トップページに出る内容だけである。
create function public.admin_list_home_carousel_slides_public()
returns table (
  slide_id uuid,
  photo_path text,
  heading text,
  note text,
  link_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.photo_path, s.heading, s.note, s.link_path
  from public.home_carousel_slides s
  order by s.sort_order;
$$;

revoke execute on function public.admin_list_home_carousel_slides_public() from public;
grant execute on function public.admin_list_home_carousel_slides_public() to anon, authenticated;

-- どの画像にも使われておらず、置いてから1日を過ぎたファイルの場所を返す(OPS-043)。古いものから、p_limit 件まで。
-- 消すのは、呼んだ側が、ファイルの保存の操作で行う(表の行だけを消すと、ファイルが残るため)。
create function public.admin_list_unused_home_carousel_photos(p_limit integer)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'home-carousel-photos'
    and o.created_at < now() - interval '1 day'
    and not exists (
      select 1
      from public.home_carousel_slides s
      where s.photo_path = o.name
    )
  order by o.created_at, o.name
  limit p_limit;
$$;

revoke execute on function public.admin_list_unused_home_carousel_photos(integer) from public;
grant execute on function public.admin_list_unused_home_carousel_photos(integer) to service_role;
