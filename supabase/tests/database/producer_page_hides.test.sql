-- 管理者が、生産者のページを公開停止にし、公開停止を解除する(Issue #420。FR-300〜FR-307)の表と関数を確かめる。
-- 公開停止は、問題1件ごとの記録で、1つのページが、同時に複数持てる(Issue #492)。
-- ログインしている人のリクエストは、ロールを authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(180);

-- 表と関数の権限(AUTH-039〜AUTH-041、TST-036)。
select ok(
  not has_table_privilege('anon', 'public.producer_page_hide_records', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'public.producer_page_hide_records', 'insert, update, delete'),
  '公開停止の記録の表は、anon からは読み書きできず、authenticated からは書き込めない'
);
select ok(
  bool_and(has_column_privilege('authenticated', 'public.producer_page_hide_records', c, 'select')),
  '公開停止の記録の、理由、日時、解除した記録の列は、authenticated が読める(行は、行ごとの決まりで自分のものに限る)'
)
from unnest(array['id', 'producer_id', 'action', 'reason', 'changed_at', 'hidden_record_id']) c;
select ok(
  bool_and(not has_column_privilege('authenticated', 'public.producer_page_hide_records', c, 'select')),
  '公開停止の記録の、操作した管理者、足りない項目、公開していたか、通知、操作のあとの件数の列は、authenticated から読めない'
)
from unnest(array['changed_by_admin_id', 'missing_fields', 'page_published', 'notification_id', 'open_hides_after']) c;
select ok(
  has_table_privilege('service_role', 'public.producer_page_hide_records', 'select')
  and not has_table_privilege('service_role', 'public.producer_page_hide_records', 'insert, update, delete'),
  '公開停止の記録の表は、service_role が読めるだけで、書き込みは関数で行う'
);
select ok(
  bool_and(
    has_function_privilege('service_role', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
  ),
  '公開停止にする関数と、解除する関数は、service_role だけが呼べる(FR-304)'
)
from unnest(array[
  'public.producer_admin_hide_page(uuid, uuid, uuid, text)',
  'public.producer_admin_unhide_page(uuid, uuid, uuid, uuid, text)'
]::regprocedure[]) f;
select ok(
  bool_and(
    has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '公開停止の記録を読む関数と、今の公開停止を読む関数は、authenticated だけが呼べる'
)
from unnest(array[
  'public.producer_list_page_hide_records(uuid)',
  'public.producer_admin_list_open_page_hides(uuid)'
]::regprocedure[]) f;
select ok(
  bool_and(
    not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  '中で使う関数は、どのロールからも呼べない'
)
from unnest(array[
  'public.producer_lock_signed_in_admin(uuid, uuid)',
  'private.producer_page_hide_reason_is_valid(text)'
]::regprocedure[]) f;

-- 用意: オーナー O(ログインを終えた a1、ログインの途中 a2)、スタッフ S(b1)、外したスタッフ R(c1)、会員 M(d1)、
-- 生産者 P1(11。公開の条件がそろったページと、記事1件)、生産者 P2(21。カバー画像と紹介文がない)、
-- 生産者 P3(31。そろったページ。あとで役割を外す)、生産者 P4(41。役割が外れている。ページの情報は、役割が外れたときに削除される)。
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
set introduction = '紹介です。', offerings = '野菜', cover_photo_path = pg_temp.photo(1, 1),
  profile_photo_path = pg_temp.photo(1, 2), published_at = now()
where producer_id = '30000000-0000-0000-0000-000000000001';
insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body) values
  ('30000000-0000-0000-0000-000000000001', 1, pg_temp.photo(1, 1), '見出し', '本文');
update public.producer_profiles set display_name = '準備中の店' where producer_id = '30000000-0000-0000-0000-000000000002';
update public.producer_pages set offerings = '卵' where producer_id = '30000000-0000-0000-0000-000000000002';
update public.producer_profiles set display_name = 'あとで外れる店'
where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_pages
set introduction = '紹介', offerings = '米', cover_photo_path = pg_temp.photo(3, 1), profile_photo_path = pg_temp.photo(3, 2),
  published_at = now()
where producer_id = '30000000-0000-0000-0000-000000000003';
update public.producer_profiles set display_name = '外れた店' where producer_id = '30000000-0000-0000-0000-000000000004';
update public.producer_pages
set introduction = '紹介', offerings = '茶', cover_photo_path = pg_temp.photo(4, 1), profile_photo_path = pg_temp.photo(4, 2)
where producer_id = '30000000-0000-0000-0000-000000000004';
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000004';

-- 呼び出しを短く書くための関数。a は管理者(o: オーナー、s: スタッフ)、p は生産者の番号。
create function pg_temp.hide(a text, p integer, reason text) returns public.producer_page_hide_result language sql as $$
  select public.producer_admin_hide_page(
    ('10000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    ('00000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    ('30000000-0000-0000-0000-00000000000' || p)::uuid, reason)
$$;
-- 生産者のページの、解除されていない公開停止の記録(「公開停止にした」記録)の id。解除のページが示して、関数に渡す値である。
-- 解除されていない公開停止が1件のときに使う(2件以上のときは、理由で選ぶ pg_temp.hid_of を使う)。
create function pg_temp.hid(p integer) returns uuid language sql stable as $$
  select r.id from public.producer_page_hide_records r
  where r.producer_id = ('30000000-0000-0000-0000-00000000000' || p)::uuid and r.action = 'hidden'
    and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)
$$;
-- 画面が示していた公開停止の記録(p_record)を渡して、解除する。
create function pg_temp.unhide_shown(a text, p integer, p_record uuid, reason text)
returns public.producer_page_hide_result language sql as $$
  select public.producer_admin_unhide_page(
    ('10000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    ('00000000-0000-0000-0000-0000000000' || case a when 'o' then 'a1' else 'b1' end)::uuid,
    ('30000000-0000-0000-0000-00000000000' || p)::uuid, p_record, reason)
$$;
-- 今の公開停止の記録を渡して、解除する(画面を開いてすぐに解除したとき)。
create function pg_temp.unhide(a text, p integer, reason text) returns public.producer_page_hide_result language sql as $$
  select pg_temp.unhide_shown(a, p, pg_temp.hid(p), reason)
$$;

-- 公開停止にできるのと、解除できるのは、ログインを終えた、外されていない管理者だけである(FR-300、FR-304、AUTH-039)。
select is(
  (public.producer_admin_hide_page('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '会員の画面からは、公開停止にできない'
);
select is(
  (public.producer_admin_hide_page('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', 'ログインの途中のオーナーの画面からは、公開停止にできない'
);
select is(
  (public.producer_admin_hide_page('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '外したスタッフは、公開停止にできない'
);
select is(
  (public.producer_admin_hide_page('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '2段階目を終えた生産者は、自分のページも公開停止にできない'
);
select is(
  (public.producer_admin_hide_page('10000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1',
    '30000000-0000-0000-0000-000000000001', '理由')).status,
  'rejected', '記録にないセッションからは、公開停止にできない'
);
select is(
  (select count(*)::integer from public.producer_pages where hidden_at is not null)
    + (select count(*)::integer from public.producer_page_hide_records)
    + (select count(*)::integer from public.sent_notifications),
  0, '断ったときは、状態、記録、通知のどれも書かない'
);

-- 理由(FR-300)。
select is((pg_temp.hide('o', 1, null)).status, 'invalid_reason', '理由がないと、公開停止にできない');
select is((pg_temp.hide('o', 1, '')).status, 'invalid_reason', '理由が空だと、公開停止にできない');
select is((pg_temp.hide('o', 1, '   ')).status, 'invalid_reason', '理由が空白だけだと、公開停止にできない');
select is((pg_temp.hide('o', 1, ' 理由')).status, 'invalid_reason', '前後に空白のある理由は、受け付けない');
select is((pg_temp.hide('o', 1, repeat('あ', 501))).status, 'invalid_reason', '501文字の理由は、受け付けない');
select is((pg_temp.hide('o', 1, E'1行目\r\n2行目')).status, 'invalid_reason', 'CR を含む理由は、受け付けない');
select is(
  (pg_temp.hide('o', 9, '理由')).status, 'not_found', '記録にない生産者のページは、公開停止にできない'
);
select is(
  (pg_temp.hide('o', 4, '理由')).status, 'removed', '役割が外れた生産者のページは、公開停止にしない(開けないため)'
);
select is(
  (select count(*)::integer from public.producer_pages where hidden_at is not null)
    + (select count(*)::integer from public.producer_page_hide_records)
    + (select count(*)::integer from public.sent_notifications),
  0, '理由の形が違うときと、相手が違うときは、何も書かない'
);

-- 公開停止にする前は、公開している。
select ok(private.producer_page_is_public('30000000-0000-0000-0000-000000000001'), '公開停止にする前の P1 のページは、公開している');

-- スタッフが、P1 のページを公開停止にする(FR-300。オーナーとスタッフの両方が使える)。
create temp table hide1 as select * from pg_temp.hide('s', 1, repeat('あ', 500));
grant select on hide1 to anon, authenticated;
select is((select status from hide1), 'hidden', 'スタッフが、500文字の理由で、P1 のページを公開停止にできる');
select is((select cardinality(notification_ids) from hide1), 1, '公開停止にすると、通知の id を1つ返す');
select ok(
  (select hidden_at is not null from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  '公開停止にした日時が入る'
);
select row_eq(
  $$select introduction, offerings, cover_photo_path from public.producer_pages
    where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row('紹介です。'::text, '野菜'::text, pg_temp.photo(1, 1)),
  '公開停止にしても、ページの中身は変えない'
);
select row_eq(
  $$select producer_id, action, reason, changed_by_admin_id, missing_fields, notification_id = (select notification_ids[1] from hide1)
    from public.producer_page_hide_records$$,
  row('30000000-0000-0000-0000-000000000001'::uuid, 'hidden'::text, repeat('あ', 500),
    '00000000-0000-0000-0000-0000000000b2'::uuid, null::text[], true),
  '公開停止にしたことを、操作した管理者、理由とともに記録する(FR-307)'
);
select row_eq(
  $$select kind, recipient_producer_id, id = (select notification_ids[1] from hide1), sent_at from public.sent_notifications$$,
  row('producer_page_hidden'::text, '30000000-0000-0000-0000-000000000001'::uuid, true, null::timestamptz),
  '公開停止にすると、その生産者への通知を1件記録する(FR-302)'
);
select ok(
  not private.producer_page_is_public('30000000-0000-0000-0000-000000000001'),
  '公開停止にしたページは、公開の条件がそろっていても、公開していない(FR-301)'
);
select ok(private.producer_page_is_public('30000000-0000-0000-0000-000000000003'), 'ほかの生産者のページは、公開のままである');

-- 同じ理由で、続けて2回送られたとき(公開停止を追加する場面は、最後の節で確かめる)。
select is(
  (pg_temp.hide('o', 1, repeat('あ', 500))).status, 'duplicate_reason',
  '同じ理由の、解除されていない公開停止があるときは、もう一度は公開停止にしない'
);
select is(
  (select count(*)::integer from public.producer_page_hide_records) + (select count(*)::integer from public.sent_notifications),
  2, '同じ理由で続けて送られたときは、記録も通知も増えない'
);

-- 読める範囲(FR-301、AUTH-039)。
set local role anon;
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  0, 'ログインしていない人は、公開停止のページの情報を読めない'
);
select is(
  (select count(*)::integer from public.producer_page_articles where producer_id = '30000000-0000-0000-0000-000000000001'),
  0, 'ログインしていない人は、公開停止のページの記事を読めない'
);
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000003'),
  1, 'ログインしていない人は、ほかの公開しているページを読める'
);
select throws_ok($$select reason from public.producer_page_hide_records$$, '42501', null, 'ログインしていない人は、公開停止の記録を読めない');
select throws_ok(
  $$select public.producer_admin_unhide_page('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    '30000000-0000-0000-0000-000000000001', pg_temp.hid(1), '理由')$$,
  '42501', null, 'ログインしていない人は、解除する関数を呼べない'
);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  0, '会員は、公開停止のページの情報を読めない'
);
select is((select count(*)::integer from public.producer_page_hide_records), 0, '会員は、公開停止の記録を読めない');
select is(
  (select count(*)::integer from public.producer_list_page_hide_records('30000000-0000-0000-0000-000000000001')),
  0, '会員は、記録を読む関数からも読めない'
);

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  0, 'ほかの生産者は、公開停止のページの情報を読めない'
);
select is((select count(*)::integer from public.producer_page_hide_records), 0, 'ほかの生産者は、P1 の公開停止の記録(理由)を読めない');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  (select hidden_at is not null from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  true, '生産者は、自分のページが公開停止であることを読める'
);
select is(
  (select count(*)::integer from public.producer_page_articles where producer_id = '30000000-0000-0000-0000-000000000001'),
  1, '生産者は、公開停止の間も、自分の記事を読める'
);
select results_eq(
  $$select action, reason from public.producer_page_hide_records$$,
  $$values ('hidden'::text, repeat('あ', 500))$$,
  '生産者は、自分のページの公開停止の理由を読める'
);
select throws_ok(
  $$select changed_by_admin_id from public.producer_page_hide_records$$,
  '42501', null, '生産者は、操作した管理者を読めない'
);
select throws_ok(
  $$update public.producer_pages set hidden_at = null$$, '42501', null, '生産者は、表を書き換えて公開停止を解除することはできない(FR-304)'
);
select throws_ok(
  $$select public.producer_admin_unhide_page('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    '30000000-0000-0000-0000-000000000001', pg_temp.hid(1), '理由')$$,
  '42501', null, '生産者は、解除する関数を呼べない(FR-304)'
);
select is(
  (select count(*)::integer from public.producer_list_page_hide_records('30000000-0000-0000-0000-000000000001')),
  0, '生産者は、管理者向けの記録を読む関数からは読めない'
);
-- 公開停止の間も、生産者は、ページの情報を更新できる(FR-303)。
select is(
  public.producer_save_page_content('見本農園', '野菜と果物', '直した紹介です。', pg_temp.photo(1, 2), pg_temp.photo(1, 1)),
  'saved', '公開停止の間も、ページの情報を保存できる(FR-303)'
);
reset role;
select ok(
  (select hidden_at is not null from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  '生産者が保存しても、公開停止のままである(FR-304)'
);

-- 管理者は、公開停止のページと、記録を読める。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select is(
  (select offerings from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  '野菜と果物', '管理者は、公開停止のページの情報を読める'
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

-- 公開停止を解除する(FR-304〜FR-307)。
select is(
  (public.producer_admin_unhide_page('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
    '30000000-0000-0000-0000-000000000001', pg_temp.hid(1), '理由')).status,
  'rejected', '会員の画面からは、解除できない'
);
select is(
  (public.producer_admin_unhide_page('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1',
    '30000000-0000-0000-0000-000000000001', pg_temp.hid(1), '理由')).status,
  'rejected', 'ログインの途中のオーナーの画面からは、解除できない'
);
select is(
  (public.producer_admin_unhide_page('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1',
    '30000000-0000-0000-0000-000000000001', pg_temp.hid(1), '理由')).status,
  'rejected', '外したスタッフは、解除できない'
);
select is(
  (public.producer_admin_unhide_page('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011',
    '30000000-0000-0000-0000-000000000001', pg_temp.hid(1), '理由')).status,
  'rejected', '2段階目を終えた生産者は、管理用の鍵で呼ばれても、自分のページの公開停止を解除できない(FR-304)'
);
select is((pg_temp.unhide('o', 1, null)).status, 'invalid_reason', '理由がないと、解除できない(FR-304)');
select is((pg_temp.unhide('o', 1, '')).status, 'invalid_reason', '理由が空だと、解除できない');
select is((pg_temp.unhide('o', 1, repeat('あ', 501))).status, 'invalid_reason', '501文字の理由では、解除できない');
select is((pg_temp.unhide('o', 9, '理由')).status, 'not_found', '記録にない生産者のページは、解除できない');
select is((pg_temp.unhide('o', 3, '理由')).status, 'not_hidden', '公開停止でないページは、解除しない');
select is(
  (select count(*)::integer from public.producer_page_hide_records) + (select count(*)::integer from public.sent_notifications),
  2, '解除できなかったときは、記録も通知も増えない'
);
select ok(
  (select hidden_at is not null from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'),
  '解除できなかったときは、公開停止のままである'
);

create temp table unhide1 as select * from pg_temp.unhide('o', 1, E'直したことを確認しました。\n2行目');
select is((select status from unhide1), 'unhidden', 'オーナーが、理由を入れて、公開停止を解除できる');
select is((select cardinality(notification_ids) from unhide1), 1, '解除すると、通知の id を1つ返す');
select row_eq(
  $$select hidden_at, introduction, offerings, cover_photo_path from public.producer_pages
    where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row(null::timestamptz, '直した紹介です。'::text, '野菜と果物'::text, pg_temp.photo(1, 2)),
  '解除すると、公開停止の日時が消え、公開停止の間に生産者が変えた内容は、変えたあとのままである(FR-305)'
);
select ok(
  private.producer_page_is_public('30000000-0000-0000-0000-000000000001'),
  '公開していたページは、解除すると公開に戻る(FR-305)'
);
select row_eq(
  $$select action, reason, changed_by_admin_id, missing_fields, notification_id = (select notification_ids[1] from unhide1)
    from public.producer_page_hide_records where action = 'unhidden'$$,
  row('unhidden'::text, E'直したことを確認しました。\n2行目'::text, '00000000-0000-0000-0000-0000000000a2'::uuid,
    '{}'::text[], true),
  '解除したことを、操作した管理者、理由、足りない項目(なし)とともに記録する(FR-307)'
);
select row_eq(
  $$select kind, recipient_producer_id from public.sent_notifications where id = (select notification_ids[1] from unhide1)$$,
  row('producer_page_unhidden'::text, '30000000-0000-0000-0000-000000000001'::uuid),
  '解除すると、その生産者への通知を1件記録する(FR-306)'
);
select is((pg_temp.unhide('o', 1, '理由')).status, 'not_hidden', '続けて解除しても、2回目は何もしない');
select is(
  (select count(*)::integer from public.producer_page_hide_records) + (select count(*)::integer from public.sent_notifications),
  4, '続けて解除しても、記録と通知は増えない'
);
set local role anon;
select is(
  (select count(*)::integer from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001')
    + (select count(*)::integer from public.producer_page_articles where producer_id = '30000000-0000-0000-0000-000000000001'),
  2, '解除したあとは、ログインしていない人が、ページの情報と記事を読める'
);
reset role;

-- 公開の条件がそろっていないページ(P2。カバー画像、プロフィール画像、紹介文がない)。
select is((pg_temp.hide('o', 2, '理由')).status, 'hidden', '準備中のページも、公開停止にできる');
create temp table unhide2 as select * from pg_temp.unhide('s', 2, '理由');
select is((select status from unhide2), 'unhidden', 'スタッフが、公開停止を解除できる');
select is(
  (select missing_fields from public.producer_page_hide_records
   where producer_id = '30000000-0000-0000-0000-000000000002' and action = 'unhidden'),
  array['cover_photo', 'profile_photo', 'introduction'],
  '解除したときに足りない公開の項目を、画面の欄の順に記録する(FR-306)'
);
select ok(
  not private.producer_page_is_public('30000000-0000-0000-0000-000000000002'),
  '準備中のページは、解除しても準備中のままである(FR-305)'
);
select is((select cardinality(notification_ids) from unhide2), 1, '準備中のままでも、解除した通知は記録する(FR-306)');
update public.producer_profiles set display_name = null where producer_id = '30000000-0000-0000-0000-000000000002';
update public.producer_pages set offerings = null where producer_id = '30000000-0000-0000-0000-000000000002';
select is((pg_temp.hide('o', 2, '理由')).status, 'hidden', '解除したページを、もう一度公開停止にできる');
select is((pg_temp.unhide('o', 2, '理由')).status, 'unhidden', 'もう一度解除できる');
select is(
  (select missing_fields from public.producer_page_hide_records
   where producer_id = '30000000-0000-0000-0000-000000000002' and action = 'unhidden'
   order by changed_at desc, (missing_fields @> array['display_name']) desc limit 1),
  array['display_name', 'offerings', 'cover_photo', 'profile_photo', 'introduction'],
  '5つとも足りないときは、5つを記録する'
);

-- 公開停止にしたあとで、役割が外れた生産者(P3)。
select is((pg_temp.hide('o', 3, '理由')).status, 'hidden', 'P3 のページを公開停止にできる');
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000003';
create temp table unhide3 as select * from pg_temp.unhide('o', 3, '退会のため');
select is((select status from unhide3), 'unhidden', '役割が外れた生産者のページの公開停止も、解除できる');
select is((select notification_ids from unhide3), '{}'::uuid[], '役割が外れた生産者には、通知しない(FR-306)');
select row_eq(
  $$select reason, notification_id, missing_fields from public.producer_page_hide_records
    where producer_id = '30000000-0000-0000-0000-000000000003' and action = 'unhidden'$$,
  row('退会のため'::text, null::uuid, array['display_name', 'offerings', 'cover_photo', 'profile_photo', 'introduction']),
  '役割が外れた生産者でも、解除したことは記録する(FR-307)。ページの情報は、役割が外れたときに削除されている(NFR-024)'
);
select is(
  (select count(*)::integer from public.sent_notifications where recipient_producer_id = '30000000-0000-0000-0000-000000000003'),
  1, '役割が外れた生産者への通知は、公開停止にしたときの1件だけである'
);
select ok(
  not private.producer_page_is_public('30000000-0000-0000-0000-000000000003'),
  '役割が外れた生産者のページは、解除しても公開に戻らない(FR-305)'
);

-- 表の決まり。
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, open_hides_after)
    values ('30000000-0000-0000-0000-000000000001', 'hidden', '理由', '00000000-0000-0000-0000-0000000000a2', 1)$$,
  '23514', null, '公開停止にした記録は、通知がないと作れない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, hidden_record_id, open_hides_after)
    select '30000000-0000-0000-0000-000000000001', 'unhidden', '理由', '00000000-0000-0000-0000-0000000000a2',
      (select id from public.producer_page_hide_records where action = 'hidden' limit 1), 0$$,
  '23514', null, '解除した記録は、足りない項目(空の並びを含む)がないと作れない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, missing_fields, page_published,
      hidden_record_id, open_hides_after)
    select '30000000-0000-0000-0000-000000000001', 'unhidden', '理由', '00000000-0000-0000-0000-0000000000a2', array['shop_address'], false,
      (select id from public.producer_page_hide_records where action = 'hidden' limit 1), 0$$,
  '23514', null, '足りない項目に、公開の条件でない項目は入れられない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, open_hides_after)
    values ('30000000-0000-0000-0000-000000000001', 'removed', '理由', '00000000-0000-0000-0000-0000000000a2', 1)$$,
  '23514', null, '決めた2つのほかの操作は、記録できない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, missing_fields, page_published,
      hidden_record_id, open_hides_after)
    select '30000000-0000-0000-0000-000000000001', 'unhidden', '', '00000000-0000-0000-0000-0000000000a2', '{}'::text[], true,
      (select id from public.producer_page_hide_records where action = 'hidden' limit 1), 0$$,
  '23514', null, '理由が空の記録は、作れない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, notification_id, open_hides_after)
    values ('30000000-0000-0000-0000-000000000001', 'hidden', '理由', '00000000-0000-0000-0000-0000000000a2',
      (select notification_ids[1] from hide1), 1)$$,
  '23505', null, '1つの通知を、2つの記録から指せない'
);
select throws_ok(
  $$insert into public.sent_notifications (id, kind, recipient_member_id)
    values (gen_random_uuid(), 'producer_page_hidden', '00000000-0000-0000-0000-000000000012')$$,
  '23514', null, '公開停止の通知の宛先は、生産者だけである'
);
select throws_ok(
  $$insert into public.sent_notifications (id, kind, recipient_member_id)
    values (gen_random_uuid(), 'producer_page_unhidden', '00000000-0000-0000-0000-000000000012')$$,
  '23514', null, '解除した通知の宛先は、生産者だけである'
);

-- 公開停止にしたページの画像の置き換え(FR-301、TRN-065)。
select ok(
  bool_and(
    has_function_privilege('service_role', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
  ),
  '置き換える画像を返す関数と、場所を書き換える関数は、service_role だけが呼べる'
)
from unnest(array[
  'public.producer_list_hidden_page_photos(integer, uuid)',
  'public.producer_replace_hidden_page_photo(uuid, text, text)'
]::regprocedure[]) f;

-- 用意: P1 のページを、カバー画像 1、プロフィール画像 2、記事の画像 1(カバー画像と同じファイル)と 3 にし、公開停止にする。
-- 画像 1〜3 は、公開停止にする前に置いたもの。画像 4 は、公開停止にしたあとに置いたもの(生産者が公開停止の間に送った画像)。
-- 画像 5 は、ファイルがない場所。P2 は、公開停止でないページ(カバー画像 1)。
delete from public.producer_page_hide_records;
delete from public.sent_notifications;
update public.producer_pages set hidden_at = null where true;
update public.producers set removed_at = null where id = '30000000-0000-0000-0000-000000000003';
-- P3 のページの情報は、役割が外れたときに削除されている(NFR-024)。カバー画像を入れ直す。
update public.producer_pages set cover_photo_path = pg_temp.photo(3, 1)
where producer_id = '30000000-0000-0000-0000-000000000003';
-- 画像 1 と 2 は、上で置いてある。Supabase は、ファイルの保存の表の行を SQL で消させないため、置いた日時だけを書き換える。
update storage.objects set created_at = now() - interval '2 days'
where bucket_id = 'producer-photos' and name = pg_temp.photo(1, 1);
update storage.objects set created_at = now() - interval '1 hour'
where bucket_id = 'producer-photos' and name = pg_temp.photo(1, 2);
insert into storage.objects (bucket_id, name, created_at) values
  ('producer-photos', pg_temp.photo(1, 3), now() - interval '1 minute'),
  ('producer-photos', pg_temp.photo(2, 1), now() - interval '1 hour'),
  ('producer-photos', pg_temp.photo(3, 1), now() - interval '1 hour');
update public.producer_profiles set display_name = '準備中の店' where producer_id = '30000000-0000-0000-0000-000000000002';
update public.producer_pages set offerings = '卵', cover_photo_path = pg_temp.photo(2, 1)
where producer_id = '30000000-0000-0000-0000-000000000002';
update public.producer_pages
set cover_photo_path = pg_temp.photo(1, 1), profile_photo_path = pg_temp.photo(1, 2), updated_at = '2026-01-01T00:00:00Z'
where producer_id = '30000000-0000-0000-0000-000000000001';
delete from public.producer_page_articles;
insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body, updated_at) values
  ('30000000-0000-0000-0000-000000000001', 1, pg_temp.photo(1, 1), '記事1', '本文', '2026-01-01T00:00:00Z'),
  ('30000000-0000-0000-0000-000000000001', 2, pg_temp.photo(1, 3), '記事2', '本文', '2026-01-01T00:00:00Z');

select is(
  (select count(*)::integer from public.producer_list_hidden_page_photos(100)),
  0, '公開停止のページがないときは、置き換える画像はない'
);
select is((pg_temp.hide('o', 1, '理由')).status, 'hidden', 'P1 のページを公開停止にする');
select is((pg_temp.hide('o', 3, '理由')).status, 'hidden', 'P3 のページを公開停止にする');
-- 同じ書き込みの中では now() が進まないため、公開停止にした日時を、少しあとの決まった時刻にする。
update public.producer_pages set hidden_at = now() + interval '1 second' where hidden_at is not null;
insert into storage.objects (bucket_id, name, created_at) values
  ('producer-photos', pg_temp.photo(1, 4), now() + interval '2 seconds'),
  ('producer-photos', pg_temp.photo(1, 6), now() + interval '2 seconds'),
  ('producer-photos', pg_temp.photo(2, 4), now() + interval '2 seconds'),
  ('producer-photos', pg_temp.photo(1, 7), now() - interval '25 hours'),
  -- 商品の写真の置き場所にある、同じ名前の古いファイル。置き換える画像を調べるときに、数えない。
  ('product-photos', pg_temp.photo(1, 4), now() - interval '1 hour');

select results_eq(
  $$select producer_id, path from public.producer_list_hidden_page_photos(100)$$,
  $$values ('30000000-0000-0000-0000-000000000001'::uuid, pg_temp.photo(1, 1)),
           ('30000000-0000-0000-0000-000000000001'::uuid, pg_temp.photo(1, 2)),
           ('30000000-0000-0000-0000-000000000001'::uuid, pg_temp.photo(1, 3)),
           ('30000000-0000-0000-0000-000000000003'::uuid, pg_temp.photo(3, 1))$$,
  '公開停止のページの、カバー画像、プロフィール画像、記事の画像を、同じファイルは1回だけ返す。公開停止でないページの画像は返さない'
);
select results_eq(
  $$select path from public.producer_list_hidden_page_photos(100, '30000000-0000-0000-0000-000000000003')$$,
  $$values (pg_temp.photo(3, 1))$$,
  '生産者を渡すと、その生産者の画像だけを返す'
);
select is(
  (select count(*)::integer from public.producer_list_hidden_page_photos(2)), 2, '上限の数までを返す'
);
select is(
  (select count(*)::integer from public.producer_list_hidden_page_photos(-1)), 0, '上限が負の数でも、誤りにしない'
);

-- 場所を書き換える。
select is(
  public.producer_replace_hidden_page_photo('30000000-0000-0000-0000-000000000009', pg_temp.photo(1, 1), pg_temp.photo(1, 4)),
  'not_found', '記録にない生産者の画像は、書き換えない'
);
select is(
  public.producer_replace_hidden_page_photo('30000000-0000-0000-0000-000000000002', pg_temp.photo(2, 1), pg_temp.photo(2, 4)),
  'not_hidden', '公開停止でないページの画像は、書き換えない'
);
select is(
  public.producer_replace_hidden_page_photo('30000000-0000-0000-0000-000000000001', pg_temp.photo(1, 1), pg_temp.photo(1, 5)),
  'new_photo_missing', '新しい場所にファイルがないときは、書き換えない'
);
select is(
  public.producer_replace_hidden_page_photo('30000000-0000-0000-0000-000000000001', pg_temp.photo(1, 1), pg_temp.photo(1, 7)),
  'new_photo_missing', '新しい場所のファイルが、置いてから23時間を過ぎているときは、書き換えない(消される直前のファイルを指させない)'
);
select is(
  public.producer_replace_hidden_page_photo('30000000-0000-0000-0000-000000000001', pg_temp.photo(1, 1), null),
  'new_photo_missing', '新しい場所がないときは、書き換えない'
);
select is(
  public.producer_replace_hidden_page_photo('30000000-0000-0000-0000-000000000001', pg_temp.photo(1, 3), pg_temp.photo(1, 3)),
  'new_photo_missing', '前の場所と同じ場所には、書き換えない(置いたばかりのファイルでも)'
);
select is(
  public.producer_replace_hidden_page_photo('30000000-0000-0000-0000-000000000001', pg_temp.photo(1, 1), pg_temp.photo(2, 4)),
  'invalid', 'ほかの生産者の id の下の場所には、書き換えない'
);
select is(
  public.producer_replace_hidden_page_photo('30000000-0000-0000-0000-000000000001', pg_temp.photo(1, 5), pg_temp.photo(1, 4)),
  'not_used', '前の場所を指す画像がないときは、何も書き換えない'
);
select row_eq(
  $$select cover_photo_path, profile_photo_path,
      (select array_agg(photo_path order by sort_order) from public.producer_page_articles
       where producer_id = '30000000-0000-0000-0000-000000000001')
    from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row(pg_temp.photo(1, 1), pg_temp.photo(1, 2), array[pg_temp.photo(1, 1), pg_temp.photo(1, 3)]),
  '書き換えなかったときは、画像の場所は変わらない'
);

select is(
  public.producer_replace_hidden_page_photo('30000000-0000-0000-0000-000000000001', pg_temp.photo(1, 1), pg_temp.photo(1, 4)),
  'replaced', 'カバー画像と、同じファイルを指す記事の画像を、新しい場所に書き換える'
);
select row_eq(
  $$select cover_photo_path, profile_photo_path, hidden_at is not null, updated_at,
      (select array_agg(photo_path order by sort_order) from public.producer_page_articles
       where producer_id = '30000000-0000-0000-0000-000000000001'),
      (select array_agg(updated_at order by sort_order) from public.producer_page_articles
       where producer_id = '30000000-0000-0000-0000-000000000001')
    from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row(pg_temp.photo(1, 4), pg_temp.photo(1, 2), true, '2026-01-01T00:00:00Z'::timestamptz,
    array[pg_temp.photo(1, 4), pg_temp.photo(1, 3)],
    array['2026-01-01T00:00:00Z'::timestamptz, '2026-01-01T00:00:00Z'::timestamptz]),
  '前の場所を指す画像だけを書き換え、ほかの画像、公開停止の状態、更新した日時は変えない(FR-305)'
);
select is(
  public.producer_replace_hidden_page_photo('30000000-0000-0000-0000-000000000001', pg_temp.photo(1, 2), pg_temp.photo(1, 6)),
  'replaced', 'プロフィール画像を、新しい場所に書き換える'
);
select row_eq(
  $$select cover_photo_path, profile_photo_path from public.producer_pages
    where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  row(pg_temp.photo(1, 4), pg_temp.photo(1, 6)),
  'プロフィール画像だけが書き換わる'
);
select is(
  (select cover_photo_path from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000002'),
  pg_temp.photo(2, 1), 'ほかの生産者の画像は、書き換えない'
);
select results_eq(
  $$select path from public.producer_list_hidden_page_photos(100, '30000000-0000-0000-0000-000000000001')$$,
  $$values (pg_temp.photo(1, 3))$$,
  '書き換えたあとの画像(公開停止にしたあとに置いたファイル)は、置き換える画像に入らない'
);
select is(
  (select count(*)::integer from public.producer_list_unused_photos(100) where producer_list_unused_photos = pg_temp.photo(1, 1)),
  1, '指されなくなった前のファイルは、使われていない画像として、1日1回の処理が消す(OPS-043)'
);

-- 解除するのは、解除のページが示していた公開停止の1件だけである(Issue #490、Issue #492。FR-304)。P1 のページを、解除して、もう一度公開停止にしてから確かめる。
select is((pg_temp.unhide('o', 1, '理由')).status, 'unhidden', 'P1 のページの公開停止を解除する');
select is((pg_temp.hide('o', 1, '今の理由')).status, 'hidden', 'P1 のページを、もう一度公開停止にする');
select is((pg_temp.hide('o', 2, 'ほかのページの理由')).status, 'hidden', 'ほかの生産者(P2)のページを公開停止にする');
create temp table shown as
select
  pg_temp.hid(1) as now_id,
  (select hidden_record_id from public.producer_page_hide_records
   where producer_id = '30000000-0000-0000-0000-000000000001' and action = 'unhidden' limit 1) as lifted_id,
  (select id from public.producer_page_hide_records
   where producer_id = '30000000-0000-0000-0000-000000000001' and action = 'unhidden' limit 1) as unhidden_id;
create temp table counts_before as
select (select count(*) from public.producer_page_hide_records) as records, (select count(*) from public.sent_notifications) as notifications;
select is(
  (pg_temp.unhide_shown('o', 1, (select lifted_id from shown), '理由')).status, 'already_unhidden',
  'すでに解除された、前の公開停止の記録では、解除できない(1つの公開停止を、2回は解除しない)'
);
select is(
  (pg_temp.unhide_shown('o', 1, (select unhidden_id from shown), '理由')).status, 'already_unhidden',
  '解除の記録の id では、解除できない'
);
select is(
  (pg_temp.unhide_shown('o', 1, pg_temp.hid(2), '理由')).status, 'already_unhidden',
  'ほかの生産者のページの公開停止の記録では、解除できない'
);
select is(
  (pg_temp.unhide_shown('o', 2, (select now_id from shown), '理由')).status, 'already_unhidden',
  'ほかの生産者(P2)のページも、P1 の公開停止の記録では、解除できない'
);
select is((pg_temp.unhide_shown('o', 1, null, '理由')).status, 'already_unhidden', '記録の id がないと、解除できない');
select is(
  (pg_temp.unhide_shown('o', 1, '99999999-0000-0000-0000-000000000000', '理由')).status, 'already_unhidden',
  'ない記録の id では、解除できない'
);
select ok(
  (select count(*) from public.producer_page_hide_records) = (select records from counts_before)
  and (select count(*) from public.sent_notifications) = (select notifications from counts_before),
  '解除されていない公開停止の記録でないときは、記録も通知も作らない'
);
select is(
  (select count(*)::integer from public.producer_pages
   where producer_id in ('30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002')
     and hidden_at is not null),
  2, '解除されていない公開停止の記録でないときは、公開停止のままである'
);

-- 解除されていない公開停止を読む関数(生産者の詳細と、解除のページが示す)。比べる値は、ロールを変える前に読んでおく。
select set_config('test.p1_hide', (select now_id::text from shown), true), set_config('test.p2_hide', pg_temp.hid(2)::text, true);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select id, reason from public.producer_admin_list_open_page_hides('30000000-0000-0000-0000-000000000002')$$,
  $$select current_setting('test.p2_hide')::uuid, 'ほかのページの理由'::text$$,
  '管理者は、生産者のページの、解除されていない公開停止の記録の id と理由を読める'
);
select results_eq(
  $$select id, reason from public.producer_admin_list_open_page_hides('30000000-0000-0000-0000-000000000001')$$,
  $$select current_setting('test.p1_hide')::uuid, '今の理由'::text$$,
  '公開停止と解除を繰り返したページでは、まだ解除されていない記録だけを返す'
);
select is(
  (select count(*)::integer from public.producer_admin_list_open_page_hides('30000000-0000-0000-0000-000000000004')), 0,
  '公開停止でないページでは、行を返さない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal1"}';
select is(
  (select count(*)::integer from public.producer_admin_list_open_page_hides('30000000-0000-0000-0000-000000000001')), 0,
  'ログインの途中のオーナーは、解除されていない公開停止を読めない'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(
  (select count(*)::integer from public.producer_admin_list_open_page_hides('30000000-0000-0000-0000-000000000001')), 0,
  '生産者は、解除されていない公開停止を読む関数から、何も読めない'
);
reset role;

-- 解除されていない公開停止の記録を渡すと、解除でき、解除の記録に、解除した公開停止の記録が残る。
select is(
  (pg_temp.unhide_shown('s', 1, (select now_id from shown), '確認しました')).status, 'unhidden',
  '解除のページが示していた公開停止が、解除されていないときは、解除できる'
);
select is(
  (select hidden_record_id from public.producer_page_hide_records
   where producer_id = '30000000-0000-0000-0000-000000000001' and reason = '確認しました'),
  (select now_id from shown), '解除の記録に、解除した「公開停止にした」記録を残す'
);
select is(
  (pg_temp.unhide_shown('o', 1, (select now_id from shown), '理由')).status, 'not_hidden',
  '同じ記録で続けて解除しても、2回目は何もしない'
);
-- 管理者 A が解除のページを開いている間に、管理者 B が解除して、別の理由でもう一度公開停止にしたとき。
select is((pg_temp.hide('s', 1, '別の理由')).status, 'hidden', 'ほかの管理者が、別の理由で、もう一度公開停止にする');
select is(
  (pg_temp.unhide_shown('o', 1, (select now_id from shown), '理由')).status, 'already_unhidden',
  '管理者が見ていた公開停止が解除され、別の理由でもう一度公開停止になったときは、見ていない公開停止を解除しない'
);
select is(
  (select reason from public.producer_page_hide_records where id = pg_temp.hid(1)), '別の理由',
  '解除されていない公開停止の記録は、もう一度公開停止にした記録である'
);
select is((pg_temp.unhide('o', 1, '理由')).status, 'unhidden', '解除されていない公開停止の記録を渡すと、解除できる');
select is(
  (select count(*)::integer from public.producer_page_hide_records h
   where h.action = 'hidden'
     and (select count(*) from public.producer_page_hide_records u where u.hidden_record_id = h.id) > 1),
  0, '1つの「公開停止にした」記録を、2回は解除していない'
);

-- 表の決まり(解除した記録)。
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, missing_fields, page_published, open_hides_after)
    values ('30000000-0000-0000-0000-000000000001', 'unhidden', '理由', '00000000-0000-0000-0000-0000000000a2', '{}', true, 0)$$,
  '23514', null, '解除の記録は、解除した「公開停止にした」記録を持たなければならない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, notification_id, hidden_record_id, open_hides_after)
    select '30000000-0000-0000-0000-000000000002', 'hidden', '理由', '00000000-0000-0000-0000-0000000000a2', null, pg_temp.hid(2), 1$$,
  '23514', null, '「公開停止にした」記録は、解除した記録を持てない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, missing_fields, page_published,
      hidden_record_id, open_hides_after)
    select '30000000-0000-0000-0000-000000000001', 'unhidden', '理由', '00000000-0000-0000-0000-0000000000a2', '{}'::text[], true,
      (select now_id from shown), 0$$,
  '23505', null, '1つの「公開停止にした」記録を指す解除の記録は、1件だけである'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, missing_fields, page_published,
      hidden_record_id, open_hides_after)
    values ('30000000-0000-0000-0000-000000000001', 'unhidden', '理由', '00000000-0000-0000-0000-0000000000a2', '{}', true,
      '99999999-0000-0000-0000-000000000000', 0)$$,
  '23503', null, '解除の記録は、ない記録を指せない'
);

-- 公開停止を、同時に複数持つ(Issue #492)。ここでは、P2 のページは、理由「ほかのページの理由」の公開停止を1件持ち、P1 のページは公開停止でない。
-- 理由で、解除されていない公開停止の記録の id を選ぶ道具。
create function pg_temp.hid_of(p integer, p_reason text) returns uuid language sql stable as $$
  select r.id from public.producer_page_hide_records r
  where r.producer_id = ('30000000-0000-0000-0000-00000000000' || p)::uuid and r.action = 'hidden' and r.reason = p_reason
    and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)
$$;
-- 同じ書き込みの中では now() が進まないため、最初の公開停止の日時を、前にずらしておく(追加で、日時が変わらないことを確かめるため)。
update public.producer_pages set hidden_at = now() - interval '1 hour' where producer_id = '30000000-0000-0000-0000-000000000002';
create temp table p2_before as
select hidden_at, (select count(*) from public.producer_page_hide_records) as records,
  (select count(*) from public.sent_notifications) as notifications
from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000002';
create temp table added_hide as select * from pg_temp.hide('s', 2, '2件目の理由');
select is((select status from added_hide), 'hide_added', '公開停止のページに、別の理由の公開停止を追加できる(FR-300)');
select is((select cardinality(notification_ids) from added_hide), 1, '公開停止を追加すると、通知の id を1つ返す');
select ok(
  (select g.hidden_at = b.hidden_at from public.producer_pages g, p2_before b
   where g.producer_id = '30000000-0000-0000-0000-000000000002'),
  '公開停止を追加しても、公開停止にした日時(最初の公開停止の日時)は変えない'
);
select row_eq(
  $$select action, changed_by_admin_id, open_hides_after, notification_id = (select notification_ids[1] from added_hide)
    from public.producer_page_hide_records
    where producer_id = '30000000-0000-0000-0000-000000000002' and reason = '2件目の理由'$$,
  row('hidden'::text, '00000000-0000-0000-0000-0000000000b2'::uuid, 2, true),
  '追加した公開停止を、操作した管理者と、追加したあとの、解除されていない公開停止の件数(2)とともに記録する'
);
select is(
  (select kind from public.sent_notifications where id = (select notification_ids[1] from added_hide)), 'producer_page_hidden',
  '公開停止を追加すると、その生産者への通知を記録する(FR-302)'
);
select is(
  (select open_hides_after from public.producer_page_hide_records
   where producer_id = '30000000-0000-0000-0000-000000000002' and reason = 'ほかのページの理由'), 1,
  '最初の公開停止の記録の、操作のあとの件数は、1である'
);
select is((pg_temp.hide('o', 2, '2件目の理由')).status, 'duplicate_reason', '追加した公開停止と同じ理由では、もう一度は追加しない');
select is((pg_temp.hide('o', 2, 'ほかのページの理由')).status, 'duplicate_reason', '最初の公開停止と同じ理由でも、追加しない');
select ok(
  (select count(*) from public.producer_page_hide_records) = (select records + 1 from p2_before)
  and (select count(*) from public.sent_notifications) = (select notifications + 1 from p2_before),
  '同じ理由で断ったときは、記録も通知も増えない(増えたのは、追加した1件だけである)'
);
-- 同じ書き込みの中では now() が進まないため、追加した記録の日時を、少しあとにする。
update public.producer_page_hide_records set changed_at = now() + interval '2 seconds'
where producer_id = '30000000-0000-0000-0000-000000000002' and reason = '2件目の理由';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select reason from public.producer_admin_list_open_page_hides('30000000-0000-0000-0000-000000000002')$$,
  $$values ('ほかのページの理由'::text), ('2件目の理由'::text)$$,
  '管理者は、解除されていない公開停止を、すべて、公開停止にした順に読める'
);
-- 生産者は、自分の記録から、解除されていない公開停止の理由を、すべて読める(FR-302)。
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000021", "session_id": "10000000-0000-0000-0000-000000000021", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select r.reason from public.producer_page_hide_records r
    where r.action = 'hidden'
      and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)
    order by r.changed_at$$,
  $$values ('ほかのページの理由'::text), ('2件目の理由'::text)$$,
  '生産者は、自分のページの、解除されていない公開停止の理由を、すべて読める'
);
select throws_ok(
  $$select open_hides_after from public.producer_page_hide_records$$, '42501', null,
  '生産者は、操作のあとの件数の列を読めない'
);
reset role;

-- 1件ずつ解除する。ほかの公開停止が残っている間は、公開に戻らない(FR-305)。
select set_config('test.p2_first', pg_temp.hid_of(2, 'ほかのページの理由')::text, true),
  set_config('test.p2_second', pg_temp.hid_of(2, '2件目の理由')::text, true);
create temp table first_unhide as
select * from pg_temp.unhide_shown('o', 2, current_setting('test.p2_first')::uuid, '1件目を確認しました');
select is(
  (select status from first_unhide), 'unhidden_one',
  '公開停止を2件持つページの1件を解除すると、ほかの公開停止が残っていることを返す'
);
select is((select cardinality(notification_ids) from first_unhide), 1, '1件を解除すると、通知の id を1つ返す(FR-306)');
select ok(
  (select g.hidden_at = b.hidden_at from public.producer_pages g, p2_before b
   where g.producer_id = '30000000-0000-0000-0000-000000000002'),
  '1件を解除しても、ほかの公開停止が残っている間は、公開停止にした日時を消さない'
);
select ok(
  not private.producer_page_is_public('30000000-0000-0000-0000-000000000002'),
  '1件を解除しても、ほかの公開停止が残っているページは、公開に戻らない(FR-301)'
);
select row_eq(
  $$select hidden_record_id = current_setting('test.p2_first')::uuid, open_hides_after, missing_fields is not null,
      page_published is not null, notification_id = (select notification_ids[1] from first_unhide)
    from public.producer_page_hide_records
    where producer_id = '30000000-0000-0000-0000-000000000002' and reason = '1件目を確認しました'$$,
  row(true, 1, true, true, true),
  '解除の記録に、解除した公開停止の記録と、解除したあとに残っている件数(1)を残す'
);
select is(
  (pg_temp.unhide_shown('s', 2, current_setting('test.p2_first')::uuid, '理由')).status, 'already_unhidden',
  '解除した公開停止は、ほかの公開停止が残っていても、もう一度は解除しない'
);
select is(
  (select count(*)::integer from public.producer_page_hide_records
   where hidden_record_id = current_setting('test.p2_first')::uuid), 1,
  '同じ1件を続けて解除しても、解除の記録は1件だけである'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select results_eq(
  $$select id, reason from public.producer_admin_list_open_page_hides('30000000-0000-0000-0000-000000000002')$$,
  $$select current_setting('test.p2_second')::uuid, '2件目の理由'::text$$,
  '1件を解除したあとは、残っている公開停止だけを返す'
);
select results_eq(
  $$select action, hidden_record_id = current_setting('test.p2_first')::uuid
    from public.producer_list_page_hide_records('30000000-0000-0000-0000-000000000002')
    where reason = '1件目を確認しました'$$,
  $$values ('unhidden'::text, true)$$,
  '管理者が読む記録は、解除の記録が指す公開停止の記録を返す(画面で、公開停止ごとにまとめるため)'
);
select is(
  (select id from public.producer_list_page_hide_records('30000000-0000-0000-0000-000000000002')
   where reason = '2件目の理由'),
  current_setting('test.p2_second')::uuid, '管理者が読む記録は、記録の id を返す'
);
reset role;
-- 解除した公開停止と同じ理由は、解除されていない公開停止にないため、追加できる。
select is((pg_temp.hide('o', 2, 'ほかのページの理由')).status, 'hide_added', '解除した公開停止と同じ理由の公開停止は、追加できる');
select is(
  (pg_temp.unhide_shown('o', 2, pg_temp.hid_of(2, 'ほかのページの理由'), '理由')).status, 'unhidden_one',
  '追加した公開停止も、1件だけを解除できる'
);
-- 最後の1件を解除すると、公開停止にする前の状態に戻る。
create temp table last_unhide as
select * from pg_temp.unhide_shown('s', 2, current_setting('test.p2_second')::uuid, '2件目を確認しました');
select is((select status from last_unhide), 'unhidden', '最後の1件を解除すると、解除されていない公開停止がなくなったことを返す');
select row_eq(
  $$select g.hidden_at, r.open_hides_after
    from public.producer_pages g
    join public.producer_page_hide_records r on r.producer_id = g.producer_id and r.reason = '2件目を確認しました'
    where g.producer_id = '30000000-0000-0000-0000-000000000002'$$,
  row(null::timestamptz, 0),
  '最後の1件を解除すると、公開停止にした日時を消し、解除の記録に、残っている件数(0)を残す'
);
select is(
  (pg_temp.unhide_shown('o', 2, current_setting('test.p2_second')::uuid, '理由')).status, 'not_hidden',
  '解除されていない公開停止がなくなったページは、もう一度は解除しない'
);
select is(
  (select count(*)::integer
   from public.producer_pages g
   where (g.hidden_at is not null) <> exists (
     select 1 from public.producer_page_hide_records r
     where r.producer_id = g.producer_id and r.action = 'hidden'
       and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)
   )),
  0, 'どのページでも、公開停止にした日時があることと、解除されていない公開停止があることは、同じである'
);

-- 操作のあとの件数の、表の決まり。
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, notification_id,
      open_hides_after)
    select '30000000-0000-0000-0000-000000000002', 'hidden', '理由', '00000000-0000-0000-0000-0000000000a2',
      (select notification_ids[1] from added_hide), 0$$,
  '23514', null, '「公開停止にした」記録の、操作のあとの件数は、1以上でなければならない'
);
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, missing_fields,
      page_published, hidden_record_id, open_hides_after)
    select '30000000-0000-0000-0000-000000000002', 'unhidden', '理由', '00000000-0000-0000-0000-0000000000a2', '{}'::text[], true,
      current_setting('test.p2_second')::uuid, -1$$,
  '23514', null, '解除の記録の、操作のあとの件数は、0以上でなければならない'
);
insert into public.sent_notifications (id, kind, recipient_producer_id)
values ('6f000000-0000-0000-0000-000000000001', 'producer_page_hidden', '30000000-0000-0000-0000-000000000002');
select throws_ok(
  $$insert into public.producer_page_hide_records (producer_id, action, reason, changed_by_admin_id, notification_id)
    values ('30000000-0000-0000-0000-000000000002', 'hidden', '理由', '00000000-0000-0000-0000-0000000000a2',
      '6f000000-0000-0000-0000-000000000001')$$,
  '23502', null, '操作のあとの件数は、空にできない'
);

select * from finish();
rollback;
