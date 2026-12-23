-- 生産者の役割が外れたときに、生産者のページの情報を削除する(Issue #421。NFR-024、TRN-041)。
-- 役割が外れた生産者のページは開けなくなり(FR-163)、ページの情報を持つ理由がなくなる。顔写真と、自宅を兼ねる店の所在地は、
-- 個人情報になる。特定商取引法に基づく表記と、登録の情報は、残す(NFR-006)。
-- データを持つのは「生産者」である(SYS-034)。

-- 役割が外れた日時(producers.removed_at)が入ったときに、その生産者のページの情報を削除する。
-- 役割を外す操作(Issue #278)が、どの関数から日時を入れても、同じトランザクションで削除されるように、トリガーにする。
-- 削除するもの: 表示名、紹介文(前の列 producer_profiles.introduction を含む)、売っているもの、カバー画像とプロフィール画像の場所、
-- 店の情報、SNS とウェブサイト、紹介の記事。
-- 残すもの: ページの情報の行そのもの(ほかの関数が最初に押さえる行のため)、管理者が非公開にした日時(hidden_at)、
-- 非公開の記録(ENT-037)。非公開の日時と記録は、掲載内容ではなく、管理者が講じた措置の記録である(FR-307)。
-- 画像のファイルは、ここでは消さない。行から場所が消えると、データベースにデータのない写真になり、置いてから1日を過ぎたものを、
-- 1日1回の処理が削除する(OPS-043。producer_list_unused_photos)。
-- (1) 最初に、生産者のページの情報の行を押さえる。生産者の保存、紹介の記事の書き込み、管理者の非公開と同じ行を押さえ、
--     同時に動いた書き込みが終わってから、その書き込みの結果も含めて削除する。
-- (2) ページの情報の表、紹介の記事の表、公開の情報の表の順に書く(生産者の保存の関数と同じ順)。
-- 生産者の表を書いた人の権限に関わらず削除するため、定義した者(postgres)の権限で動かす。
create function private.producer_delete_page_on_role_removal()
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

revoke execute on function private.producer_delete_page_on_role_removal() from public;

create trigger producers_delete_page_on_role_removal
  after update of removed_at on public.producers
  for each row
  when (old.removed_at is null and new.removed_at is not null)
  execute function private.producer_delete_page_on_role_removal();

-- 役割が外れた生産者のページの情報と紹介の記事には、書き込ませない。
-- 生産者の書き込みの関数は、最初に、役割が外れていない生産者かを読み、そのあとで行を押さえる。役割を外す操作と同時に動くと、
-- 行を待っている間に役割が外れ、上の削除のあとに、内容を書き込むことがある。書き込んだ内容は、だれも削除しない。
-- 関数ごとに確かめ直す形にせず、表のトリガーで断る。これから足す書き込みの関数にも、同じ決まりが働くようにするためである。
-- 断るのは、内容を入れる書き込みだけである。上の削除(内容を空にする)と、非公開を解く操作(hidden_at だけを変える。FR-305)は通す。
-- 生産者の表を読むため、定義した者(postgres)の権限で動かす。
create function private.producer_reject_page_write_after_role_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.producers where id = new.producer_id and removed_at is not null
  ) then
    raise exception 'producer_role_removed'
      using detail = '役割が外れた生産者のページの情報は、書き込めない(NFR-024)';
  end if;
  return new;
end;
$$;

revoke execute on function private.producer_reject_page_write_after_role_removal() from public;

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
  )
  execute function private.producer_reject_page_write_after_role_removal();

create trigger producer_page_articles_reject_write_after_role_removal
  before insert or update on public.producer_page_articles
  for each row
  execute function private.producer_reject_page_write_after_role_removal();

-- 公開の情報の表は、特定商取引法に基づく表記も持つ。表記は、役割が外れたあとも残すため(NFR-006)、
-- 断るのは、表示名と、前の紹介文の列に、内容を入れる書き込みだけである。
create trigger producer_profiles_reject_write_after_role_removal
  before update on public.producer_profiles
  for each row
  when (new.display_name is not null or new.introduction is not null)
  execute function private.producer_reject_page_write_after_role_removal();

-- すでに役割が外れている生産者のページの情報を、同じ形で削除する(上のトリガーは、これから役割が外れる生産者にだけ動くため)。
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
    updated_at = now()
where producer_id in (select id from public.producers where removed_at is not null);

delete from public.producer_page_articles
where producer_id in (select id from public.producers where removed_at is not null);

update public.producer_profiles
set display_name = null,
    introduction = null,
    updated_at = now()
where producer_id in (select id from public.producers where removed_at is not null)
  and (display_name is not null or introduction is not null);
