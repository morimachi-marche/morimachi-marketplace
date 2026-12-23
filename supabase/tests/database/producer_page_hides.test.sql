-- 管理者が、生産者のページを非公開にし、非公開を解く(Issue #420。FR-300〜FR-307)の表と関数を確かめる。
-- ログインしている人のリクエストは、ロールを authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(97);

-- 表と関数の権限(AUTH-039〜AUTH-041、TST-036)。
select ok(
  not has_table_privilege('anon', 'public.producer_page_hide_records', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'public.producer_page_hide_records', 'insert, update, delete'),
  '非公開の記録の表は、anon からは読み書きできず、authenticated からは書き込めない'
);
select ok(
  bool_and(has_column_privilege('authenticated', 'public.producer_page_hide_records', c, 'select')),
  '非公開の記録の、理由と日時の列は、authenticated が読める(行は、行ごとの決まりで自分のものに限る)'
)
from unnest(array['id', 'producer_id', 'action', 'reason', 'changed_at']) c;
select ok(
  bool_and(not has_column_privilege('authenticated', 'public.producer_page_hide_records', c, 'select')),
  '非公開の記録の、操作した管理者、足りない項目、通知の列は、authenticated から読めない'
)
from unnest(array['changed_by_admin_id', 'missing_fields', 'notification_id']) c;
select ok(
  has_table_privilege('service_role', 'public.producer_page_hide_records', 'select')
  and not has_table_privilege('service_role', 'public.producer_page_hide_records', 'insert, update, delete'),
  '非公開の記録の表は、service_role が読めるだけで、書き込みは関数で行う'
);
select ok(
  bool_and(
    has_function_privilege('service_role', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
  ),
  '非公開にする関数と、解く関数は、service_role だけが呼べる(FR-304)'
)
from unnest(array[
  'public.producer_admin_hide_page(uuid, uuid, uuid, text)',
  'public.producer_admin_unhide_page(uuid, uuid, uuid, text)'
]::regprocedure[]) f;
select ok(
  has_function_privilege('authenticated', 'public.producer_list_page_hide_records(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.producer_list_page_hide_records(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.producer_list_page_hide_records(uuid)', 'execute'),
  '非公開の記録を読む関数は、authenticated だけが呼べる'
);
select ok(
  bool_and(
    not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '中で使う関数は、どのロールからも呼べない'
)
from unnest(array[
  'private.producer_lock_signed_in_admin(uuid, uuid)',
  'private.producer_page_hide_reason_is_valid(text)'
]::regprocedure[]) f;

-- 用意: オーナー O(ログインを終えた a1、ログインの途中 a2)、スタッフ S(b1)、外したスタッフ R(c1)、会員 M(d1)、
-- 生産者 P1(11。公開の条件がそろったページと、記事1件)、生産者 P2(21。カバー画像と紹介文がない)、
-- 生産者 P3(31。そろったページ。あとで役割を外す)、生産者 P4(41。そろったページのまま、役割が外れている)。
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
  ('00000000-0000-0000-0000-0000000000b1', 'staff@example.com'),
  ('00000000-0000-0000-0000-0000000000c1', 'removed@example.com'),
  ('00000000-0000-0000-0000-0000000000d1', 'member@example.com'),
  ('00000000-0000-0000-0000-000000000011', 'p1@example.com'),
  ('00000000-0000-0000-0000-000000000021', 'p2@example.com'),
  ('00000000-0000-0000-0000-000000000031', 'p3@example.com'),
  ('00000000-0000-0000-0000-000000000041', 'p4@example.com');
insert into public.admins (id, auth_user_id, role, removed_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'owner', null),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b1', 'staff', null),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c1', 'staff', now());
insert into public.members (id, auth_user_id, terms_agreed_at, withdrawn_at) values
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1', now(), null),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', now(), null),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000021', now(), null),
  ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000031', now(), null),
  ('00000000-0000-0000-0000-000000000042', '00000000-0000-0000-0000-000000000041', now(), null);
insert into public.producer_invitations (id, email, invited_by_admin_id, accepted_at) values
  ('20000000-0000-0000-0000-000000000001', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000002', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000003', null, '00000000-0000-0000-0000-0000000000a2', now()),
  ('20000000-0000-0000-0000-000000000004', null, '00000000-0000-0000-0000-0000000000a2', now());
insert into public.producers (id, member_id, invitation_id, terms_agreed_at, removed_at) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000012',
   '20000000-0000-0000-0000-000000000001', now(), null),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000022',
   '20000000-0000-0000-0000-000000000002', now(), null),
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000032',
   '20000000-0000-0000-0000-000000000003', now(), null),
  ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000042',
   '20000000-0000-0000-0000-000000000004', now(), null);
insert into auth.sessions (id, user_id, aal) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'aal1'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'aal1'),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', 'aal2'),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', null, now()),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', now(), now()),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', now(), now()),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', null, now()),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', now(), now()),
  ('10000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', now(), now());

create function pg_temp.photo(p_producer integer, p_number integer) returns text language sql immutable as $$
  select '30000000-0000-0000-0000-00000000000' || p_producer || '/50000000-0000-0000-0000-' || lpad(p_number::text, 12, '0') || '.jpg'
$$;
grant execute on function pg_temp.photo(integer, integer) to anon, authenticated, service_role;
insert into storage.objects (bucket_id, name, created_at) values
  ('producer-photos', pg_temp.photo(1, 1), now()),
  ('producer-photos', pg_temp.photo(1, 2), now());

update public.producer_profiles set display_name = '見本農園' where producer_id = '30000000-0000-0000-0000-000000000001';
update public.producer_pages
set introduction = '紹介です。', offerings = '野菜', cover_photo_path = pg_temp.photo(1, 1)
where producer_id = '30000000-0000-0000-0000-000000000001';
insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body) values
  ('30000000-0000-0000-0000-000000000001', 1, pg_temp.photo(1, 1), '見出し', '本文');
update public.producer_profiles set display_name = '準備中の店' where producer_id = '30000000-0000-0000-0000-000000000002';
update public.producer_pages set offerings = '卵' where producer_id = '30000000-0000-0000-0000-000000000002';
update public.producer_profiles set display_name = 'あとで外れる店'
where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_pages
set introduction = '紹介', offerings = '米', cover_photo_path = pg_temp.photo(3, 1)
where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_profiles set display_name = '外れた店' where producer_id = '30000000-0000-0000-0000-000000000004';
update public.producer_pages
set introduction = '紹介', offerings = '茶', cover_photo_path = pg_temp.photo(4, 1)
where producer_id = '30000000-0000-0000-0000-000000000004';
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000004';

-- 呼び出しを短く書くための関数。a は管理者(o: オーナー、s: スタッフ)、p は生産者の番号。
create function pg_temp.hide(a text, p integer, reason text) returns public.producer_page_hide_result language sql as $$
  select public.producer_admin_hide_page(
    ('10000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    ('00000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    ('30000000-0000-0000-0000-00000000000' || p)::uuid, reason)
$$;
create function pg_temp.unhide(a text, p integer, reason text) returns public.producer_page_hide_result language sql as $$
  select public.producer_admin_unhide_page(
    ('10000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    ('00000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    ('30000000-0000-0000-0000-00000000000' || p)::uuid, reason)
$$;

-- 非公開にできるのと、解けるのは、ログインを終えた、外されていない管理者だけである(FR-300、FR-304、AUTH-039)。
select is(
  (public.producer_admin_hide_page('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '会員の画面からは、非公開にできない'
);
select is(
  (public.producer_admin_hide_page('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', 'ログインの途中のオーナーの画面からは、非公開にできない'
);
select is(
  (public.producer_admin_hide_page('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '外したスタッフは、非公開にできない'
);
select is(
  (public.producer_admin_hide_page('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '2段階目を終えた生産者は、自分のページも非公開にできない'
);
select is(
  (public.producer_admin_hide_page('10000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '記録にないセッションからは、非公開にできない'
);
select is(
  (select count(*)::integer from public.producer_pages where hidden_at is not null)
    + (select count(*)::integer from public.producer_page_hide_records)
    + (select count(*)::integer from public.sent_notifications),
  0, '断ったときは、状態、記録、通知のどれも書かない'
);

-- 理由(FR-300)。
select is((pg_temp.hide('o', 1, null)).status, 'invalid_reason', '理由がないと、非公開にできない');
select is((pg_temp.hide('o', 1, '')).status, 'invalid_reason', '理由が空だと、非公開にできない');
select is((pg_temp.hide('o', 1, '   ')).status, 'invalid_reason', '理由が空白だけだと、非公開にできない');
select is((pg_temp.hide('o', 1, ' 理由')).status, 'invalid_reason', '前後に空白のある理由は、受け付けない');
select is((pg_temp.hide('o', 1, repeat('あ', 501))).status, 'invalid_reason', '501文字の理由は、受け付けない');
select is((pg_temp.hide('o', 1, E'1行目\r\n2行目')).status, 'invalid_reason', 'CR を含む理由は、受け付けない');
select is(
  (pg_temp.hide('o', 9, '理由')).status, 'not_found', '記録にない生産者のページは、非公開にできない'
);
select is(
  (pg_temp.hide('o', 4, '理由')).status, 'removed', '役割が外れた生産者のページは、非公開にしない(開けないため)'
);
select is(
  (select count(*)::integer from public.producer_pages where hidden_at is not null)
    + (select count(*)::integer from public.producer_page_hide_records)
    + (select count(*)::integer from public.sent_notifications),
  0, '理由の形が違うときと、相手が違うときは、何も書かない'
);

-- 非公開にする前は、公開している。
select ok(private.producer_page_is_public('30000000-0000-0000-0000-000000000001'), '非公開にする前の P1 のページは、公開している');

-- スタッフが、P1 のページを非公開にする(FR-300。オーナーとスタッフの両方が使える)。
create temp table hide1 as select * from pg_temp.hide('s', 1, repeat('あ', 500));
grant select on hide1 to anon, authenticated;
select is((select status from hide1), 'hidden', 'スタッフが、500文字の理由で、P1 のページを非公開にできる');
select is((select cardinality(notification_ids) from hide1), 1, '非公開にすると、通知の id を1つ返す');
select ok(
  (select hidden_at is not null from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  '非公開にした日時が入る'
);
select row_eq(
  $$select introduction, offerings, cover_photo_path from public.producer_pages
    where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row('紹介です。'::text, '野菜'::text, pg_temp.photo(1, 1)),
  '非公開にしても、ページの中身は変えない'
);
select row_eq(
  $$select producer_id, action, reason, changed_by_admin_id, missing_fields, notification_id = (select notification_ids[1] from hide1)
    from public.producer_page_hide_records$$,
  row('30000000-0000-0000-0000-000000000001'::uuid, 'hidden'::text, repeat('あ', 500),
    '00000000-0000-0000-0000-0000000000b2'::uuid, null::text[], true),
  '非公開にしたことを、操作した管理者、理由とともに記録する(FR-307)'
);
select row_eq(
  $$select kind, recipient_producer_id, id = (select notification_ids[1] from hide1), sent_at from public.sent_notifications$$,
  row('producer_page_hidden'::text, '30000000-0000-0000-0000-000000000001'::uuid, true, null::timestamptz),
  '非公開にすると、その生産者への通知を1件記録する(FR-302)'
);
select ok(
  not private.producer_page_is_public('30000000-0000-0000-0000-000000000001'),
  '非公開にしたページは、公開の条件がそろっていても、公開していない(FR-301)'
);
select ok(private.producer_page_is_public('30000000-0000-0000-0000-000000000003'), 'ほかの生産者のページは、公開のままである');

-- すでに非公開のページ。
select is((pg_temp.hide('o', 1, '別の理由')).status, 'already_hidden', 'すでに非公開のページは、もう一度非公開にしない');
select is(
  (select count(*)::integer from public.producer_page_hide_records) + (select count(*)::integer from public.sent_notifications),
  2, 'すでに非公開のときは、記録も通知も増えない'
);

-- 読める範囲(FR-301、AUTH-039)。
set local role anon;
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  0, 'ログインしていない人は、非公開のページの情報を読めない'
);
select is(
  (select count(*)::integer from public.producer_page_articles where producer_id = '30000000-0000-0000-0000-000000000001'),
  0, 'ログインしていない人は、非公開のページの記事を読めない'
);
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000003'),
  1, 'ログインしていない人は、ほかの公開しているページを読める'
);
select throws_ok($$select reason from public.producer_page_hide_records$$, '42501', null, 'ログインしていない人は、非公開の記録を読めない');
select throws_ok(
  $$select public.producer_admin_unhide_page('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    '30000000-0000-0000-0000-000000000001', '理由')$$,
  '42501', null, 'ログインしていない人は、解く関数を呼べない'
);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  0, '会員は、非公開のページの情報を読めない'
);
select is((select count(*)::integer from public.producer_page_hide_records), 0, '会員は、非公開の記録を読めない');
select is(
  (select count(*)::integer from public.producer_list_page_hide_records('30000000-0000-0000-0000-000000000001')),
  0, '会員は、記録を読む関数からも読めない'
);

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  0, 'ほかの生産者は、非公開のページの情報を読めない'
);
select is((select count(*)::integer from public.producer_page_hide_records), 0, 'ほかの生産者は、P1 の非公開の記録(理由)を読めない');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  (select hidden_at is not null from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  true, '生産者は、自分のページが非公開であることを読める'
);
select is(
  (select count(*)::integer from public.producer_page_articles where producer_id = '30000000-0000-0000-0000-000000000001'),
  1, '生産者は、非公開の間も、自分の記事を読める'
);
select results_eq(
  $$select action, reason from public.producer_page_hide_records$$,
  $$values ('hidden'::text, repeat('あ', 500))$$,
  '生産者は、自分のページの非公開の理由を読める'
);
select throws_ok(
  $$select changed_by_admin_id from public.producer_page_hide_records$$,
  '42501', null, '生産者は、操作した管理者を読めない'
);
select throws_ok(
  $$update public.producer_pages set hidden_at = null$$, '42501', null, '生産者は、表を書き換えて非公開を解くことはできない(FR-304)'
);
select throws_ok(
  $$select public.producer_admin_unhide_page('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    '30000000-0000-0000-0000-000000000001', '理由')$$,
  '42501', null, '生産者は、解く関数を呼べない(FR-304)'
);
select is(
  (select count(*)::integer from public.producer_list_page_hide_records('30000000-0000-0000-0000-000000000001')),
  0, '生産者は、管理者向けの記録を読む関数からは読めない'
);
-- 非公開の間も、生産者は、ページの情報を更新できる(FR-303)。
select is(
  public.producer_save_page_content('見本農園', '野菜と果物', '直した紹介です。', pg_temp.photo(1, 2), null),
  'saved', '非公開の間も、ページの情報を保存できる(FR-303)'
);
reset role;
select ok(
  (select hidden_at is not null from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  '生産者が保存しても、非公開のままである(FR-304)'
);

-- 管理者は、非公開のページと、記録を読める。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(
  (select offerings from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  '野菜と果物', '管理者は、非公開のページの情報を読める'
);
select results_eq(
  $$select action, reason, changed_by_email from public.producer_list_page_hide_records('30000000-0000-0000-0000-000000000001')$$,
  $$values ('hidden'::text, repeat('あ', 500), 'staff@example.com'::text)$$,
  '管理者は、記録を、操作した管理者のメールアドレスとともに読める(FR-307)'
);
select is(
  (select count(*)::integer from public.producer_list_page_hide_records('30000000-0000-0000-0000-000000000002')),
  0, '記録のない生産者では、行を返さない'
);
reset role;

-- 非公開を解く(FR-304〜FR-307)。
select is(
  (public.producer_admin_unhide_page('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '会員の画面からは、解けない'
);
select is(
  (public.producer_admin_unhide_page('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', 'ログインの途中のオーナーの画面からは、解けない'
);
select is(
  (public.producer_admin_unhide_page('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '外したスタッフは、解けない'
);
select is(
  (public.producer_admin_unhide_page('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '2段階目を終えた生産者は、管理用の鍵で呼ばれても、自分のページの非公開を解けない(FR-304)'
);
select is((pg_temp.unhide('o', 1, null)).status, 'invalid_reason', '理由がないと、解けない(FR-304)');
select is((pg_temp.unhide('o', 1, '')).status, 'invalid_reason', '理由が空だと、解けない');
select is((pg_temp.unhide('o', 1, repeat('あ', 501))).status, 'invalid_reason', '501文字の理由では、解けない');
select is((pg_temp.unhide('o', 9, '理由')).status, 'not_found', '記録にない生産者のページは、解けない');
select is((pg_temp.unhide('o', 3, '理由')).status, 'not_hidden', '非公開でないページは、解かない');
select is(
  (select count(*)::integer from public.producer_page_hide_records) + (select count(*)::integer from public.sent_notifications),
  2, '解けなかったときは、記録も通知も増えない'
);
select ok(
  (select hidden_at is not null from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  '解けなかったときは、非公開のままである'
);

create temp table unhide1 as select * from pg_temp.unhide('o', 1, E'直したことを確認しました。\n2行目');
select is((select status from unhide1), 'unhidden', 'オーナーが、理由を入れて、非公開を解ける');
select is((select cardinality(notification_ids) from unhide1), 1, '解くと、通知の id を1つ返す');
select row_eq(
  $$select hidden_at, introduction, offerings, cover_photo_path from public.producer_pages
    where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row(null::timestamptz, '直した紹介です。'::text, '野菜と果物'::text, pg_temp.photo(1, 2)),
  '解くと、非公開の日時が消え、非公開の間に生産者が変えた内容は、変えたあとのままである(FR-305)'
);
select ok(
  private.producer_page_is_public('30000000-0000-0000-0000-000000000001'),
  '公開の条件がそろっているページは、解くと公開に戻る(FR-305)'
);
select row_eq(
  $$select action, reason, changed_by_admin_id, missing_fields, notification_id = (select notification_ids[1] from unhide1)
    from public.producer_page_hide_records where action = 'unhidden'$$,
  row('unhidden'::text, E'直したことを確認しました。\n2行目'::text, '00000000-0000-0000-0000-0000000000a2'::uuid,
    '{}'::text[], true),
  '解いたことを、操作した管理者、理由、足りない項目(なし)とともに記録する(FR-307)'
);
select row_eq(
  $$select kind, recipient_producer_id from public.sent_notifications where id = (select notification_ids[1] from unhide1)$$,
  row('producer_page_unhidden'::text, '30000000-0000-0000-0000-000000000001'::uuid),
  '解くと、その生産者への通知を1件記録する(FR-306)'
);
select is((pg_temp.unhide('o', 1, '理由')).status, 'not_hidden', '続けて解いても、2回目は何もしない');
select is(
  (select count(*)::integer from public.producer_page_hide_records) + (select count(*)::integer from public.sent_notifications),
  4, '続けて解いても、記録と通知は増えない'
);
set local role anon;
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001')
    + (select count(*)::integer from public.producer_page_articles where producer_id = '30000000-0000-0000-0000-000000000001'),
  2, '解いたあとは、ログインしていない人が、ページの情報と記事を読める'
);
reset role;

-- 公開の条件がそろっていないページ(P2。カバー画像と紹介文がない)。
select is((pg_temp.hide('o', 2, '理由')).status, 'hidden', '準備中のページも、非公開にできる');
create temp table unhide2 as select * from pg_temp.unhide('s', 2, '理由');
select is((select status from unhide2), 'unhidden', 'スタッフが、非公開を解ける');
select is(
  (select missing_fields from public.producer_page_hide_records
   where producer_id = '30000000-0000-0000-0000-000000000002' and action = 'unhidden'),
  array['cover_photo', 'introduction'],
  '解いたときに足りない公開の項目を、画面の欄の順に記録する(FR-306)'
);
select ok(
  not private.producer_page_is_public('30000000-0000-0000-0000-000000000002'),
  '公開の条件がそろっていないページは、解いても準備中のままである(FR-305)'
);
select is((select cardinality(notification_ids) from unhide2), 1, '準備中のままでも、解いた通知は記録する(FR-306)');
update public.producer_profiles set display_name = null where producer_id = '30000000-0000-0000-0000-000000000002';
update public.producer_pages set offerings = null where producer_id = '30000000-0000-0000-0000-000000000002';
select is((pg_temp.hide('o', 2, '理由')).status, 'hidden', '解いたページを、もう一度非公開にできる');
select is((pg_temp.unhide('o', 2, '理由')).status, 'unhidden', 'もう一度解ける');
select is(
  (select missing_fields from public.producer_page_hide_records
   where producer_id = '30000000-0000-0000-0000-000000000002' and action = 'unhidden'
   order by changed_at desc, (missing_fields @> array['display_name']) desc limit 1),
  array['display_name', 'offerings', 'cover_photo', 'introduction'],
  '4つとも足りないときは、4つを記録する'
);

-- 非公開にしたあとで、役割が外れた生産者(P3)。
select is((pg_temp.hide('o', 3, '理由')).status, 'hidden', 'P3 のページを非公開にできる');
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000003';
create temp table unhide3 as select * from pg_temp.unhide('o', 3, '退会のため');
select is((select status from unhide3), 'unhidden', '役割が外れた生産者のページの非公開も、解ける');
select is((select notification_ids from unhide3), '{}'::uuid[], '役割が外れた生産者には、通知しない(FR-306)');
select row_eq(
  $$select reason, notification_id, missing_fields from public.producer_page_hide_records
    where producer_id = '30000000-0000-0000-0000-000000000003' and action = 'unhidden'$$,
  row('退会のため'::text, null::uuid, '{}'::text[]),
  '役割が外れた生産者でも、解いたことは記録する(FR-307)'
);
select is(
  (select count(*)::integer from public.sent_notifications where recipient_producer_id = '30000000-0000-0000-0000-000000000003'),
  1, '役割が外れた生産者への通知は、非公開にしたときの1件だけである'
);
select ok(
  not private.producer_page_is_public('30000000-0000-0000-0000-000000000003'),
  '役割が外れた生産者のページは、解いても公開に戻らない(FR-305)'
);

-- 表の決まり。
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id)
    values ('30000000-0000-0000-0000-000000000001', 'hidden', '理由', '00000000-0000-0000-0000-0000000000a2')$$,
  '23514', null, '非公開にした記録は、通知がないと作れない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id)
    values ('30000000-0000-0000-0000-000000000001', 'unhidden', '理由', '00000000-0000-0000-0000-0000000000a2')$$,
  '23514', null, '解いた記録は、足りない項目(空の並びを含む)がないと作れない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, missing_fields)
    values ('30000000-0000-0000-0000-000000000001', 'unhidden', '理由', '00000000-0000-0000-0000-0000000000a2', array['shop_address'])$$,
  '23514', null, '足りない項目に、公開の条件でない項目は入れられない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id)
    values ('30000000-0000-0000-0000-000000000001', 'removed', '理由', '00000000-0000-0000-0000-0000000000a2')$$,
  '23514', null, '決めた2つのほかの操作は、記録できない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, missing_fields)
    values ('30000000-0000-0000-0000-000000000001', 'unhidden', '', '00000000-0000-0000-0000-0000000000a2', '{}')$$,
  '23514', null, '理由が空の記録は、作れない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, missing_fields, notification_id)
    values ('30000000-0000-0000-0000-000000000001', 'unhidden', '理由', '00000000-0000-0000-0000-0000000000a2', '{}',
      (select notification_ids[1] from hide1))$$,
  '23505', null, '1つの通知を、2つの記録から指せない'
);
select throws_ok(
  $$insert into public.sent_notifications (id, kind, recipient_member_id)
    values (gen_random_uuid(), 'producer_page_hidden', '00000000-0000-0000-0000-000000000012')$$,
  '23514', null, '非公開の通知の宛先は、生産者だけである'
);
select throws_ok(
  $$insert into public.sent_notifications (id, kind, recipient_member_id)
    values (gen_random_uuid(), 'producer_page_unhidden', '00000000-0000-0000-0000-000000000012')$$,
  '23514', null, '解いた通知の宛先は、生産者だけである'
);

select * from finish();
rollback;
