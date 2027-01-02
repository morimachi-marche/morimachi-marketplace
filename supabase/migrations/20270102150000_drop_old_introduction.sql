-- 前の紹介文の列(producer_profiles.introduction)と、前の保存の関数(producer_save_page)を消す(Issue #423)。
-- 紹介文は、ページの情報の表(producer_pages.introduction)に移してある(20261222150000_producer_pages.sql)。
-- 列と関数は、適用前のコードが動くように残していた。それを使わないコードを、本番に公開したため、消す
-- (開発の進め方(CONTRIBUTING.md)の「マイグレーションの適用」)。
-- 紹介文は写さない。今の保存の関数は新しい列だけに書くため、2つの列が違うときは、新しい列が正しい。

drop function public.producer_save_page(text, text);

-- 生産者の役割が外れたときの削除(NFR-024、TRN-041)から、前の列を外す。
-- ほかは、前の定義(20261224210000_producer_page_publish.sql)と同じである。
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
      updated_at = now()
  where producer_id = new.id;

  return null;
end;
$$;

-- 公開の情報の表は、特定商取引法に基づく表記も持つ。表記は、役割が外れたあとも残すため(NFR-006)、
-- 断るのは、表示名に内容を入れる書き込みだけである。
drop trigger producer_profiles_reject_write_after_role_removal on public.producer_profiles;

create trigger producer_profiles_reject_write_after_role_removal
  before update on public.producer_profiles
  for each row
  when (new.display_name is not null)
  execute function private.producer_reject_page_write_after_role_removal();

alter table public.producer_profiles drop column introduction;
