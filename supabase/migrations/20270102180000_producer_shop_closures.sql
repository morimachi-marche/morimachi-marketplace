-- 店の休み(Issue #509)。森びとが、定休日を曜日で選び、臨時の休みを、カレンダーの日で選ぶ。
-- 店で受け取る商品では、お客さんが店に来る。店が休みの日を、買う前に分かるようにするためである。
-- 登録は、商品ごとではなく、森びとごとに1つで、店で受け取る商品のすべてに効く。
-- 店で受け取る商品は、森びとのページが準備中でも公開できる。そのため、ページの情報の表(producer_pages。公開しているページだけを
-- だれでも読める)ではなく、役割が外れていない森びとの行をだれでも読める所に置く。
-- 文字で書く前の定休日の列(producer_pages.closed_days)と、保存の関数(producer_save_shop)の引数は、適用前のコードが動くように
-- 残す(開発の進め方(CONTRIBUTING.md)の「マイグレーションの適用」)。使わないコードを本番に公開したあとに消す。

-- 定休日。曜日の番号(0: 日曜日〜6: 土曜日)を、小さい順に、重ねずに持つ。ないときは空にする。
alter table public.producer_profiles
  add column closed_weekdays smallint[] not null default '{}'
    constraint producer_profiles_closed_weekdays_check
      check (closed_weekdays <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(closed_weekdays) <= 7);

-- 臨時の休みの日。1日を1行で持つ。
create table public.producer_temporary_closed_dates (
  producer_id uuid not null references public.producers (id) on delete cascade,
  closed_on date not null,
  primary key (producer_id, closed_on)
);

alter table public.producer_temporary_closed_dates enable row level security;

-- 読めるのは、役割が外れていない森びとの臨時の休みを、だれでも。役割が外れると、行を削除する(下のトリガー)。
-- 表への書き込みの権限は、どの立場にも出さない。森びとは、下の書き込みの関数で、自分の休みだけを書く。
grant select on public.producer_temporary_closed_dates to anon, authenticated;

create policy producer_temporary_closed_dates_select_active on public.producer_temporary_closed_dates
  for select
  to anon, authenticated
  using (private.producer_is_active(producer_id));

-- 店の休みを保存する。定休日と臨時の休みを、画面で選ばれているとおりに、まとめて置き換える。今日は、日本の日付で数える。
-- 過ぎた日と、定休日に当たる日は、臨時の休みに入れない。
-- 返す値は、次のとおり。
--   saved: 保存した。
--   invalid: 曜日の番号でない値か、1年後より先の日がある。
--   not_producer: ログインを終えた、役割が外れていない生産者でない。
create function public.producer_save_shop_closures(p_weekdays smallint[], p_dates date[])
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_today date := (now() at time zone 'Asia/Tokyo')::date;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;
  if p_weekdays is null or p_dates is null or array_position(p_dates, null) is not null then
    return 'invalid';
  end if;
  if (v_today + interval '1 year')::date < any (p_dates) then
    return 'invalid';
  end if;

  -- 同じ森びとの保存が同時に動いたときに、片方が終わるのを待たせ、2つの保存の日が混ざらないようにする。
  -- 紹介の記事の関数と、役割が外れたときの削除と、同じ行を最初に押さえる。
  perform 1 from public.producer_pages where producer_id = v_producer_id for update;
  if not found then
    raise exception 'producer_page_missing';
  end if;

  begin
    update public.producer_profiles
    set closed_weekdays = array(select distinct d from unnest(p_weekdays) as d order by d),
        updated_at = now()
    where producer_id = v_producer_id;
  exception
    when check_violation then
      return 'invalid';
  end;
  if not found then
    raise exception 'producer_profile_missing';
  end if;

  delete from public.producer_temporary_closed_dates
  where producer_id = v_producer_id;

  insert into public.producer_temporary_closed_dates (producer_id, closed_on)
  select distinct v_producer_id, d
  from unnest(p_dates) as d
  where d >= v_today
    and extract(dow from d)::smallint <> all (p_weekdays);
  return 'saved';
end;
$$;

grant execute on function public.producer_save_shop_closures(smallint[], date[]) to authenticated;

-- 生産者の役割が外れたときの削除(NFR-024、TRN-041)に、定休日と臨時の休みを足す。
-- ほかは、前の定義(20270102150000_drop_old_introduction.sql)と同じである。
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

  delete from public.producer_temporary_closed_dates
  where producer_id = new.id;

  update public.producer_profiles
  set display_name = null,
      closed_weekdays = '{}',
      updated_at = now()
  where producer_id = new.id;

  return null;
end;
$$;

-- 役割が外れたあとは、定休日と臨時の休みも、書き込ませない(役割を外す操作と同時に動いた保存が、削除のあとに書き込まないように)。
drop trigger producer_profiles_reject_write_after_role_removal on public.producer_profiles;

create trigger producer_profiles_reject_write_after_role_removal
  before update on public.producer_profiles
  for each row
  when (new.display_name is not null or new.closed_weekdays <> '{}')
  execute function private.producer_reject_page_write_after_role_removal();

create trigger producer_temporary_closed_dates_reject_write_after_role_removal
  before insert or update on public.producer_temporary_closed_dates
  for each row
  execute function private.producer_reject_page_write_after_role_removal();
