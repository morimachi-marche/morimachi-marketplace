-- 生産者が、自分のページを公開し、準備中に戻す操作(Issue #445。FR-294、FR-334、FR-335)を確かめる。
-- 公開できるのは、公開の5つの項目がそろい、管理者が公開停止にしていない、自分のページだけであること、公開中は公開の項目を空にできないこと、
-- 準備中に戻しても内容が残ること、管理者が公開停止を解除すると、公開停止にする前の状態に戻ること(FR-305)、役割が外れると公開の状態も外れること(TRN-041)を確かめる。
begin;
select plan(82);

select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '公開する関数と、準備中に戻す関数は、authenticated だけが呼べる'
)
from unnest(array['public.producer_publish_page()', 'public.producer_unpublish_page()']::regprocedure[]) f;
select ok(
  not has_function_privilege('anon', f, 'execute')
  and not has_function_privilege('authenticated', f, 'execute')
  and not has_function_privilege('service_role', f, 'execute'),
  '公開中のページの表示名を守るトリガーの関数は、どのロールからも呼べない'
)
from (select 'private.producer_reject_empty_display_name_while_public()'::regprocedure f) t;

-- 用意: オーナー O(a1)。生産者 P1(11。5つの項目がそろっている)、P2(21。何も入れていない)、P3(31。そろっている。管理者が公開停止にする)、
-- P4(41。そろっている。役割を外す)。会員 M(51。生産者でない)。
delete from public.login_sessions;
delete from public.producer_page_hide_records;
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
  ('00000000-0000-0000-0000-000000000011', 'p1@example.com'),
  ('00000000-0000-0000-0000-000000000021', 'p2@example.com'),
  ('00000000-0000-0000-0000-000000000031', 'p3@example.com'),
  ('00000000-0000-0000-0000-000000000041', 'p4@example.com'),
  ('00000000-0000-0000-0000-000000000051', 'member@example.com');
insert into public.admins (id, auth_user_id, role) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'owner');
insert into public.members (id, auth_user_id, terms_agreed_at) values
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', now()),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000021', now()),
  ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000031', now()),
  ('00000000-0000-0000-0000-000000000042', '00000000-0000-0000-0000-000000000041', now()),
  ('00000000-0000-0000-0000-000000000052', '00000000-0000-0000-0000-000000000051', now());
insert into public.producer_invitations (id, email, invited_by_admin_id, accepted_at) values
  ('20000000-0000-0000-0000-000000000001', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000002', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000003', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000004', null, '00000000-0000-0000-0000-0000000000a2', now());
insert into public.producers (id, member_id, invitation_id, terms_agreed_at) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000001', now()),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000022', '20000000-0000-0000-0000-000000000002', now()),
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000032', '20000000-0000-0000-0000-000000000003', now()),
  ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000042', '20000000-0000-0000-0000-000000000004', now());
insert into auth.sessions (id, user_id, aal)
select ('10000000-0000-0000-0000-0000000000' || n)::uuid, ('00000000-0000-0000-0000-0000000000' || n)::uuid, 'aal2'
from unnest(array['a1', '11', '21', '31', '41', '51']) n;
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at)
select ('10000000-0000-0000-0000-0000000000' || n)::uuid, ('00000000-0000-0000-0000-0000000000' || n)::uuid, now(), now()
from unnest(array['a1', '11', '21', '31', '41', '51']) n;

create function pg_temp.producer(p integer) returns uuid language sql immutable as $$
  select ('30000000-0000-0000-0000-00000000000' || p)::uuid
$$;
create function pg_temp.photo(p integer, n integer) returns text language sql immutable as $$
  select pg_temp.producer(p)::text || '/50000000-0000-0000-0000-' || lpad(n::text, 12, '0') || '.jpg'
$$;
-- ログインしている人を切り替える。n は、上の用意の番号(11、21、31、41、51)。
create function pg_temp.sign_in(n text) returns void language sql as $$
  select set_config('request.jwt.claims', format(
    '{"sub": "00000000-0000-0000-0000-0000000000%s", "session_id": "10000000-0000-0000-0000-0000000000%s", "role": "authenticated", "aal": "aal2"}',
    n, n), true);
$$;
create function pg_temp.published(p integer) returns boolean language sql as $$
  select published_at is not null from public.producer_pages where producer_id = pg_temp.producer(p)
$$;
create function pg_temp.hide(p integer) returns text language sql as $$
  select (public.producer_admin_hide_page('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.producer(p), '理由')).status
$$;
create function pg_temp.unhide(p integer) returns text language sql as $$
  select (public.producer_admin_unhide_page('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.producer(p),
    (select r.id from public.producer_page_hide_records r where r.producer_id = pg_temp.producer(p) and r.action = 'hidden'
      and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)),
    '理由')).status
$$;
grant execute on function pg_temp.producer(integer), pg_temp.photo(integer, integer), pg_temp.sign_in(text), pg_temp.published(integer)
  to anon, authenticated;

update public.producer_profiles set display_name = '店' || right(producer_id::text, 1)
where producer_id in (pg_temp.producer(1), pg_temp.producer(3), pg_temp.producer(4));
update public.producer_pages pg
set introduction = '紹介です。', offerings = '野菜',
    cover_photo_path = pg_temp.photo(right(pg.producer_id::text, 1)::integer, 1),
    profile_photo_path = pg_temp.photo(right(pg.producer_id::text, 1)::integer, 2),
    shop_address = '見本町1-2-3'
where producer_id in (pg_temp.producer(1), pg_temp.producer(3), pg_temp.producer(4));
-- P1 の画像のファイル(空にしたあとに、入れ直して保存するため)。
insert into storage.objects (bucket_id, name, created_at) values
  ('producer-photos', pg_temp.photo(1, 1), now()),
  ('producer-photos', pg_temp.photo(1, 2), now());
insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body) values
  (pg_temp.producer(1), 1, pg_temp.photo(1, 3), '記事', '本文');

select is(
  (select count(*)::integer from public.producer_pages where published_at is null), 4,
  '5つの項目がそろっていても、公開する前のページは、公開した日時が空(準備中)である(FR-334)'
);
select ok(not private.producer_page_is_public(pg_temp.producer(1)), '5つの項目がそろっていても、公開する前のページは、公開していない');

-- 呼べる人(AUTH-039)。
set local role anon;
select throws_ok($$select public.producer_publish_page()$$, '42501', null, 'ログインしていない人は、公開する関数を呼べない');
select throws_ok($$select public.producer_unpublish_page()$$, '42501', null, 'ログインしていない人は、準備中に戻す関数を呼べない');
set local role authenticated;
select pg_temp.sign_in('51');
select is((public.producer_publish_page()).status, 'not_producer', '生産者でない会員は、公開できない');
select is(public.producer_unpublish_page(), 'not_producer', '生産者でない会員は、準備中に戻せない');

-- 項目が足りないページは、公開できない(FR-334)。
select pg_temp.sign_in('21');
create temp table missing2 as select * from public.producer_publish_page();
select is((select status from missing2), 'missing', '公開の項目が足りないページは、公開できない');
select is(
  (select missing_fields from missing2), array['display_name', 'offerings', 'cover_photo', 'profile_photo', 'introduction'],
  '足りない項目を、画面の欄の順に返す(5つとも足りないとき)'
);
select is(public.producer_save_page_content('準備中の店', '卵'), 'saved', '準備中のページは、公開の項目が足りないまま保存できる');
select is(
  (select missing_fields from public.producer_publish_page()), array['cover_photo', 'profile_photo', 'introduction'],
  '足りない項目だけを返す'
);
select ok(not pg_temp.published(2), '公開できなかったページは、準備中のままである');
select is(public.producer_unpublish_page(), 'not_public', '公開していないページは、準備中に戻す操作を受け付けない');

-- 公開する(FR-334)。
select pg_temp.sign_in('11');
select is((public.producer_publish_page()).status, 'published', '5つの項目がそろったページを、公開できる');
select is(
  (select published_at from public.producer_pages where producer_id = pg_temp.producer(1)), now(),
  '公開した日時が入る'
);
select ok(private.producer_page_is_public(pg_temp.producer(1)), '公開したページは、公開している');
select is(
  (select array_agg(right(producer_id::text, 1) order by producer_id) from public.producer_pages where published_at is not null),
  array['1'], '公開しても、ほかの生産者のページは公開されない'
);
set local role anon;
select results_eq(
  $$select producer_id from public.producer_pages$$, $$values (pg_temp.producer(1))$$,
  '公開したページの情報は、ログインしていない人が読める。公開していないページは、5つがそろっていても読めない(FR-294)'
);
select results_eq(
  $$select heading from public.producer_page_articles$$, $$values ('記事'::text)$$,
  '公開したページの記事は、ログインしていない人が読める'
);
select is(
  (select array_agg(right(producer_id::text, 1)) from public.producer_list_public(100, 0)), array['1'],
  '公開したページの生産者は、生産者の一覧に出る(FR-296)'
);
select is(
  (select array_agg(right(producer_id::text, 1)) from public.producer_search_public('店', 100, 0)), array['1'],
  '公開したページの生産者だけが、検索の結果に出る(FR-297)'
);
set local role authenticated;
select is((public.producer_publish_page()).status, 'already_public', 'すでに公開しているページは、もう一度公開しても、何も変えない');

-- ほかの生産者のページは、変えられない(関数は、ログインの状態から自分のページを決める)。
select pg_temp.sign_in('21');
select is(public.producer_unpublish_page(), 'not_public', 'ほかの生産者が準備中に戻す関数を呼んでも、自分のページ(準備中)への操作になる');
select ok(pg_temp.published(1), 'ほかの生産者が呼んでも、P1 のページは公開のままである');
select throws_ok(
  $$update public.producer_pages set published_at = null$$, '42501', null, '生産者は、表を書き換えて、公開の状態を変えることはできない'
);

-- 公開中は、公開の項目を空にできない(FR-294)。
select pg_temp.sign_in('11');
select is(public.producer_save_page_content(null, '野菜', '紹介です。', pg_temp.photo(1, 1), pg_temp.photo(1, 2)), 'public_field_required', '公開中は、表示名を空にして保存できない');
select is(public.producer_save_page_content('店1', null, '紹介です。', pg_temp.photo(1, 1), pg_temp.photo(1, 2)), 'public_field_required', '公開中は、売っているものを空にして保存できない');
select is(public.producer_save_page_content('店1', '野菜', null, pg_temp.photo(1, 1), pg_temp.photo(1, 2)), 'public_field_required', '公開中は、紹介文を空にして保存できない');
select is(public.producer_save_page_content('店1', '野菜', '紹介です。', null, pg_temp.photo(1, 2)), 'public_field_required', '公開中は、カバー画像を空にして保存できない');
select is(public.producer_save_page_content('店1', '野菜', '紹介です。', pg_temp.photo(1, 1), null), 'public_field_required', '公開中は、プロフィール画像を空にして保存できない');
select is(public.producer_save_page('店1', null), 'invalid', '前の保存の関数でも、公開中は、紹介文を空にできない');
select is(public.producer_save_page(null, '紹介です。'), 'invalid', '前の保存の関数でも、公開中は、表示名を空にできない');
select is(public.producer_save_page_content('新しい店', '果物', '新しい紹介', pg_temp.photo(1, 1), pg_temp.photo(1, 2)), 'saved', '公開中も、5つの項目を入れたままなら、内容を変えて保存できる');
select is(public.producer_save_shop(), 'saved', '公開中も、店の情報は空にできる(公開の項目でないため)');
set local role anon;
select row_eq(
  $$select pp.display_name, pg.offerings, pg.introduction, pg.cover_photo_path, pg.profile_photo_path, pg.shop_address
    from public.producer_pages pg join public.producer_profiles pp using (producer_id)$$,
  row('新しい店'::text, '果物'::text, '新しい紹介'::text, pg_temp.photo(1, 1), pg_temp.photo(1, 2), null::text),
  '断られた保存は何も変えず、公開中に保存した内容は、すぐにログインしていない人に見える'
);
reset role;
select throws_ok(
  format('update public.producer_pages set %I = null where producer_id = pg_temp.producer(1)', c),
  '23514', null, '表の決まりでも、公開中のページの ' || c || ' は空にできない'
)
from unnest(array['introduction', 'offerings', 'cover_photo_path', 'profile_photo_path']) c;
select throws_ok(
  $$update public.producer_profiles set display_name = null where producer_id = pg_temp.producer(1)$$,
  '23514', null, '表のトリガーでも、公開中のページの表示名は空にできない'
);
select lives_ok(
  $$update public.producer_profiles set display_name = null where producer_id = pg_temp.producer(2)$$,
  '準備中のページの表示名は、空にできる'
);

-- 準備中に戻す(FR-335)。
set local role authenticated;
select is(public.producer_unpublish_page(), 'unpublished', '公開中のページを、準備中に戻せる');
select ok(not pg_temp.published(1), '準備中に戻すと、公開した日時が空になる');
select row_eq(
  $$select pp.display_name, pg.offerings, pg.introduction, pg.cover_photo_path, pg.profile_photo_path,
      (select count(*)::integer from public.producer_page_articles a where a.producer_id = pg.producer_id)
    from public.producer_pages pg join public.producer_profiles pp using (producer_id) where pg.producer_id = pg_temp.producer(1)$$,
  row('新しい店'::text, '果物'::text, '新しい紹介'::text, pg_temp.photo(1, 1), pg_temp.photo(1, 2), 1),
  '準備中に戻しても、内容と記事は消えない'
);
select is(public.producer_unpublish_page(), 'not_public', '準備中のページを、もう一度準備中に戻そうとしても、何も変えない');
set local role anon;
select is_empty($$select 1 from public.producer_pages$$, '準備中に戻したページの情報は、ログインしていない人には読めない');
select is_empty($$select 1 from public.producer_page_articles$$, '準備中に戻したページの記事は、ログインしていない人には読めない');
select is_empty($$select 1 from public.producer_list_public(100, 0)$$, '準備中に戻したページの生産者は、生産者の一覧に出ない');
set local role authenticated;
select is(public.producer_save_page_content(), 'saved', '準備中に戻したページは、公開の項目を空にして保存できる');
select is((public.producer_publish_page()).status, 'missing', '空にしたあとは、公開できない');
select is(public.producer_save_page_content('店1', '野菜', '紹介です。', pg_temp.photo(1, 1), pg_temp.photo(1, 2)), 'saved', '入れ直して保存できる');
select ok(not pg_temp.published(1), '保存しただけでは、公開されない(FR-334)');
select is((public.producer_publish_page()).status, 'published', '準備中に戻したページを、もう一度公開できる(FR-335)');

-- 管理者が公開停止にしている間は、公開も、準備中に戻すこともできない。解除すると、公開停止にする前の状態に戻る(FR-304、FR-305)。
reset role;
select is(pg_temp.hide(1), 'hidden', '管理者が、公開中の P1 のページを公開停止にする');
select is(pg_temp.hide(3), 'hidden', '管理者が、準備中の P3 のページを公開停止にする');
set local role authenticated;
select is(public.producer_unpublish_page(), 'hidden', '公開停止の間は、準備中に戻す操作を受け付けない');
select is((public.producer_publish_page()).status, 'hidden', '公開停止の間は、公開中だったページも、公開の操作を受け付けない');
select is(public.producer_save_page_content('店1', null, '紹介です。', pg_temp.photo(1, 1), pg_temp.photo(1, 2)), 'public_field_required', '公開停止の間も、公開していたページの公開の項目は、空にできない');
select pg_temp.sign_in('31');
select is((public.producer_publish_page()).status, 'hidden', '公開停止の間は、準備中だったページを公開できない(FR-304)');
reset role;
select ok(pg_temp.published(1) and not pg_temp.published(3), '公開停止にしても、断られた操作のあとも、公開の状態(公開した日時)は変わらない');
select ok(
  not private.producer_page_is_public(pg_temp.producer(1)) and not private.producer_page_is_public(pg_temp.producer(3)),
  '公開停止の間は、公開していたページも、公開していない(FR-301)'
);
select is(pg_temp.unhide(1), 'unhidden', '管理者が、P1 のページの公開停止を解除する');
select is(pg_temp.unhide(3), 'unhidden', '管理者が、P3 のページの公開停止を解除する');
select ok(private.producer_page_is_public(pg_temp.producer(1)), '公開していたページは、解除すると公開に戻る(FR-305)');
select ok(
  not private.producer_page_is_public(pg_temp.producer(3)),
  '準備中だったページは、5つの項目がそろっていても、解除しても準備中のままである(FR-305)'
);
select results_eq(
  $$select right(producer_id::text, 1), page_published, missing_fields from public.producer_page_hide_records
    where action = 'unhidden' order by producer_id$$,
  $$values ('1', true, '{}'::text[]), ('3', false, '{}'::text[])$$,
  '解除したときに、生産者がページを公開していたかを記録する(通知を送り直しても同じ文面にするため。FR-306)'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, missing_fields, hidden_record_id, open_hides_after)
    select pg_temp.producer(1), 'unhidden', '理由', '00000000-0000-0000-0000-0000000000a2', '{}'::text[],
      (select id from public.producer_page_hide_records where action = 'hidden' limit 1), 0$$,
  '23514', null, '解除した記録は、公開していたかがないと作れない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, page_published, notification_id, open_hides_after)
    values (pg_temp.producer(1), 'hidden', '理由', '00000000-0000-0000-0000-0000000000a2', true,
      (select notification_id from public.producer_page_hide_records where action = 'hidden' limit 1), 1)$$,
  '23514', null, '公開停止にした記録には、公開していたかを入れられない'
);
set local role authenticated;
select is((public.producer_publish_page()).status, 'published', '公開停止が解除されたあとは、準備中だったページを公開できる');

-- 公開の条件の関数は、公開した日時のほかに、5つの項目も確かめる(2つ目の守り)。表の決まりとトリガーを止めて確かめる。
reset role;
alter table public.producer_pages drop constraint producer_pages_published_content_check;
alter table public.producer_profiles disable trigger producer_profiles_reject_empty_display_name_while_public;
create function pg_temp.public_without(col text) returns boolean language plpgsql as $$
declare
  v_result boolean;
  v_table text := case col when 'display_name' then 'producer_profiles' else 'producer_pages' end;
  v_saved text;
begin
  execute format('select %I from public.%I where producer_id = $1', col, v_table) into v_saved using pg_temp.producer(3);
  execute format('update public.%I set %I = null where producer_id = $1', v_table, col) using pg_temp.producer(3);
  v_result := private.producer_page_is_public(pg_temp.producer(3));
  execute format('update public.%I set %I = $1 where producer_id = $2', v_table, col) using v_saved, pg_temp.producer(3);
  return v_result;
end;
$$;
select ok(
  not pg_temp.public_without(c) and private.producer_page_is_public(pg_temp.producer(3)),
  '公開した日時があっても、' || c || ' が空のページは、公開していない。入れ直すと、公開に戻る'
)
from unnest(array['display_name', 'introduction', 'offerings', 'cover_photo_path', 'profile_photo_path']) c;

-- 役割が外れると、公開の状態も外れる(TRN-041)。
select pg_temp.sign_in('41');
set local role authenticated;
select is((public.producer_publish_page()).status, 'published', 'P4 が、ページを公開する');
reset role;
update public.producers set removed_at = now() where id = pg_temp.producer(4);
select ok(not pg_temp.published(4), '役割が外れると、公開した日時も消える');
select ok(not private.producer_page_is_public(pg_temp.producer(4)), '役割が外れた生産者のページは、公開していない(FR-163)');
select throws_ok(
  $$update public.producer_pages set published_at = now() where producer_id = pg_temp.producer(4)$$,
  'P0001', 'producer_role_removed', '役割が外れた生産者のページには、公開した日時を書き込めない'
);
set local role authenticated;
select is((public.producer_publish_page()).status, 'not_producer', '役割が外れた生産者は、公開できない');
select is(public.producer_unpublish_page(), 'not_producer', '役割が外れた生産者は、準備中に戻せない');
reset role;
select ok(pg_temp.published(1) and pg_temp.published(3), '役割が外れても、ほかの生産者のページは、公開のままである');

select * from finish();
rollback;
