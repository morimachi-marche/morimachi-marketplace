-- 生産者のページの情報(Issue #365)を確かめる。
-- 公開の条件(表示名、紹介文、売っているもの、カバー画像)がそろったページだけを、だれでも読めること(FR-294)、準備中のページは
-- 本人と管理者だけが読めること、生産者は書き込みの関数で自分の行だけを書けること(AUTH-039、AUTH-040)、自分が送った画像だけを
-- 登録できること(FR-289、FR-290)、SNS とウェブサイトのリンクが https:// で始まる正しい行き先だけであること(FR-293)、
-- 使われていない画像の選び方(OPS-043)を確かめる。
begin;
select plan(110);

select ok(
  has_table_privilege('anon', 'public.producer_pages', 'select')
  and has_table_privilege('authenticated', 'public.producer_pages', 'select')
  and not has_table_privilege('anon', 'public.producer_pages', 'insert, update, delete')
  and not has_table_privilege('authenticated', 'public.producer_pages', 'insert, update, delete')
  and not has_table_privilege('service_role', 'public.producer_pages', 'select, insert, update, delete'),
  'ページの情報の表は、anon と authenticated が読めるだけで、どの立場も直接は書けない'
);
select policies_are(
  'public', 'producer_pages', array['producer_pages_select_public', 'producer_pages_select_own', 'producer_pages_select_admin'],
  'ページの情報の表の行ごとの決まりは、公開のページをだれでも読むもの、本人が読むもの、管理者が読むものだけである'
);
select ok(
  has_function_privilege('anon', 'private.producer_page_is_public(uuid)', 'execute')
  and has_function_privilege('authenticated', 'private.producer_page_is_public(uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.producer_page_is_public(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.producer_new_photo_exists(text)', 'execute')
  and not has_function_privilege('authenticated', 'private.producer_new_photo_exists(text)', 'execute'),
  '公開しているかの関数は、行ごとの決まりで使う anon と authenticated だけが、画像があるかの関数は、だれも直接は呼べない'
);
select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  'ページの情報の書き込みの関数は、authenticated だけが呼べる'
)
from unnest(array[
  'public.producer_save_page_content(text, text, text, text, text)',
  'public.producer_save_shop(text, text, text, text, text, text, text, text)'
]::regprocedure[]) f;
select ok(
  has_function_privilege('service_role', 'public.producer_list_unused_photos(integer)', 'execute')
  and not has_function_privilege('anon', 'public.producer_list_unused_photos(integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.producer_list_unused_photos(integer)', 'execute'),
  '使われていない画像の一覧は、定期実行の処理(service_role)だけが呼べる'
);
select row_eq(
  $$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'producer-photos'$$,
  row(true, 10485760::bigint, array['image/jpeg']),
  '画像の置き場所は、公開で、JPEG だけ、10MB までである'
);
-- 用意: 会員 M(d1)、生産者 P1(11。2段階目を終えた 11、ログインの途中 12)、生産者 P2(21)、
-- 役割が外れた生産者 PR(31。会員は退会していない)、オーナー O(a1)。
delete from public.login_sessions;
delete from public.producer_fee_rate_changes;
delete from public.producer_stripe_notices;
delete from public.sent_notifications;
delete from public.second_factor_removals;
delete from public.expiring_links;
delete from public.products;
delete from public.producers;
delete from public.producer_invitations;
delete from public.members;
delete from public.admins;
delete from auth.mfa_factors;
delete from auth.sessions;
delete from auth.users;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.com'),
  ('00000000-0000-0000-0000-0000000000d1', 'member@example.com'),
  ('00000000-0000-0000-0000-000000000011', 'p1@example.com'),
  ('00000000-0000-0000-0000-000000000021', 'p2@example.com'),
  ('00000000-0000-0000-0000-000000000031', 'removed@example.com');
insert into public.admins (id, auth_user_id, role, removed_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'owner', null);
insert into public.members (id, auth_user_id, terms_agreed_at, withdrawn_at) values
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1', now(), null),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', now(), null),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000021', now(), null),
  ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000031', now(), null);
insert into public.producer_invitations (id, email, invited_by_admin_id, accepted_at) values
  ('20000000-0000-0000-0000-000000000001', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000002', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000003', null, '00000000-0000-0000-0000-0000000000a2', now());
insert into public.producers (id, member_id, invitation_id, terms_agreed_at, removed_at) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000012',
   '20000000-0000-0000-0000-000000000001', now(), null),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000022',
   '20000000-0000-0000-0000-000000000002', now(), null),
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000032',
   '20000000-0000-0000-0000-000000000003', now(), null);
insert into auth.sessions (id, user_id, aal) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'aal1'),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', 'aal2'),
  ('10000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', 'aal1'),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', 'aal2'),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', null, now()),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', now(), now()),
  ('10000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', null, now()),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', now(), now()),
  ('10000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', now(), now());
-- 画像の場所。番号ごとに決まった名前にする。用意した画像: P1 の 1〜3 と P2 の 1 は置いたばかり、
-- P1 の 22 は22時間前、23 と 24 は25時間前。25 は商品の写真の置き場所だけにある。
create function pg_temp.photo(p_producer integer, p_number integer) returns text language sql immutable as $$
  select '30000000-0000-0000-0000-00000000000' || p_producer || '/50000000-0000-0000-0000-' || lpad(p_number::text, 12, '0') || '.jpg'
$$;
grant execute on function pg_temp.photo(integer, integer) to anon, authenticated, service_role;
insert into storage.objects (bucket_id, name, created_at) values
  ('producer-photos', pg_temp.photo(1, 1), now()),
  ('producer-photos', pg_temp.photo(1, 2), now()),
  ('producer-photos', pg_temp.photo(1, 3), now()),
  ('producer-photos', pg_temp.photo(2, 1), now()),
  ('producer-photos', pg_temp.photo(1, 22), now() - interval '22 hours'),
  ('producer-photos', pg_temp.photo(1, 23), now() - interval '25 hours'),
  ('producer-photos', pg_temp.photo(1, 24), now() - interval '25 hours'),
  ('product-photos', pg_temp.photo(1, 25), now() - interval '25 hours'),
  ('product-photos', pg_temp.photo(1, 26), now());
-- 生産者の役割が付くと、項目が空のまま行が作られる(トリガー)。
select is(
  (select count(*)::integer from public.producer_pages
   where num_nonnulls(introduction, offerings, cover_photo_path, profile_photo_path, shop_address, business_hours, closed_days,
     instagram_url, line_url, x_url, facebook_url, website_url) = 0),
  3,
  '生産者の役割が付くと、ページの情報の行が、項目が空のまま作られる'
);
-- PR は、4つがそろったページを持ったまま、役割が外れた生産者とする。
update public.producer_profiles set display_name = '外れた生産者' where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_pages
set introduction = '紹介', offerings = '卵', cover_photo_path = pg_temp.photo(3, 1), business_hours = 'いつでも'
where producer_id = '30000000-0000-0000-0000-000000000003';
-- 役割が外れると、ページの情報と記事は削除される(NFR-024。producer_page_role_removal.test.sql で確かめる)。ここでは、削除が働かなかったときにも、
-- 役割が外れた生産者のページの情報を読ませない守り(行ごとの決まり)を確かめるため、削除のトリガーを止めて用意する。
alter table public.producers disable trigger producers_delete_page_on_role_removal;
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000003';
alter table public.producers enable trigger producers_delete_page_on_role_removal;
-- ほかの生産者の画像の場所は、表の決まりでも入れられない。
select throws_ok(
  $$update public.producer_pages set cover_photo_path = pg_temp.photo(2, 1) where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'ほかの生産者の id の下の画像は、入れられない(cover_photo_path)'
);
select throws_ok(
  $$update public.producer_pages set profile_photo_path = pg_temp.photo(2, 1) where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'ほかの生産者の id の下の画像は、入れられない(profile_photo_path)'
);
set local role anon;
select throws_ok($$select public.producer_save_page_content('x')$$, '42501', null, 'ログインしていない人は、ページの情報を保存できない');
select throws_ok($$select public.producer_save_shop('x')$$, '42501', null, 'ログインしていない人は、店の情報を保存できない');
select throws_ok($$update public.producer_pages set offerings = 'x'$$, '42501', null, 'ログインしていない人は、表を書き換えられない');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('producer-photos', '30000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, 'ログインしていない人は、画像を置けない'
);
set local role authenticated;

-- 生産者でない会員。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is(public.producer_save_page_content('x'), 'not_producer', '生産者でない会員は、ページの情報を保存できない');
select is(public.producer_save_shop('x'), 'not_producer', '生産者でない会員は、店の情報を保存できない');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('producer-photos', '30000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, '生産者でない会員は、画像を置けない'
);
select is_empty($$select producer_id from public.producer_pages$$, '生産者でない会員は、準備中のページの情報を読めない');

-- 管理者。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content('x'), 'not_producer', '管理者は、ページの情報を保存できない');
select is(public.producer_save_shop('x'), 'not_producer', '管理者は、店の情報を保存できない');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('producer-photos', '30000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, '管理者は、画像を置けない'
);
select results_eq(
  $$select producer_id from public.producer_pages order by producer_id$$,
  $$values ('30000000-0000-0000-0000-000000000001'::uuid), ('30000000-0000-0000-0000-000000000002'::uuid), ('30000000-0000-0000-0000-000000000003'::uuid)$$,
  '管理者は、準備中のページと、役割が外れた生産者のページの情報も読める'
);

-- 役割が外れた生産者。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000031", "session_id": "10000000-0000-0000-0000-000000000031", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content('x'), 'not_producer', '役割が外れた生産者は、ページの情報を保存できない');
select is(public.producer_save_shop('x'), 'not_producer', '役割が外れた生産者は、店の情報を保存できない');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('producer-photos', '30000000-0000-0000-0000-000000000003/60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, '役割が外れた生産者は、画像を置けない'
);
select is_empty($$select producer_id from public.producer_pages$$, '役割が外れた生産者は、準備中のページの情報を読めない');

-- ログインの途中の生産者。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000012", "role": "authenticated", "aal": "aal1"}';
select is(public.producer_save_page_content('x'), 'not_producer', 'ログインの途中の生産者は、ページの情報を保存できない');
select is(public.producer_save_shop('x'), 'not_producer', 'ログインの途中の生産者は、店の情報を保存できない');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('producer-photos', '30000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, 'ログインの途中の生産者は、画像を置けない'
);
select is_empty($$select producer_id from public.producer_pages$$, 'ログインの途中の生産者は、準備中のページの情報を読めない');

-- 生産者 P1。画像は、自分の id の下にだけ置ける。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select lives_ok($$insert into storage.objects (bucket_id, name) values ('producer-photos', '30000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.jpg')$$, '生産者は、自分の id の下に画像を置ける');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('producer-photos', '30000000-0000-0000-0000-000000000002/60000000-0000-0000-0000-000000000001.jpg')$$, '42501', null, 'ほかの生産者の id の下には、画像を置けない');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('producer-photos', '30000000-0000-0000-0000-000000000001/cover.html')$$, '42501', null, '決まった形でない名前では、画像を置けない');
select results_eq(
  $$select producer_id from public.producer_pages order by producer_id$$,
  $$values ('30000000-0000-0000-0000-000000000001'::uuid)$$,
  '生産者は、自分の準備中のページの情報だけを読める'
);
select throws_ok($$update public.producer_pages set offerings = 'x'$$, '42501', null, '生産者は、自分の行も、表へ直接は書き換えられない');

-- ページに載せること(FR-014、FR-289、FR-290、FR-332)。
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。
2行目', pg_temp.photo(1, 1), pg_temp.photo(1, 2)), 'saved', 'ページの情報を保存できる');
select row_eq(
  $$select introduction, offerings, cover_photo_path, profile_photo_path from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row('紹介です。
2行目'::text, '野菜'::text, pg_temp.photo(1, 1), pg_temp.photo(1, 2)),
  'ページの情報が保存される'
);
select is((select display_name from public.producer_profiles where producer_id = '30000000-0000-0000-0000-000000000001'), '見本農園', '表示名も保存される');
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(2, 1)), 'invalid', 'ほかの生産者が送った画像は、カバー画像にできない');
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 1), pg_temp.photo(2, 1)), 'invalid', 'ほかの生産者が送った画像は、プロフィール画像にできない');
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 9)), 'cover_photo_missing', 'ファイルの保存にない画像は、カバー画像にできない');
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 1), pg_temp.photo(1, 9)), 'profile_photo_missing', 'ファイルの保存にない画像は、プロフィール画像にできない');
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 26)), 'cover_photo_missing', '商品の写真の置き場所の画像は、カバー画像にできない');
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 23)), 'cover_photo_missing', '置いてから23時間を過ぎた画像は、新しく登録できない');
select is(public.producer_save_page_content('見本農園', repeat('あ', 31), '紹介', pg_temp.photo(1, 1)), 'invalid', '31文字の「売っているもの」は、保存しない');
select is(public.producer_save_page_content('見本農園', E'野菜\n卵', '紹介', pg_temp.photo(1, 1)), 'invalid', '改行のある「売っているもの」は、保存しない');
select is(public.producer_save_page_content('見本農園', '野菜', repeat('あ', 2001), pg_temp.photo(1, 1)), 'invalid', '2001文字の紹介文は、保存しない');
select is(public.producer_save_page_content(repeat('あ', 51), '卵', '紹介', pg_temp.photo(1, 1)), 'invalid', '長すぎる表示名は、保存しない');
select row_eq(
  $$select pp.display_name, pg.offerings, pg.introduction, pg.cover_photo_path, pg.profile_photo_path
    from public.producer_pages pg join public.producer_profiles pp using (producer_id) where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row('見本農園'::text, '野菜'::text, '紹介です。
2行目'::text, pg_temp.photo(1, 1), pg_temp.photo(1, 2)),
  '保存しなかったときは、表示名もページの情報も、前のまま変えない'
);
select is(public.producer_save_page_content(repeat('あ', 50), repeat('い', 30), repeat('う', 2000), pg_temp.photo(1, 22)), 'saved', '上限の長さと、22時間前に置いた画像は、保存できる');
reset role;
update public.producer_pages set cover_photo_path = pg_temp.photo(1, 23) where producer_id = '30000000-0000-0000-0000-000000000001';
set local role authenticated;
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 23)), 'saved', 'すでに登録している画像は、置いてから時間がたっていても、そのまま保存できる');
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 3)), 'saved', 'カバー画像を差し替え、プロフィール画像を外せる');
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 23)), 'cover_photo_missing', '差し替えたあとの古い画像には、戻せない');

-- 公開の条件(FR-294)。5つがそろったページだけを、だれでも読める。
set local role anon;
select is_empty($$select producer_id from public.producer_pages$$, 'プロフィール画像がないページは、ログインしていない人には読めない(FR-294)');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select producer_id from public.producer_pages order by producer_id$$,
  $$values ('30000000-0000-0000-0000-000000000002'::uuid)$$,
  'プロフィール画像がないページは、ほかの生産者にも読めない(FR-294)'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 3), pg_temp.photo(1, 2)), 'saved', 'プロフィール画像を入れ直して保存できる');
set local role anon;
select results_eq(
  $$select producer_id from public.producer_pages order by producer_id$$,
  $$values ('30000000-0000-0000-0000-000000000001'::uuid)$$,
  '5つがそろったページは、だれでも読める。役割が外れた生産者のページは、そろっていても読めない(FR-163)'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select producer_id from public.producer_pages order by producer_id$$,
  $$values ('30000000-0000-0000-0000-000000000001'::uuid), ('30000000-0000-0000-0000-000000000002'::uuid)$$,
  'ほかの生産者は、公開しているページと、自分のページを読める'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content(null, '野菜', '紹介', pg_temp.photo(1, 3), pg_temp.photo(1, 2)), 'saved', '表示名は、空にして保存できる');
set local role anon;
select is_empty($$select producer_id from public.producer_pages$$, '表示名がないページは、ログインしていない人には読めない(FR-294)');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select producer_id from public.producer_pages order by producer_id$$,
  $$values ('30000000-0000-0000-0000-000000000002'::uuid)$$,
  '表示名がないページは、ほかの生産者にも読めない(FR-294)'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content('見本農園', null, '紹介', pg_temp.photo(1, 3), pg_temp.photo(1, 2)), 'saved', '売っているものは、空にして保存できる');
set local role anon;
select is_empty($$select producer_id from public.producer_pages$$, '売っているものがないページは、ログインしていない人には読めない(FR-294)');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select producer_id from public.producer_pages order by producer_id$$,
  $$values ('30000000-0000-0000-0000-000000000002'::uuid)$$,
  '売っているものがないページは、ほかの生産者にも読めない(FR-294)'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content('見本農園', '野菜', null, pg_temp.photo(1, 3), pg_temp.photo(1, 2)), 'saved', '紹介文は、空にして保存できる');
set local role anon;
select is_empty($$select producer_id from public.producer_pages$$, '紹介文がないページは、ログインしていない人には読めない(FR-294)');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select producer_id from public.producer_pages order by producer_id$$,
  $$values ('30000000-0000-0000-0000-000000000002'::uuid)$$,
  '紹介文がないページは、ほかの生産者にも読めない(FR-294)'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content('見本農園', '野菜', '紹介', null, pg_temp.photo(1, 2)), 'saved', 'カバー画像は、空にして保存できる');
set local role anon;
select is_empty($$select producer_id from public.producer_pages$$, 'カバー画像がないページは、ログインしていない人には読めない(FR-294)');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select producer_id from public.producer_pages order by producer_id$$,
  $$values ('30000000-0000-0000-0000-000000000002'::uuid)$$,
  'カバー画像がないページは、ほかの生産者にも読めない(FR-294)'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 3), pg_temp.photo(1, 2)), 'saved', 'そろえ直して保存できる');
set local role anon;
select results_eq(
  $$select producer_id from public.producer_pages order by producer_id$$,
  $$values ('30000000-0000-0000-0000-000000000001'::uuid)$$,
  'そろえ直すと、また、だれでも読める'
);

-- 店の情報と、SNS とウェブサイトのリンク(FR-292、FR-293)。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  public.producer_save_shop('静岡県周智郡森町1-1', '10:00〜17:00', '水曜日', 'https://www.instagram.com/mori.machi_1/',
    'https://line.me/R/ti/p/%40mori-1', 'https://x.com/mori_1', 'https://www.facebook.com/mori.machi', 'https://example.com/a?b=c#d'),
  'saved',
  '店の情報とリンクを保存できる'
);
select row_eq(
  $$select shop_address, business_hours, closed_days, instagram_url, line_url, x_url, facebook_url, website_url, offerings
    from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row('静岡県周智郡森町1-1'::text, '10:00〜17:00'::text, '水曜日'::text, 'https://www.instagram.com/mori.machi_1/'::text,
    'https://line.me/R/ti/p/%40mori-1'::text, 'https://x.com/mori_1'::text, 'https://www.facebook.com/mori.machi'::text,
    'https://example.com/a?b=c#d'::text, '野菜'::text),
  '店の情報とリンクが保存され、ページに載せることは変わらない'
);
select is(public.producer_save_shop(p_line_url => 'https://lin.ee/AbC123'), 'saved', $m$保存できる: p_line_url => 'https://lin.ee/AbC123'$m$);
select is(public.producer_save_shop(p_line_url => 'https://page.line.me/123abcde'), 'saved', $m$保存できる: p_line_url => 'https://page.line.me/123abcde'$m$);
select is(public.producer_save_shop(p_facebook_url => 'https://www.facebook.com/profile.php?id=100012345'), 'saved', $m$保存できる: p_facebook_url => 'https://www.facebook.com/profile.php?id=100012345'$m$);
select is(public.producer_save_shop(p_website_url => 'https://example.com:8443/'), 'saved', $m$保存できる: p_website_url => 'https://example.com:8443/'$m$);
select is(public.producer_save_shop(p_shop_address => repeat('あ', 101)), 'invalid', $m$保存しない: p_shop_address => repeat('あ', 101)$m$);
select is(public.producer_save_shop(p_shop_address => E'a\nb'), 'invalid', $m$保存しない: p_shop_address => E'a\nb'$m$);
select is(public.producer_save_shop(p_business_hours => repeat('あ', 101)), 'invalid', $m$保存しない: p_business_hours => repeat('あ', 101)$m$);
select is(public.producer_save_shop(p_business_hours => E'a\nb'), 'invalid', $m$保存しない: p_business_hours => E'a\nb'$m$);
select is(public.producer_save_shop(p_closed_days => repeat('あ', 51)), 'invalid', $m$保存しない: p_closed_days => repeat('あ', 51)$m$);
select is(public.producer_save_shop(p_closed_days => E'a\nb'), 'invalid', $m$保存しない: p_closed_days => E'a\nb'$m$);
select is(public.producer_save_shop(p_shop_address => ''), 'invalid', $m$保存しない: p_shop_address => ''$m$);
select is(public.producer_save_shop(p_instagram_url => 'http://www.instagram.com/a/'), 'invalid', $m$保存しない: p_instagram_url => 'http://www.instagram.com/a/'$m$);
select is(public.producer_save_shop(p_instagram_url => 'https://example.com/a/'), 'invalid', $m$保存しない: p_instagram_url => 'https://example.com/a/'$m$);
select is(public.producer_save_shop(p_instagram_url => 'https://www.instagram.com.example.com/a/'), 'invalid', $m$保存しない: p_instagram_url => 'https://www.instagram.com.example.com/a/'$m$);
select is(public.producer_save_shop(p_instagram_url => 'javascript:alert(1)'), 'invalid', $m$保存しない: p_instagram_url => 'javascript:alert(1)'$m$);
select is(public.producer_save_shop(p_line_url => 'https://example.com/@a'), 'invalid', $m$保存しない: p_line_url => 'https://example.com/@a'$m$);
select is(public.producer_save_shop(p_line_url => 'https://line.me/ti/p/~kojin'), 'invalid', $m$保存しない: p_line_url => 'https://line.me/ti/p/~kojin'$m$);
select is(public.producer_save_shop(p_line_url => 'http://lin.ee/abc'), 'invalid', $m$保存しない: p_line_url => 'http://lin.ee/abc'$m$);
select is(public.producer_save_shop(p_x_url => 'https://twitter.com/a'), 'invalid', $m$保存しない: p_x_url => 'https://twitter.com/a'$m$);
select is(public.producer_save_shop(p_x_url => 'https://x.com/a?b=c'), 'invalid', $m$保存しない: p_x_url => 'https://x.com/a?b=c'$m$);
select is(public.producer_save_shop(p_x_url => 'http://x.com/a'), 'invalid', $m$保存しない: p_x_url => 'http://x.com/a'$m$);
select is(public.producer_save_shop(p_facebook_url => 'https://www.facebook.com/l.php?u=https://example.com'), 'invalid', $m$保存しない: p_facebook_url => 'https://www.facebook.com/l.php?u=https://example.com'$m$);
select is(public.producer_save_shop(p_facebook_url => 'https://facebook.example.com/a'), 'invalid', $m$保存しない: p_facebook_url => 'https://facebook.example.com/a'$m$);
select is(public.producer_save_shop(p_facebook_url => 'http://www.facebook.com/a'), 'invalid', $m$保存しない: p_facebook_url => 'http://www.facebook.com/a'$m$);
select is(public.producer_save_shop(p_website_url => 'http://example.com/'), 'invalid', $m$保存しない: p_website_url => 'http://example.com/'$m$);
select is(public.producer_save_shop(p_website_url => 'javascript:alert(1)//https://example.com/'), 'invalid', $m$保存しない: p_website_url => 'javascript:alert(1)//https://example.com/'$m$);
select is(public.producer_save_shop(p_website_url => 'https://user:pass@example.com/'), 'invalid', $m$保存しない: p_website_url => 'https://user:pass@example.com/'$m$);
select is(public.producer_save_shop(p_website_url => 'https://example.com/a b'), 'invalid', $m$保存しない: p_website_url => 'https://example.com/a b'$m$);
select is(public.producer_save_shop(p_website_url => E'https://example.com/\njavascript:alert(1)'), 'invalid', $m$保存しない: p_website_url => E'https://example.com/\njavascript:alert(1)'$m$);
select is(public.producer_save_shop(p_website_url => 'https://localhost/'), 'invalid', $m$保存しない: p_website_url => 'https://localhost/'$m$);
select is(public.producer_save_shop(p_website_url => 'https://example.com/' || repeat('a', 481)), 'invalid', $m$保存しない: p_website_url => 'https://example.com/' || repeat('a', 481)$m$);
select is(public.producer_save_shop(), 'saved', '店の情報とリンクは、すべて空にできる');
select is((select num_nonnulls(shop_address, business_hours, closed_days, instagram_url, line_url, x_url, facebook_url, website_url) from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'), 0, '店の情報とリンクが空になる');

-- 使われていない画像(OPS-043)。プロフィール画像とカバー画像に使われている画像、1日を過ぎていない画像、ほかの置き場所の画像は返さない。
reset role;
update public.producer_pages set profile_photo_path = pg_temp.photo(1, 23) where producer_id = '30000000-0000-0000-0000-000000000001';
set local role service_role;
select results_eq($$select path from public.producer_list_unused_photos(1000) path where path like '30000000-0000-0000-0000-00000000000%'$$, $$values (pg_temp.photo(1, 24))$$, 'どのページにも使われておらず、置いてから1日を過ぎた画像だけを返す');
reset role;
update public.producer_pages set profile_photo_path = null, cover_photo_path = pg_temp.photo(1, 23) where producer_id = '30000000-0000-0000-0000-000000000001';
set local role service_role;
select results_eq($$select path from public.producer_list_unused_photos(1000) path where path like '30000000-0000-0000-0000-00000000000%'$$, $$values (pg_temp.photo(1, 24))$$, 'カバー画像に使われている画像は返さない');

-- ほかの生産者の行は変わらない(TST-036)。
reset role;
select is((select num_nonnulls(introduction, offerings, cover_photo_path, profile_photo_path, shop_address, instagram_url) from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000002'), 0, '生産者の書き込みは、ほかの生産者の行を変えない');
select row_eq(
  $$select display_name, offerings, business_hours from public.producer_pages join public.producer_profiles using (producer_id)
    where producer_id = '30000000-0000-0000-0000-000000000003'$$,
  row('外れた生産者'::text, '卵'::text, 'いつでも'::text),
  '役割が外れた生産者の行は、書き込みの関数の求めでも変わらない'
);

select * from finish();
rollback;
