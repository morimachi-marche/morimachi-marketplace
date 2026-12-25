-- トップページのカルーセル(Issue #448)を確かめる。
-- 表と関数の権限、管理者だけが書けて読めること(AUTH-039)、画像の置き場所に置けるのが管理者だけであること、
-- 見出し、一言、移る先の形、8枚の上限、画像がファイルの保存にあることの確かめ、並べ替え、
-- だれでも呼べる読み取りが、管理者が決めた順に返すこと、使われていないファイルの読み取り、表の決まりを確かめる。
-- ログインしている人の求めは、立場を authenticated にし、アクセストークンの中身(request.jwt.claims)を置いて確かめる。
begin;
select plan(130);

select ok(
  not has_table_privilege('anon', 'public.home_carousel_slides', 'select, insert, update, delete')
  and has_table_privilege('authenticated', 'public.home_carousel_slides', 'select')
  and not has_table_privilege('authenticated', 'public.home_carousel_slides', 'insert, update, delete')
  and not has_table_privilege('service_role', 'public.home_carousel_slides', 'select, insert, update, delete'),
  'カルーセルの画像の表は、authenticated が読めるだけで、ほかの立場には、読む権限も書く権限もない'
);

select ok(
  bool_and(
    has_function_privilege('service_role', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
  ),
  '書き込みの関数と、使われていないファイルの読み取りは、service_role だけが呼べる'
)
from unnest(array[
  'public.admin_create_home_carousel_slide(uuid, uuid, text, text, text, text)',
  'public.admin_update_home_carousel_slide(uuid, uuid, uuid, text, text, text, text)',
  'public.admin_delete_home_carousel_slide(uuid, uuid, uuid)',
  'public.admin_move_home_carousel_slide(uuid, uuid, uuid, integer)',
  'public.admin_list_unused_home_carousel_photos(integer)'
]::regprocedure[]) f;

select ok(
  has_function_privilege('anon', f, 'execute')
  and has_function_privilege('authenticated', f, 'execute')
  and not has_function_privilege('service_role', f, 'execute'),
  'トップページの読み取りの関数は、anon と authenticated だけが呼べる'
)
from (select 'public.admin_list_home_carousel_slides_public()'::regprocedure f) t;

select ok(
  bool_and(
    not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  'ほかの関数の中だけで使う関数は、どの立場も呼べない'
)
from unnest(array[
  'private.admin_home_carousel_slide_is_valid(text, text, text)',
  'private.admin_new_home_carousel_photo_exists(text)',
  'private.admin_lock_home_carousel()'
]::regprocedure[]) f;

select is(
  (select row(public, file_size_limit, allowed_mime_types)::text from storage.buckets where id = 'home-carousel-photos'),
  row(true, 10485760::bigint, array['image/jpeg'])::text,
  '画像の置き場所は、公開で、10MB までの JPEG だけを置ける'
);

-- 用意: 管理者 A(オーナー。ログインを終えた a1 と、2段階認証の途中の a2)、B(スタッフ)、C(外されたスタッフ)、会員 D。
delete from public.login_sessions;
delete from public.producer_page_hide_records;
delete from public.producer_fee_rate_changes;
delete from public.producer_stripe_notices;
delete from public.sent_notifications;
delete from public.second_factor_removals;
delete from public.expiring_links;
delete from public.home_carousel_slides;
delete from public.home_sections;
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
  ('00000000-0000-0000-0000-0000000000d1', 'member@example.com');
insert into public.admins (id, auth_user_id, role, removed_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'owner', null),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b1', 'staff', null),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c1', 'staff', now());
insert into public.members (id, auth_user_id, terms_agreed_at, withdrawn_at) values
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1', now(), null);
insert into auth.sessions (id, user_id, aal) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'aal1'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'aal2'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'aal1');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', null, now()),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', now(), now()),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', now(), now()),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', null, now());

-- 画像のファイル。名前は、番号で見分ける。1〜12 は、置いたばかり。21 は22時間前、22 は25時間前、23 は3日前、24 は2日前。
-- 25 は1時間前。31(置いたばかり)と 32(10日前)は、ほかの置き場所にある。photo.html は、決まった形でない名前のファイル。
create function pg_temp.photo(p_number integer) returns text language sql immutable as $$
  select '50000000-0000-0000-0000-' || lpad(p_number::text, 12, '0') || '.jpg'
$$;
grant execute on function pg_temp.photo(integer) to anon, authenticated;
insert into storage.objects (bucket_id, name)
select 'home-carousel-photos', pg_temp.photo(n) from generate_series(1, 12) n;
insert into storage.objects (bucket_id, name, created_at) values
  ('home-carousel-photos', pg_temp.photo(21), now() - interval '22 hours'),
  ('home-carousel-photos', pg_temp.photo(22), now() - interval '25 hours'),
  ('home-carousel-photos', pg_temp.photo(23), now() - interval '3 days'),
  ('home-carousel-photos', pg_temp.photo(24), now() - interval '2 days'),
  ('home-carousel-photos', pg_temp.photo(25), now() - interval '1 hour'),
  ('home-carousel-photos', 'photo.html', now()),
  ('product-photos', pg_temp.photo(31), now()),
  ('product-photos', pg_temp.photo(32), now() - interval '10 days');

-- 呼び出しを短く書くための道具。a は管理者(o: オーナー、s: スタッフ)。
create function pg_temp.sid(a text) returns uuid language sql immutable as $$
  select case a when 'o' then '10000000-0000-0000-0000-0000000000a1' else '10000000-0000-0000-0000-0000000000b1' end::uuid
$$;
create function pg_temp.uid(a text) returns uuid language sql immutable as $$
  select case a when 'o' then '00000000-0000-0000-0000-0000000000a1' else '00000000-0000-0000-0000-0000000000b1' end::uuid
$$;
create function pg_temp.new_slide(
  a text, p_photo integer, p_heading text, p_note text default '', p_link text default '/products'
)
returns text language sql as $$
  select (public.admin_create_home_carousel_slide(
    pg_temp.sid(a), pg_temp.uid(a), pg_temp.photo(p_photo), p_heading, p_note, p_link
  )).status
$$;
create function pg_temp.slide(p_heading text) returns uuid language sql as $$
  select id from public.home_carousel_slides where heading = p_heading
$$;
create function pg_temp.change(
  p_heading text, p_photo integer, p_new_heading text, p_note text default '', p_link text default '/products'
)
returns text language sql as $$
  select public.admin_update_home_carousel_slide(
    pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.slide(p_heading), pg_temp.photo(p_photo), p_new_heading, p_note, p_link
  )
$$;
create function pg_temp.move(p_heading text, p_position integer) returns text language sql as $$
  select public.admin_move_home_carousel_slide(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.slide(p_heading), p_position)
$$;
create function pg_temp.remove(p_heading text) returns text language sql as $$
  select public.admin_delete_home_carousel_slide(pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.slide(p_heading))
$$;
-- 今の並びを、見出しをつないだ文字で返す。
create function pg_temp.headings() returns text language sql as $$
  select coalesce(string_agg(heading, ',' order by sort_order), '') from public.home_carousel_slides
$$;
create function pg_temp.orders() returns text language sql as $$
  select coalesce(string_agg(sort_order::text, ',' order by sort_order), '') from public.home_carousel_slides
$$;

-- 画像の置き場所に置けるのは、ログインを終えた、外されていない管理者だけである。
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('home-carousel-photos', '60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, 'ログインしていない人は、画像を置けない');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('home-carousel-photos', '60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, '会員は、画像を置けない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal1"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('home-carousel-photos', '60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, '2段階認証の途中の管理者は、画像を置けない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c1", "session_id": "10000000-0000-0000-0000-0000000000c1", "role": "authenticated", "aal": "aal2"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('home-carousel-photos', '60000000-0000-0000-0000-000000000001.jpg')$$,
  '42501', null, '外された管理者は、画像を置けない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b1", "session_id": "10000000-0000-0000-0000-0000000000b1", "role": "authenticated", "aal": "aal2"}';
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('home-carousel-photos', '60000000-0000-0000-0000-000000000001.jpg')$$,
  'ログインを終えたスタッフは、画像を置ける');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal2"}';
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('home-carousel-photos', '60000000-0000-0000-0000-000000000002.jpg')$$,
  'ログインを終えたオーナーは、画像を置ける');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('home-carousel-photos', 'photo.html')$$,
  '42501', null, '決まった形でない名前では、画像を置けない');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('home-carousel-photos', 'a/60000000-0000-0000-0000-000000000003.jpg')$$,
  '42501', null, 'フォルダーの下には、画像を置けない');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('product-photos', '60000000-0000-0000-0000-000000000004.jpg')$$,
  '42501', null, '管理者でも、ほかの置き場所には、画像を置けない');
reset role;

-- 登録。ログインを終えた管理者だけが登録できる。
select is(
  (public.admin_create_home_carousel_slide(
    '10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', pg_temp.photo(1), 'A', '', '/products'
  )).status,
  'rejected', '2段階認証の途中の管理者は、登録できない');
select is(
  (public.admin_create_home_carousel_slide(
    '10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', pg_temp.photo(1), 'A', '', '/products'
  )).status,
  'rejected', '外された管理者は、登録できない');
select is(
  (public.admin_create_home_carousel_slide(
    '10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', pg_temp.photo(1), 'A', '', '/products'
  )).status,
  'rejected', '会員は、登録できない');
select is(
  (public.admin_create_home_carousel_slide(
    '10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.photo(1), 'A', '', '/products'
  )).status,
  'rejected', 'ログインの状態と、アカウントが合わないときは、登録できない');
select is(
  (public.admin_create_home_carousel_slide(null, null, pg_temp.photo(1), 'A', '', '/products')).status,
  'rejected', 'ログインの状態を渡さないときは、登録できない');
select is((select count(*) from public.home_carousel_slides), 0::bigint, '断ったときは、何も登録していない');

select is(
  public.admin_create_home_carousel_slide(
    pg_temp.sid('o'), pg_temp.uid('o'), pg_temp.photo(1), 'A', '一言', '/sections/abc?x=1#y'
  ),
  row('saved', pg_temp.slide('A'))::public.admin_home_carousel_slide_result,
  'オーナーは、画像を登録でき、登録した画像の id が返る');
select is(pg_temp.new_slide('s', 2, 'B'), 'saved', 'スタッフは、画像を登録できる');
select is(
  (select row(photo_path, heading, note, link_path, sort_order)::text from public.home_carousel_slides where heading = 'A'),
  row(pg_temp.photo(1), 'A', '一言', '/sections/abc?x=1#y', 1)::text,
  '登録した画像は、渡した値を持ち、順は1になる');
select is(
  (select row(note, sort_order)::text from public.home_carousel_slides where heading = 'B'),
  row('', 2)::text, '一言は、なくてもよい。2枚目の順は、いちばん後ろになる');

-- 見出し、一言、移る先の形。
select is(pg_temp.new_slide('o', 3, ''), 'invalid', '見出しが空のときは、登録しない');
select is(pg_temp.new_slide('o', 3, null), 'invalid', '見出しがないときは、登録しない');
select is(pg_temp.new_slide('o', 3, ' C'), 'invalid', '見出しの前に空白があるときは、登録しない');
select is(pg_temp.new_slide('o', 3, 'C '), 'invalid', '見出しの後ろに空白があるときは、登録しない');
select is(pg_temp.new_slide('o', 3, repeat('あ', 21)), 'invalid', '見出しが21文字のときは、登録しない');
select is(pg_temp.new_slide('o', 3, E'C\nD'), 'invalid', '見出しに改行があるときは、登録しない');
select is(pg_temp.new_slide('o', 3, 'C', null), 'invalid', '一言を渡さないときは、登録しない');
select is(pg_temp.new_slide('o', 3, 'C', ' 一言'), 'invalid', '一言の前に空白があるときは、登録しない');
select is(pg_temp.new_slide('o', 3, 'C', repeat('あ', 31)), 'invalid', '一言が31文字のときは、登録しない');
select is(pg_temp.new_slide('o', 3, 'C', E'一\r言'), 'invalid', '一言に改行があるときは、登録しない');
select is(pg_temp.new_slide('o', 3, 'C', '', link), 'invalid', '移る先が「' || coalesce(regexp_replace(link, '[[:space:]]', '(空白)', 'g'), '(なし)') || '」のときは、登録しない')
from unnest(array[
  null, '', '/', 'products', 'https://example.com/', '//example.com', '/\example.com', '/a\b', '/a b', E'/a\tb',
  E'/a\nb', '/' || repeat('a', 200)
]) link;
select is((select count(*) from public.home_carousel_slides), 2::bigint, '形が違うときは、何も登録していない');
select is(pg_temp.new_slide('o', 3, repeat('あ', 20), repeat('い', 30), '/' || repeat('a', 199)), 'saved',
  '見出しが20文字、一言が30文字、移る先が200文字のときは、登録できる');
select is(pg_temp.remove(repeat('あ', 20)), 'deleted', '登録した画像を、削除できる');

-- 画像が、ファイルの保存にあること。
select is(pg_temp.new_slide('o', 99, 'C'), 'photo_missing', 'ファイルの保存にない画像は、登録しない');
select is(pg_temp.new_slide('o', 31, 'C'), 'photo_missing', 'ほかの置き場所にある画像は、登録しない');
select is(pg_temp.new_slide('o', 22, 'C'), 'photo_missing', '置いてから25時間たった画像は、登録しない');
select is(pg_temp.new_slide('o', 1, 'C'), 'photo_missing', 'すでにほかの1枚に使っている画像は、登録しない');
select is(
  (public.admin_create_home_carousel_slide(pg_temp.sid('o'), pg_temp.uid('o'), null, 'C', '', '/products')).status,
  'photo_missing', '画像を渡さないときは、登録しない');
select is(
  (public.admin_create_home_carousel_slide(pg_temp.sid('o'), pg_temp.uid('o'), 'photo.html', 'C', '', '/products')).status,
  'photo_missing', '決まった形でない名前の画像は、ファイルの保存にあっても、登録しない');
select is(pg_temp.new_slide('o', 21, 'C'), 'saved', '置いてから22時間の画像は、登録できる');
select is(pg_temp.headings(), 'A,B,C', '登録した順に並ぶ');

-- 8枚の上限。
select is(pg_temp.new_slide('o', n, 'S' || n), 'saved', n || '枚目の画像を登録できる') from generate_series(4, 8) n;
select is(pg_temp.new_slide('o', 9, 'S9'), 'limit_reached', '9枚目の画像は、登録しない');
select is((select count(*) from public.home_carousel_slides), 8::bigint, '画像は、8枚のまま');
select is(pg_temp.remove('S8'), 'deleted', '1枚削除する');
select is(pg_temp.new_slide('o', 9, 'S9'), 'saved', '削除したあとは、登録できる');
select is(pg_temp.orders(), '1,2,3,4,5,6,7,8', '削除で空いた順の次に、新しい画像が入る');
select is(pg_temp.remove('S9'), 'deleted', '1枚削除する');
select is(pg_temp.remove('S7'), 'deleted', '1枚削除する');
select is(pg_temp.remove('S6'), 'deleted', '1枚削除する');
select is(pg_temp.remove('S5'), 'deleted', '1枚削除する');
select is(pg_temp.headings(), 'A,B,C,S4', '削除した画像は、並びからなくなる');

-- 変更。
select is(
  public.admin_update_home_carousel_slide(
    '10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', pg_temp.slide('A'),
    pg_temp.photo(1), 'X', '', '/products'
  ),
  'rejected', '2段階認証の途中の管理者は、変更できない');
select is(
  public.admin_update_home_carousel_slide(
    '10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', pg_temp.slide('A'),
    pg_temp.photo(1), 'X', '', '/products'
  ),
  'rejected', '会員は、変更できない');
select is(pg_temp.headings(), 'A,B,C,S4', '断ったときは、何も変えていない');
select is(
  public.admin_update_home_carousel_slide(
    pg_temp.sid('o'), pg_temp.uid('o'), '90000000-0000-0000-0000-000000000001', pg_temp.photo(10), 'X', '', '/products'
  ),
  'not_found', '記録にない画像は、変更できない');
select is(pg_temp.change('A', 1, ''), 'invalid', '見出しを空には、変更できない');
select is(pg_temp.change('A', 1, 'A', repeat('あ', 31)), 'invalid', '一言を31文字には、変更できない');
select is(pg_temp.change('A', 1, 'A', '', '//example.com'), 'invalid', '移る先を、ほかのサイトには、変更できない');
select is(pg_temp.change('A', 99, 'A'), 'photo_missing', 'ファイルの保存にない画像には、差し替えられない');
select is(pg_temp.change('A', 22, 'A'), 'photo_missing', '置いてから25時間たった画像には、差し替えられない');
select is(pg_temp.change('A', 2, 'A'), 'photo_missing', 'ほかの1枚に使っている画像には、差し替えられない');
select is(pg_temp.change('A', 31, 'A'), 'photo_missing', 'ほかの置き場所にある画像には、差し替えられない');
select is(
  (select row(photo_path, heading, note, link_path)::text from public.home_carousel_slides where id = pg_temp.slide('A')),
  row(pg_temp.photo(1), 'A', '一言', '/sections/abc?x=1#y')::text,
  '断ったときは、何も変えていない');
select is(pg_temp.change('A', 10, 'A2', '新しい一言', '/producers'), 'saved', '画像、見出し、一言、移る先を変更できる');
select is(
  (select row(photo_path, heading, note, link_path, sort_order)::text from public.home_carousel_slides where heading = 'A2'),
  row(pg_temp.photo(10), 'A2', '新しい一言', '/producers', 1)::text,
  '変更した値を持ち、順は変わらない');
-- 登録してから時間がたった画像を、そのまま使い続けられる。
update storage.objects set created_at = now() - interval '30 days'
where bucket_id = 'home-carousel-photos' and name = pg_temp.photo(10);
select is(pg_temp.change('A2', 10, 'A'), 'saved', '画像を差し替えないときは、置いてから時間がたっていても、変更できる');
select is(
  public.admin_update_home_carousel_slide(
    pg_temp.sid('s'), pg_temp.uid('s'), pg_temp.slide('B'), pg_temp.photo(2), 'B', 'スタッフの一言', '/products'
  ),
  'saved', 'スタッフは、変更できる');
select is(pg_temp.headings(), 'A,B,C,S4', '変更しても、並びは変わらない');

-- 並べ替え。
select is(
  public.admin_move_home_carousel_slide(
    '10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', pg_temp.slide('A'), 2
  ),
  'rejected', '2段階認証の途中の管理者は、並べ替えられない');
select is(
  public.admin_move_home_carousel_slide(
    pg_temp.sid('o'), pg_temp.uid('o'), '90000000-0000-0000-0000-000000000001', 1
  ),
  'not_found', '記録にない画像は、並べ替えられない');
select is(pg_temp.move('A', 0), 'invalid', '0番目には、動かせない');
select is(pg_temp.move('A', 5), 'invalid', '画像の数より後ろには、動かせない');
select is(pg_temp.move('A', null), 'invalid', '位置を渡さないときは、動かせない');
select is(pg_temp.move('A', 1), 'unchanged', '今の位置に動かしても、何も変わらない');
select is(pg_temp.headings(), 'A,B,C,S4', '断ったときは、並びは変わらない');
select is(pg_temp.move('A', 3), 'moved', '後ろに動かせる');
select is(pg_temp.headings(), 'B,C,A,S4', '間の画像は、1つずつ前にずれる');
select is(pg_temp.move('S4', 1), 'moved', '前に動かせる');
select is(pg_temp.headings(), 'S4,B,C,A', '間の画像は、1つずつ後ろにずれる');
select is(pg_temp.orders(), '1,2,3,4', '順は、1 から詰めて振り直す');
select is(
  public.admin_move_home_carousel_slide(pg_temp.sid('s'), pg_temp.uid('s'), pg_temp.slide('B'), 4),
  'moved', 'スタッフは、並べ替えられる');
select is(pg_temp.headings(), 'S4,C,A,B', 'スタッフが動かした順になる');

-- 削除。
select is(
  public.admin_delete_home_carousel_slide(
    '10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', pg_temp.slide('A')
  ),
  'rejected', '2段階認証の途中の管理者は、削除できない');
select is(
  public.admin_delete_home_carousel_slide(
    '10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', pg_temp.slide('A')
  ),
  'rejected', '会員は、削除できない');
select is(
  public.admin_delete_home_carousel_slide(
    pg_temp.sid('o'), pg_temp.uid('o'), '90000000-0000-0000-0000-000000000001'
  ),
  'not_found', '記録にない画像は、削除できない');
select is(pg_temp.headings(), 'S4,C,A,B', '断ったときは、何も削除していない');
select is(
  public.admin_delete_home_carousel_slide(pg_temp.sid('s'), pg_temp.uid('s'), pg_temp.slide('S4')),
  'deleted', 'スタッフは、削除できる');
select is(pg_temp.headings(), 'C,A,B', '削除した画像は、並びからなくなる');

-- 読み取り。表は、管理者だけが読める。トップページの読み取りの関数は、だれでも呼べる。
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select count(*) from public.home_carousel_slides', '42501', null, 'ログインしていない人は、表を読めない');
select is(
  (select string_agg(heading, ',') from public.admin_list_home_carousel_slides_public()),
  'C,A,B', 'ログインしていない人は、読み取りの関数で、管理者が決めた順に読める');
select is(
  (select row(slide_id is not null, photo_path, heading, note, link_path)::text
   from public.admin_list_home_carousel_slides_public() where heading = 'B'),
  row(true, pg_temp.photo(2), 'B', 'スタッフの一言', '/products')::text,
  '読み取りの関数は、id、画像の場所、見出し、一言、移る先を返す');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1", "session_id": "10000000-0000-0000-0000-0000000000d1", "role": "authenticated", "aal": "aal1"}';
select is((select count(*) from public.home_carousel_slides), 0::bigint, '会員は、表から1行も読めない');
select is(
  (select count(*) from public.admin_list_home_carousel_slides_public()), 3::bigint,
  '会員は、読み取りの関数で読める');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "session_id": "10000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal1"}';
select is((select count(*) from public.home_carousel_slides), 0::bigint, '2段階認証の途中の管理者は、表から1行も読めない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c1", "session_id": "10000000-0000-0000-0000-0000000000c1", "role": "authenticated", "aal": "aal2"}';
select is((select count(*) from public.home_carousel_slides), 0::bigint, '外された管理者は、表から1行も読めない');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b1", "session_id": "10000000-0000-0000-0000-0000000000b1", "role": "authenticated", "aal": "aal2"}';
select is((select count(*) from public.home_carousel_slides), 3::bigint, 'ログインを終えたスタッフは、表を読める');
select throws_ok(
  $$update public.home_carousel_slides set heading = 'X'$$, '42501', null, '管理者でも、表を直接書き換えられない');
select throws_ok(
  $$delete from public.home_carousel_slides$$, '42501', null, '管理者でも、表から直接削除できない');
reset role;

-- 使われていないファイル。今、使っている画像は、C(21)、A(10)、B(2)。
-- 置いてから1日を過ぎていて、使われていないのは、23(3日前)、24(2日前)、22(25時間前)。10 は、30日前だが、使っている。
-- 25(1時間前)は、使われていないが、1日を過ぎていない。32(10日前)は、ほかの置き場所にある。
update storage.objects set created_at = now() - interval '5 days'
where bucket_id = 'home-carousel-photos' and name = pg_temp.photo(21);
select is(
  (select string_agg(name, ',') from public.admin_list_unused_home_carousel_photos(10) name),
  pg_temp.photo(23) || ',' || pg_temp.photo(24) || ',' || pg_temp.photo(22),
  '使われておらず、置いてから1日を過ぎたファイルを、古い順に返す。使っている画像と、ほかの置き場所のファイルは返さない');
select is(
  (select string_agg(name, ',') from public.admin_list_unused_home_carousel_photos(2) name),
  pg_temp.photo(23) || ',' || pg_temp.photo(24),
  '上限の数までを返す');
select is(pg_temp.remove('C'), 'deleted', '画像を削除する');
select is(
  (select string_agg(name, ',') from public.admin_list_unused_home_carousel_photos(10) name),
  pg_temp.photo(21) || ',' || pg_temp.photo(23) || ',' || pg_temp.photo(24) || ',' || pg_temp.photo(22),
  '削除した画像のファイルは、使われていないファイルとして返る');

-- 表の決まり(関数を通らない書き込みも、止める)。
select throws_ok(
  $$insert into public.home_carousel_slides (photo_path, heading, link_path, sort_order) values ('photo.jpg', 'X', '/products', 9)$$,
  '23514', null, '決まった形でない画像の場所は、表に入らない');
select throws_ok(
  format($$insert into public.home_carousel_slides (photo_path, heading, link_path, sort_order) values (%L, 'X', '/products', 9)$$, pg_temp.photo(2)),
  '23505', null, '同じ画像は、2枚に使えない');
select throws_ok(
  format($$insert into public.home_carousel_slides (photo_path, heading, link_path, sort_order) values (%L, %L, '/products', 9)$$, pg_temp.photo(11), repeat('あ', 21)),
  '23514', null, '21文字の見出しは、表に入らない');
select throws_ok(
  format($$insert into public.home_carousel_slides (photo_path, heading, note, link_path, sort_order) values (%L, 'X', %L, '/products', 9)$$, pg_temp.photo(11), repeat('あ', 31)),
  '23514', null, '31文字の一言は、表に入らない');
select throws_ok(
  format($$insert into public.home_carousel_slides (photo_path, heading, link_path, sort_order) values (%L, 'X', '//example.com', 9)$$, pg_temp.photo(11)),
  '23514', null, 'ほかのサイトを指す移る先は、表に入らない');
select throws_ok(
  format($$insert into public.home_carousel_slides (photo_path, heading, link_path, sort_order) values (%L, 'X', '/products', 0)$$, pg_temp.photo(11)),
  '23514', null, '0 の順は、表に入らない');
select throws_ok(
  format($$insert into public.home_carousel_slides (photo_path, heading, link_path, sort_order) values (%L, 'X', '/products', %s)$$, pg_temp.photo(11), (select sort_order from public.home_carousel_slides where heading = 'B')),
  '23505', null, '同じ順は、表に入らない');

select * from finish();
rollback;
