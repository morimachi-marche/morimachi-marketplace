-- 生産者のページの紹介の記事(Issue #419。FR-291)を確かめる。
-- 公開しているページ(FR-294)の記事だけを、だれでも読めること、準備中のページの記事は本人と管理者だけが読めること、
-- 生産者は書き込みの関数で自分の記事だけを書けること(AUTH-039、AUTH-040)、自分が送った画像だけを登録できること、
-- 10件の上限、順の入れ替え、使われていない画像の選び方(OPS-043)を確かめる。
begin;
select plan(122);

select ok(
  has_table_privilege('anon', 'public.producer_page_articles', 'select')
  and has_table_privilege('authenticated', 'public.producer_page_articles', 'select')
  and not has_table_privilege('anon', 'public.producer_page_articles', 'insert, update, delete')
  and not has_table_privilege('authenticated', 'public.producer_page_articles', 'insert, update, delete')
  and not has_table_privilege('service_role', 'public.producer_page_articles', 'select, insert, update, delete'),
  '記事の表は、anon と authenticated が読めるだけで、どの立場も直接は書けない'
);
select policies_are(
  'public', 'producer_page_articles',
  array['producer_page_articles_select_public', 'producer_page_articles_select_own', 'producer_page_articles_select_admin'],
  '記事の表の行ごとの決まりは、公開のページの記事をだれでも読むもの、本人が読むもの、管理者が読むものだけである'
);
select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '記事の書き込みの関数は、authenticated だけが呼べる'
)
from unnest(array[
  'public.producer_create_page_article(text, text, text)',
  'public.producer_update_page_article(uuid, text, text, text)',
  'public.producer_delete_page_article(uuid)',
  'public.producer_move_page_article(uuid, integer)'
]::regprocedure[]) f;
select ok(
  has_function_privilege('service_role', 'public.producer_list_unused_photos(integer)', 'execute')
  and not has_function_privilege('anon', 'public.producer_list_unused_photos(integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.producer_list_unused_photos(integer)', 'execute'),
  '使われていない画像の一覧は、作り直したあとも、定期実行の処理(service_role)だけが呼べる'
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
-- 画像の場所。番号ごとに決まった名前にする。用意した画像: P1 の 1〜3、P2 の 1、PR の 1 は置いたばかり、
-- P1 の 22 は22時間前、23 と 24 は25時間前。26 は商品の写真の置き場所だけにある。
create function pg_temp.photo(p_producer integer, p_number integer) returns text language sql immutable as $$
  select '30000000-0000-0000-0000-00000000000' || p_producer || '/50000000-0000-0000-0000-' || lpad(p_number::text, 12, '0') || '.jpg'
$$;
grant execute on function pg_temp.photo(integer, integer) to anon, authenticated, service_role;
insert into storage.objects (bucket_id, name, created_at) values
  ('producer-photos', pg_temp.photo(1, 1), now()),
  ('producer-photos', pg_temp.photo(1, 2), now()),
  ('producer-photos', pg_temp.photo(1, 3), now()),
  ('producer-photos', pg_temp.photo(2, 1), now()),
  ('producer-photos', pg_temp.photo(3, 1), now()),
  ('producer-photos', pg_temp.photo(1, 22), now() - interval '22 hours'),
  ('producer-photos', pg_temp.photo(1, 23), now() - interval '25 hours'),
  ('producer-photos', pg_temp.photo(1, 24), now() - interval '25 hours'),
  ('product-photos', pg_temp.photo(1, 26), now());
-- 記事の id を、見出しから読む。表の持ち主の権限で読むため、どの立場からも使える。
create function pg_temp.article(p_heading text) returns uuid language sql security definer as $$
  select id from public.producer_page_articles where heading = p_heading
$$;
grant execute on function pg_temp.article(text) to anon, authenticated, service_role;
-- 生産者の記事の見出しを、並べる順に、区切って返す。
create function pg_temp.headings(p_producer_id uuid) returns text language sql security definer as $$
  select coalesce(string_agg(heading, ',' order by sort_order), '') from public.producer_page_articles where producer_id = p_producer_id
$$;
grant execute on function pg_temp.headings(uuid) to anon, authenticated, service_role;

-- 表の決まり。
select throws_ok(
  $$insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body)
    values ('30000000-0000-0000-0000-000000000001', 1, pg_temp.photo(2, 1), '見出し', '本文')$$,
  '23514', null, 'ほかの生産者の id の下の画像は、入れられない'
);
select throws_ok(
  $$insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body)
    values ('30000000-0000-0000-0000-000000000001', 0, pg_temp.photo(1, 1), '見出し', '本文')$$,
  '23514', null, '順は、1 より小さくできない'
);
-- PR は、公開の条件がそろったページと記事を持ったまま、役割が外れた生産者とする。P2 は、準備中のページに記事を1件持つ。
-- P2 の記事の順は、P1 の記事より後ろの値にする(順を変える操作が、ほかの生産者の記事を数に入れず、順も変えないことを確かめるため)。
update public.producer_profiles set display_name = '外れた生産者' where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_pages
set introduction = '紹介', offerings = '卵', cover_photo_path = pg_temp.photo(3, 1), profile_photo_path = pg_temp.photo(3, 2)
where producer_id = '30000000-0000-0000-0000-000000000003';
insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body) values
  ('30000000-0000-0000-0000-000000000003', 1, pg_temp.photo(3, 1), 'PRの記事', '本文'),
  ('30000000-0000-0000-0000-000000000002', 100, pg_temp.photo(2, 1), 'P2の記事', '本文');
-- 役割が外れると、ページの情報と記事は削除される(NFR-024。producer_page_role_removal.test.sql で確かめる)。ここでは、削除が働かなかったときにも、
-- 役割が外れた生産者の記事を読ませない守り(行ごとの決まり)を確かめるため、削除のトリガーを止めて用意する。
alter table public.producers disable trigger producers_delete_page_on_role_removal;
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000003';
alter table public.producers enable trigger producers_delete_page_on_role_removal;
select throws_ok(
  $$insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body)
    values ('30000000-0000-0000-0000-000000000002', 100, pg_temp.photo(2, 1), '同じ順', '本文')$$,
  '23505', null, '同じ生産者の記事に、同じ順を持たせられない'
);

set local role anon;
select throws_ok($$select public.producer_create_page_article('x', 'x', 'x')$$, '42501', null, 'ログインしていない人は、記事を登録できない');
select throws_ok($$select public.producer_update_page_article(pg_temp.article('P2の記事'), 'x', 'x', 'x')$$, '42501', null, 'ログインしていない人は、記事を更新できない');
select throws_ok($$select public.producer_delete_page_article(pg_temp.article('P2の記事'))$$, '42501', null, 'ログインしていない人は、記事を削除できない');
select throws_ok($$select public.producer_move_page_article(pg_temp.article('P2の記事'), 1)$$, '42501', null, 'ログインしていない人は、記事の順を変えられない');
select throws_ok($$delete from public.producer_page_articles$$, '42501', null, 'ログインしていない人は、表を書き換えられない');
select is_empty($$select id from public.producer_page_articles$$, 'ログインしていない人は、準備中のページの記事と、役割が外れた生産者の記事を読めない');
set local role authenticated;


-- 生産者でない会員。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '見出し', '本文'), 'not_producer', '生産者でない会員は、記事を登録できない');
select is(public.producer_update_page_article(pg_temp.article('P2の記事'), pg_temp.photo(2, 1), '変えた', '本文'), 'not_producer', '生産者でない会員は、記事を更新できない');
select is(public.producer_delete_page_article(pg_temp.article('P2の記事')), 'not_producer', '生産者でない会員は、記事を削除できない');
select is(public.producer_move_page_article(pg_temp.article('P2の記事'), 1), 'not_producer', '生産者でない会員は、記事の順を変えられない');
select is_empty($$select id from public.producer_page_articles$$, '生産者でない会員は、準備中のページの記事を読めない');

-- 管理者。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '見出し', '本文'), 'not_producer', '管理者は、記事を登録できない');
select is(public.producer_update_page_article(pg_temp.article('P2の記事'), pg_temp.photo(2, 1), '変えた', '本文'), 'not_producer', '管理者は、記事を更新できない');
select is(public.producer_delete_page_article(pg_temp.article('P2の記事')), 'not_producer', '管理者は、記事を削除できない');
select is(public.producer_move_page_article(pg_temp.article('P2の記事'), 1), 'not_producer', '管理者は、記事の順を変えられない');
select results_eq(
  $$select heading from public.producer_page_articles order by heading$$,
  $$values ('P2の記事'::text), ('PRの記事'::text)$$,
  '管理者は、準備中のページの記事と、役割が外れた生産者の記事も読める'
);

-- 役割が外れた生産者。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000031", "session_id": "10000000-0000-0000-0000-000000000031", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '見出し', '本文'), 'not_producer', '役割が外れた生産者は、記事を登録できない');
select is(public.producer_update_page_article(pg_temp.article('P2の記事'), pg_temp.photo(2, 1), '変えた', '本文'), 'not_producer', '役割が外れた生産者は、記事を更新できない');
select is(public.producer_delete_page_article(pg_temp.article('P2の記事')), 'not_producer', '役割が外れた生産者は、記事を削除できない');
select is(public.producer_move_page_article(pg_temp.article('P2の記事'), 1), 'not_producer', '役割が外れた生産者は、記事の順を変えられない');
select is_empty($$select id from public.producer_page_articles$$, '役割が外れた生産者は、準備中のページの記事を読めない');

-- ログインの途中の生産者。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000012", "role": "authenticated", "aal": "aal1"}';
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '見出し', '本文'), 'not_producer', 'ログインの途中の生産者は、記事を登録できない');
select is(public.producer_update_page_article(pg_temp.article('P2の記事'), pg_temp.photo(2, 1), '変えた', '本文'), 'not_producer', 'ログインの途中の生産者は、記事を更新できない');
select is(public.producer_delete_page_article(pg_temp.article('P2の記事')), 'not_producer', 'ログインの途中の生産者は、記事を削除できない');
select is(public.producer_move_page_article(pg_temp.article('P2の記事'), 1), 'not_producer', 'ログインの途中の生産者は、記事の順を変えられない');
select is_empty($$select id from public.producer_page_articles$$, 'ログインの途中の生産者は、準備中のページの記事を読めない');

-- 生産者 P1。記事を登録する(FR-291)。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select throws_ok($$delete from public.producer_page_articles$$, '42501', null, '生産者は、表へ直接は書き込めない');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '一', '本文です。
2行目'), 'saved', '記事を登録できる');
select row_eq(
  $$select sort_order, photo_path, heading, body from public.producer_page_articles where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row(1, pg_temp.photo(1, 1), '一'::text, '本文です。
2行目'::text),
  '記事が、順の 1 で保存される'
);
select is(public.producer_create_page_article(pg_temp.photo(2, 1), '見出し', '本文'), 'invalid', 'ほかの生産者が送った画像は、記事に使えない');
select is(public.producer_create_page_article(pg_temp.photo(1, 9), '見出し', '本文'), 'photo_missing', 'ファイルの保存にない画像は、記事に使えない');
select is(public.producer_create_page_article(pg_temp.photo(1, 26), '見出し', '本文'), 'photo_missing', '商品の写真の置き場所の画像は、記事に使えない');
select is(public.producer_create_page_article(pg_temp.photo(1, 23), '見出し', '本文'), 'photo_missing', '置いてから23時間を過ぎた画像は、新しく登録できない');
select is(public.producer_create_page_article(null, '見出し', '本文'), 'invalid', '画像のない記事は、登録しない');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), null, '本文'), 'invalid', '見出しのない記事は、登録しない');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '', '本文'), 'invalid', '見出しが空の記事は、登録しない');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '見出し', null), 'invalid', '本文のない記事は、登録しない');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '見出し', ''), 'invalid', '本文が空の記事は、登録しない');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), repeat('あ', 41), '本文'), 'invalid', '41文字の見出しは、登録しない');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), E'見出\nし', '本文'), 'invalid', '改行のある見出しは、登録しない');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), ' 見出し', '本文'), 'invalid', '前に空白のある見出しは、登録しない');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '見出し', repeat('あ', 1001)), 'invalid', '1001文字の本文は、登録しない');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '一', '登録しなかったときは、記事は増えない');
select is(public.producer_create_page_article(pg_temp.photo(1, 22), repeat('二', 40), repeat('あ', 1000)), 'saved', '上限の長さと、22時間前に置いた画像は、登録できる');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '三', '同じ画像'), 'saved', '同じ画像を、2つの記事に使える');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '一,' || repeat('二', 40) || ',三', '記事は、登録した順に並ぶ');

-- 記事を更新する。
select is(public.producer_update_page_article(pg_temp.article(repeat('二', 40)), pg_temp.photo(1, 2), '二', '変えた本文'), 'saved', '記事を更新できる');
select row_eq(
  $$select sort_order, photo_path, heading, body from public.producer_page_articles where id = pg_temp.article('二')$$,
  row(2, pg_temp.photo(1, 2), '二'::text, '変えた本文'::text),
  '更新した記事は、順を変えない'
);
select is(public.producer_update_page_article(pg_temp.article('二'), pg_temp.photo(2, 1), '二', '本文'), 'invalid', 'ほかの生産者が送った画像には、差し替えられない');
select is(public.producer_update_page_article(pg_temp.article('二'), pg_temp.photo(1, 9), '二', '本文'), 'photo_missing', 'ファイルの保存にない画像には、差し替えられない');
select is(public.producer_update_page_article(pg_temp.article('二'), pg_temp.photo(1, 23), '二', '本文'), 'photo_missing', '置いてから23時間を過ぎた画像には、差し替えられない');
select is(public.producer_update_page_article(pg_temp.article('二'), null, '二', '本文'), 'invalid', '画像を外した記事は、保存しない');
select is(public.producer_update_page_article(pg_temp.article('二'), pg_temp.photo(1, 2), repeat('あ', 41), '本文'), 'invalid', '41文字の見出しには、更新しない');
select is(public.producer_update_page_article(pg_temp.article('二'), pg_temp.photo(1, 2), '二', repeat('あ', 1001)), 'invalid', '1001文字の本文には、更新しない');
select is(public.producer_update_page_article(pg_temp.article('二'), pg_temp.photo(1, 2), '二', null), 'invalid', '本文のない記事には、更新しない');
select row_eq(
  $$select photo_path, heading, body from public.producer_page_articles where id = pg_temp.article('二')$$,
  row(pg_temp.photo(1, 2), '二'::text, '変えた本文'::text),
  '更新しなかったときは、記事は前のまま変わらない'
);
select is(public.producer_update_page_article(pg_temp.article('P2の記事'), pg_temp.photo(1, 1), '書き換えた', '本文'), 'not_found', 'ほかの生産者の記事は、更新できない');
select is(public.producer_update_page_article('40000000-0000-0000-0000-000000000009', pg_temp.photo(1, 1), '見出し', '本文'), 'not_found', '記録にない記事は、更新できない');
reset role;
update public.producer_page_articles set photo_path = pg_temp.photo(1, 23) where id = pg_temp.article('二');
set local role authenticated;
select is(public.producer_update_page_article(pg_temp.article('二'), pg_temp.photo(1, 23), '二', '本文だけ変えた'), 'saved', 'すでに登録している画像は、置いてから時間がたっていても、そのまま保存できる');
select is(public.producer_update_page_article(pg_temp.article('二'), pg_temp.photo(1, 3), '二', '本文だけ変えた'), 'saved', '画像を差し替えられる');
select is(public.producer_update_page_article(pg_temp.article('二'), pg_temp.photo(1, 23), '二', '本文だけ変えた'), 'photo_missing', '差し替えたあとの古い画像には、戻せない');

-- 読める人(FR-294、AUTH-039)。P1 のページは、まだ準備中である。
select results_eq(
  $$select heading from public.producer_page_articles order by sort_order$$,
  $$values ('一'::text), ('二'::text), ('三'::text)$$,
  '生産者は、自分の準備中のページの記事だけを読める'
);
set local role anon;
select is_empty($$select id from public.producer_page_articles$$, '準備中のページの記事は、ログインしていない人には読めない');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select results_eq($$select heading from public.producer_page_articles$$, $$values ('P2の記事'::text)$$, '準備中のページの記事は、ほかの生産者には読めない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is_empty($$select id from public.producer_page_articles$$, '準備中のページの記事は、会員には読めない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 1), pg_temp.photo(1, 2)), 'saved', 'P1 が、公開の条件をそろえる');
set local role anon;
select results_eq(
  $$select heading, body, photo_path from public.producer_page_articles order by sort_order$$,
  $$values ('一'::text, '本文です。
2行目'::text, pg_temp.photo(1, 1)), ('二', '本文だけ変えた', pg_temp.photo(1, 3)), ('三', '同じ画像', pg_temp.photo(1, 1))$$,
  '公開しているページの記事は、だれでも読める。役割が外れた生産者の記事は、条件がそろっていても読めない(FR-163)'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select heading from public.producer_page_articles order by producer_id, sort_order$$,
  $$values ('一'::text), ('二'::text), ('三'::text), ('P2の記事'::text)$$,
  'ほかの生産者は、公開しているページの記事と、自分の記事を読める'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select results_eq(
  $$select heading from public.producer_page_articles order by sort_order$$,
  $$values ('一'::text), ('二'::text), ('三'::text)$$,
  '会員は、公開しているページの記事を読める'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content(null, '野菜', '紹介です。', pg_temp.photo(1, 1), pg_temp.photo(1, 2)), 'saved', 'P1 が、表示名を空にする');
set local role anon;
select is_empty($$select id from public.producer_page_articles$$, 'ページが準備中に戻ると、記事も、ログインしていない人には読めなくなる');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_update_page_article(pg_temp.article('三'), pg_temp.photo(1, 1), '三', '準備中に直した'), 'saved', 'ページが準備中の間も、記事を更新できる(FR-303)');
select is(public.producer_save_page_content('見本農園', '野菜', '紹介です。', pg_temp.photo(1, 1), pg_temp.photo(1, 2)), 'saved', 'P1 が、公開の条件をそろえ直す');

-- 順を変える。記事を、並びの何番目かに動かす。間の記事は、1つずつずれる。
select is(public.producer_move_page_article(pg_temp.article('三'), 2), 'moved', '記事を、1つ前に動かせる');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '一,三,二', '1つ前の記事と、順が入れ替わる');
select is(public.producer_move_page_article(pg_temp.article('一'), 2), 'moved', '記事を、1つ後ろに動かせる');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '三,一,二', '1つ後ろの記事と、順が入れ替わる');
select is(public.producer_move_page_article(pg_temp.article('三'), 3), 'moved', 'いちばん前の記事を、いちばん後ろに動かせる');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '一,二,三', '間の記事は、1つずつ前にずれる');
select is(public.producer_move_page_article(pg_temp.article('三'), 1), 'moved', 'いちばん後ろの記事を、いちばん前に動かせる');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '三,一,二', '間の記事は、1つずつ後ろにずれる');
select is(
  (select array_agg(sort_order order by sort_order) from public.producer_page_articles where producer_id = '30000000-0000-0000-0000-000000000001'),
  array[1, 2, 3],
  '動かしたあとの順は、1 から詰めて振り直される'
);
select is(public.producer_move_page_article(pg_temp.article('一'), 2), 'unchanged', 'すでにその位置にある記事は、動かさない');
select is(public.producer_move_page_article(pg_temp.article('三'), 0), 'invalid', '0 番目には動かせない');
select is(public.producer_move_page_article(pg_temp.article('二'), 4), 'invalid', '記事の数より後ろには動かせない(ほかの生産者の記事は、数に入れない)');
select is(public.producer_move_page_article(pg_temp.article('一'), null), 'invalid', '位置がないときは、受け付けない');
select is(public.producer_move_page_article(pg_temp.article('P2の記事'), 1), 'not_found', 'ほかの生産者の記事の順は、変えられない');
select is(public.producer_move_page_article('40000000-0000-0000-0000-000000000009', 1), 'not_found', '記録にない記事の順は、変えられない');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '三,一,二', '動かさなかったときは、順は変わらない');
reset role;
select is((select sort_order from public.producer_page_articles where heading = 'P2の記事'), 100, 'ほかの生産者の記事の順は、変わらない');
set local role anon;
select results_eq(
  $$select heading from public.producer_page_articles order by sort_order$$,
  $$values ('三'::text), ('一'::text), ('二'::text)$$,
  '変えた順で、だれでも読める'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';

-- 削除する。
select is(public.producer_delete_page_article(pg_temp.article('P2の記事')), 'not_found', 'ほかの生産者の記事は、削除できない');
select is(public.producer_delete_page_article('40000000-0000-0000-0000-000000000009'), 'not_found', '記録にない記事は、削除できない');
select is(public.producer_delete_page_article(pg_temp.article('一')), 'deleted', '記事を削除できる');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '三,二', '削除した記事だけが消え、残りの順は変わらない');
select is(public.producer_delete_page_article(pg_temp.article('一')), 'not_found', '削除した記事は、もう一度は削除できない');
select is(public.producer_move_page_article(pg_temp.article('二'), 1), 'moved', '間の記事を削除したあとも、順を変えられる');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '二,三', '入れ替わる');

-- 10件まで(FR-291)。
select is(
  (select string_agg(public.producer_create_page_article(pg_temp.photo(1, 1), '追加' || n, '本文'), ',' order by n) from generate_series(3, 10) n),
  'saved,saved,saved,saved,saved,saved,saved,saved',
  '10件目まで登録できる'
);
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '11件目', '本文'), 'limit_reached', '11件目は登録できない');
select is((select count(*)::integer from public.producer_page_articles where producer_id = '30000000-0000-0000-0000-000000000001'), 10, '記事は、10件のままである');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '二,三,追加3,追加4,追加5,追加6,追加7,追加8,追加9,追加10', '新しい記事は、いちばん後ろに並ぶ');
select is(public.producer_update_page_article(pg_temp.article('追加10'), pg_temp.photo(1, 1), '十', '本文'), 'saved', '10件あるときも、記事を更新できる');
select is(public.producer_delete_page_article(pg_temp.article('追加3')), 'deleted', '10件あるときも、記事を削除できる');
select is(public.producer_create_page_article(pg_temp.photo(1, 1), '入れ直し', '本文'), 'saved', '削除して9件になると、また登録できる');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000001'), '二,三,追加4,追加5,追加6,追加7,追加8,追加9,十,入れ直し', '間の記事を削除したあとに登録した記事も、いちばん後ろに並ぶ');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_create_page_article(pg_temp.photo(2, 1), 'P2の2件目', '本文'), 'saved', '上限は、生産者ごとに数える');

-- 使われていない画像(OPS-043)。記事に使われている画像は返さない。
reset role;
update public.producer_page_articles set photo_path = pg_temp.photo(1, 23) where id = pg_temp.article('二');
update public.producer_page_articles set photo_path = pg_temp.photo(1, 24) where id = pg_temp.article('三');
set local role service_role;
select is_empty($$select path from public.producer_list_unused_photos(1000) path where path like '30000000-0000-0000-0000-00000000000%'$$, '記事に使われている画像は、置いてから1日を過ぎていても返さない');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_update_page_article(pg_temp.article('二'), pg_temp.photo(1, 3), '二', '本文'), 'saved', '記事の画像を差し替える');
select is(public.producer_delete_page_article(pg_temp.article('三')), 'deleted', '記事を削除する');
set local role service_role;
select results_eq(
  $$select path from public.producer_list_unused_photos(1000) path where path like '30000000-0000-0000-0000-00000000000%'$$,
  $$values (pg_temp.photo(1, 23)), (pg_temp.photo(1, 24))$$,
  '記事から外した画像と、削除した記事の画像は、置いてから1日を過ぎていれば返す'
);
reset role;
update public.producer_pages set profile_photo_path = pg_temp.photo(1, 24) where producer_id = '30000000-0000-0000-0000-000000000001';
set local role service_role;
select results_eq(
  $$select path from public.producer_list_unused_photos(1000) path where path like '30000000-0000-0000-0000-00000000000%'$$,
  $$values (pg_temp.photo(1, 23))$$,
  'ページの画像に使われている画像は、作り直したあとも返さない'
);

-- ほかの生産者の行は変わらない(TST-036)。
reset role;
select is(pg_temp.headings('30000000-0000-0000-0000-000000000002'), 'P2の記事,P2の2件目', '生産者の書き込みは、ほかの生産者の記事を変えない');
select is(pg_temp.headings('30000000-0000-0000-0000-000000000003'), 'PRの記事', '役割が外れた生産者の記事は、書き込みの関数の求めでも変わらない');
-- 生産者の行を消すと、記事も消える。
delete from public.producers where id = '30000000-0000-0000-0000-000000000002';
select is(pg_temp.headings('30000000-0000-0000-0000-000000000002'), '', '生産者の行を消すと、その生産者の記事も消える');

select * from finish();
rollback;
