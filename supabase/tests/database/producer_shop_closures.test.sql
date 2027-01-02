-- 店の休み(Issue #509。FR-367、FR-368)を確かめる。
-- 役割が外れていない森びとの定休日と臨時の休みを、だれでも読めること、森びとは書き込みの関数で自分の休みだけを書けること
-- (AUTH-039、AUTH-040)、保存が、選ばれているとおりに置き換えること、入れない日と断る値を確かめる。
-- 役割が外れたときの削除は、producer_page_role_removal.test.sql で確かめる。
begin;
select plan(37);

select ok(
  has_table_privilege('anon', 'public.producer_temporary_closed_dates', 'select')
  and has_table_privilege('authenticated', 'public.producer_temporary_closed_dates', 'select')
  and not has_table_privilege('anon', 'public.producer_temporary_closed_dates', 'insert, update, delete')
  and not has_table_privilege('authenticated', 'public.producer_temporary_closed_dates', 'insert, update, delete')
  and not has_table_privilege('service_role', 'public.producer_temporary_closed_dates', 'select, insert, update, delete'),
  '臨時の休みの表は、anon と authenticated が読めるだけで、どの立場も直接は書けない'
);
select policies_are(
  'public', 'producer_temporary_closed_dates',
  array['producer_temporary_closed_dates_select_active'],
  '臨時の休みの表の行ごとの決まりは、役割が外れていない森びとの行を、だれでも読むものだけである'
);
select ok(
  has_function_privilege('authenticated', 'public.producer_save_shop_closures(smallint[], date[])', 'execute')
  and not has_function_privilege('anon', 'public.producer_save_shop_closures(smallint[], date[])', 'execute')
  and not has_function_privilege('service_role', 'public.producer_save_shop_closures(smallint[], date[])', 'execute'),
  '店の休みの保存の関数は、authenticated だけが呼べる'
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
create function pg_temp.sign_in(p_user text, p_session text) returns void language sql as $$
  select set_config('request.jwt.claims', format(
    '{"sub": "00000000-0000-0000-0000-0000000000%s", "session_id": "10000000-0000-0000-0000-0000000000%s", "role": "authenticated", "aal": "aal2"}',
    p_user, p_session), true);
$$;
-- 日本の今日から p_days 日あとの日付。
create function pg_temp.day(p_days integer) returns date language sql stable as $$
  select (now() at time zone 'Asia/Tokyo')::date + p_days
$$;
-- 今日からあとで、曜日が p_weekday の、最初の日(今日を含まない)。
create function pg_temp.next_weekday(p_weekday integer) returns date language sql stable as $$
  select d::date from generate_series(pg_temp.day(1), pg_temp.day(7), interval '1 day') d where extract(dow from d) = p_weekday
$$;
-- 森びと(1〜3)の、定休日の並び。
create function pg_temp.weekdays(p integer) returns smallint[] language sql security definer as $$
  select closed_weekdays from public.producer_profiles where producer_id = ('30000000-0000-0000-0000-00000000000' || p)::uuid
$$;
-- 森びと(1〜3)の、臨時の休みの日の並び。表の持ち主の権限で読むため、どの立場からも使える。
create function pg_temp.dates(p integer) returns date[] language sql security definer as $$
  select coalesce(array_agg(closed_on order by closed_on), '{}')
  from public.producer_temporary_closed_dates where producer_id = ('30000000-0000-0000-0000-00000000000' || p)::uuid
$$;
grant execute on function pg_temp.sign_in(text, text), pg_temp.day(integer), pg_temp.next_weekday(integer),
  pg_temp.weekdays(integer), pg_temp.dates(integer) to anon, authenticated, service_role;

-- 表の決まり。
select is(pg_temp.weekdays(1), '{}'::smallint[], '定休日は、初めは空である');
select throws_ok(
  $$update public.producer_profiles set closed_weekdays = '{7}' where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  '23514', null, '定休日に、曜日の番号(0〜6)でない値は入れられない'
);
select throws_ok(
  $$update public.producer_profiles set closed_weekdays = '{0,1,2,3,4,5,6,0}' where producer_id = '30000000-0000-0000-0000-000000000001'$$,
  '23514', null, '定休日は、7つより多く入れられない'
);

-- 書ける人。
set local role authenticated;
select is(public.producer_save_shop_closures('{3}', '{}'), 'not_producer', 'ログインの状態がないと、保存できない');
select pg_temp.sign_in('d1', 'd1');
select is(public.producer_save_shop_closures('{3}', '{}'), 'not_producer', '森びとでない会員は、保存できない');
select pg_temp.sign_in('a1', 'a1');
select is(public.producer_save_shop_closures('{3}', '{}'), 'not_producer', '管理者は、保存できない');
select pg_temp.sign_in('11', '12');
select is(public.producer_save_shop_closures('{3}', '{}'), 'not_producer', 'ログインの途中(2段階目の前)の森びとは、保存できない');

-- P2 の休みを用意する(ほかの森びとの保存で変わらないことを確かめるため)。
select pg_temp.sign_in('21', '21');
select is(
  public.producer_save_shop_closures('{1}', array[pg_temp.next_weekday(2)]), 'saved', '用意: P2 が、自分の店の休みを保存する'
);

-- 保存。
select pg_temp.sign_in('11', '11');
select is(
  public.producer_save_shop_closures('{3,0,3}', array[pg_temp.next_weekday(5), pg_temp.next_weekday(4), pg_temp.next_weekday(5)]),
  'saved', '森びとは、定休日と臨時の休みを保存できる'
);
select is(pg_temp.weekdays(1), '{0,3}'::smallint[], '定休日は、小さい順に、重ねずに入る');
select is(
  pg_temp.dates(1),
  (select array_agg(d order by d) from unnest(array[pg_temp.next_weekday(5), pg_temp.next_weekday(4)]) d),
  '同じ日を2度渡しても、臨時の休みは1日に1行である'
);
select is(
  public.producer_save_shop_closures('{3}', array[pg_temp.next_weekday(3), pg_temp.next_weekday(6)]), 'saved',
  '定休日に当たる日を渡しても、保存できる'
);
select is(pg_temp.dates(1), array[pg_temp.next_weekday(6)], '保存すると、前の臨時の休みを置き換え、定休日に当たる日は入れない');
select is(pg_temp.weekdays(1), '{3}'::smallint[], '保存すると、前の定休日を置き換える');
select is(
  public.producer_save_shop_closures('{}', array[pg_temp.day(-1), pg_temp.day(0), (pg_temp.day(0) + interval '1 year')::date]),
  'saved', '過ぎた日を渡しても、保存できる'
);
select is(
  pg_temp.dates(1), array[pg_temp.day(0), (pg_temp.day(0) + interval '1 year')::date],
  '過ぎた日は入れない。今日と、1年後の同じ日は入れる'
);

-- 断る値。断ったときは、前の休みが残る。
select is(
  public.producer_save_shop_closures('{2}', array[(pg_temp.day(0) + interval '1 year')::date + 1]), 'invalid',
  '1年後より先の日は、断る'
);
select is(public.producer_save_shop_closures('{7}', '{}'), 'invalid', '曜日の番号でない値は、断る');
select is(public.producer_save_shop_closures('{-1}', '{}'), 'invalid', '負の番号は、断る');
select is(public.producer_save_shop_closures(array[null]::smallint[], '{}'), 'invalid', '空の曜日は、断る');
select is(public.producer_save_shop_closures(null, '{}'), 'invalid', '定休日がないときは、断る');
select is(public.producer_save_shop_closures('{}', null), 'invalid', '臨時の休みがないときは、断る');
select is(public.producer_save_shop_closures('{}', array[null]::date[]), 'invalid', '空の日付は、断る');
select is(
  pg_temp.dates(1), array[pg_temp.day(0), (pg_temp.day(0) + interval '1 year')::date],
  '断ったときは、前の臨時の休みが残る'
);
select is(pg_temp.weekdays(1), '{}'::smallint[], '断ったときは、前の定休日が残る');

-- ほかの森びとの休みは変わらない(TST-036)。
select is(pg_temp.dates(2), array[pg_temp.next_weekday(2)], 'ほかの森びとの臨時の休みは、変わらない');
select is(pg_temp.weekdays(2), '{1}'::smallint[], 'ほかの森びとの定休日は、変わらない');

select is(public.producer_save_shop_closures('{}', '{}'), 'saved', 'どちらも選ばずに、保存できる');
select is(pg_temp.dates(1), '{}'::date[], 'どちらも選ばずに保存すると、臨時の休みがなくなる');

-- 読める人。ページを公開していない森びとの休みも、だれでも読める(店で受け取る商品は、ページが準備中でも公開できるため)。
reset role;
set local request.jwt.claims = '';
select is(
  (select published_at from public.producer_pages where producer_id = '30000000-0000-0000-0000-000000000002'), null,
  '用意: P2 のページは、準備中である'
);
set local role anon;
select is(
  (select array_agg(closed_on) from public.producer_temporary_closed_dates), array[pg_temp.next_weekday(2)],
  'ログインしていない人は、ページが準備中の森びとの臨時の休みも読める'
);
select is(
  (select closed_weekdays from public.producer_profiles where producer_id = '30000000-0000-0000-0000-000000000002'),
  '{1}'::smallint[], 'ログインしていない人は、ページが準備中の森びとの定休日も読める'
);
reset role;

-- 役割が外れた森びと。削除が働かなかったときにも、読ませない守り(行ごとの決まり)を確かめるため、削除のトリガーを止めて用意する。
insert into public.producer_temporary_closed_dates (producer_id, closed_on)
values ('30000000-0000-0000-0000-000000000003', pg_temp.day(1));
alter table public.producers disable trigger producers_delete_page_on_role_removal;
update public.producers set removed_at = now() where id = '30000000-0000-0000-0000-000000000003';
alter table public.producers enable trigger producers_delete_page_on_role_removal;
set local role anon;
select is(
  (select count(*)::integer from public.producer_temporary_closed_dates where producer_id = '30000000-0000-0000-0000-000000000003'),
  0, '役割が外れた森びとの臨時の休みは、読めない(FR-163)'
);
set local role authenticated;
select pg_temp.sign_in('31', '31');
select is(public.producer_save_shop_closures('{3}', '{}'), 'not_producer', '役割が外れた森びとは、保存できない');
reset role;

select * from finish();
rollback;
