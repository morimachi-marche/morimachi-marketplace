-- 生産者の役割が外れたときに、生産者のページの情報を削除する(Issue #421。NFR-024、TRN-041)トリガーを確かめる。
-- 役割を外す操作は、まだない(Issue #278)。役割が外れた日時を、表に直接入れて確かめる。
begin;
select plan(58);

-- トリガーの関数の権限(TST-036)。
select ok(
  bool_and(
    not has_function_privilege('anon', f, 'execute')
    and not has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('service_role', f, 'execute')
  ),
  'トリガーの関数は、どのロールからも呼べない'
)
from unnest(array[
  'private.producer_delete_page_on_role_removal()',
  'private.producer_reject_page_write_after_role_removal()'
]::regprocedure[]) f;

-- 用意: オーナー O(ログインを終えた a1)、生産者 P1(11。役割を外す)、P2(21。役割が外れない)、P3(31。公開停止のまま役割を外す)、
-- P4(41。役割を外す書き込みを、途中で取り消す)。どの生産者も、ページの情報のすべての項目、記事2件、表記、発送元の都道府県を持つ。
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
  ('00000000-0000-0000-0000-000000000041', 'p4@example.com');
insert into public.admins (id, auth_user_id, role) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'owner');
insert into public.members (id, auth_user_id, terms_agreed_at) values
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000011', now()),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000021', now()),
  ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000031', now()),
  ('00000000-0000-0000-0000-000000000042', '00000000-0000-0000-0000-000000000041', now());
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
insert into auth.sessions (id, user_id, aal) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'aal2'),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', 'aal2');
insert into public.login_sessions (session_id, auth_user_id, second_factor_verified_at, created_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('10000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', now(), now());

create function pg_temp.producer(p integer) returns uuid language sql immutable as $$
  select ('30000000-0000-0000-0000-00000000000' || p)::uuid
$$;
create function pg_temp.photo(p_producer integer, p_number integer) returns text language sql immutable as $$
  select '30000000-0000-0000-0000-00000000000' || p_producer || '/50000000-0000-0000-0000-' || lpad(p_number::text, 12, '0') || '.jpg'
$$;
grant execute on function pg_temp.producer(integer), pg_temp.photo(integer, integer) to anon, authenticated, service_role;

-- 画像のファイルは、どれも、置いてから2日たっている(使われなくなれば、1日1回の処理が削除する対象になる)。
insert into storage.objects (bucket_id, name, created_at)
select 'producer-photos', pg_temp.photo(p, n), now() - interval '2 days'
from generate_series(1, 4) p, generate_series(1, 4) n;

update public.producer_profiles
set display_name = '店' || right(producer_id::text, 1),
    seller_type = 'individual', seller_name = '表記の氏名', postal_code = '0600001', prefecture_code = 1,
    address_line = '札幌市中央区1-1', phone = '0111111111', shipping_prefecture_code = 1,
    closed_weekdays = '{0,3}'
where true;
insert into public.producer_temporary_closed_dates (producer_id, closed_on)
select id, date '2027-05-01' + n from public.producers, generate_series(0, 1) n;
update public.producer_pages pg
set introduction = '紹介です。', offerings = '野菜',
    cover_photo_path = pg_temp.photo(right(pg.producer_id::text, 1)::integer, 1),
    profile_photo_path = pg_temp.photo(right(pg.producer_id::text, 1)::integer, 2),
    shop_address = '見本町1-2-3', business_hours = '9時から17時', closed_days = '水曜日',
    instagram_url = 'https://www.instagram.com/mihon/', line_url = 'https://lin.ee/abc',
    x_url = 'https://x.com/mihon', facebook_url = 'https://www.facebook.com/mihon',
    website_url = 'https://example.com/', published_at = now()
where true;
insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body)
select pg_temp.producer(p), n, pg_temp.photo(p, n + 2), '記事' || n, '本文'
from generate_series(1, 4) p, generate_series(1, 2) n;

-- ページの情報の、内容の項目のうち、値が入っているものの数。
create function pg_temp.page_values(p integer) returns integer language sql as $$
  select num_nonnulls(introduction, offerings, cover_photo_path, profile_photo_path, shop_address, business_hours,
    closed_days, instagram_url, line_url, x_url, facebook_url, website_url)
  from public.producer_pages where producer_id = pg_temp.producer(p)
$$;
create function pg_temp.articles(p integer) returns integer language sql as $$
  select count(*)::integer from public.producer_page_articles where producer_id = pg_temp.producer(p)
$$;
create function pg_temp.unused_photos(p integer) returns integer language sql as $$
  select count(*)::integer from public.producer_list_unused_photos(1000) path
  where path like pg_temp.producer(p)::text || '/%'
$$;
create function pg_temp.hide(p integer, reason text) returns public.producer_page_hide_result language sql as $$
  select public.producer_admin_hide_page('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.producer(p), reason)
$$;
create function pg_temp.unhide(p integer, reason text) returns public.producer_page_hide_result language sql as $$
  select public.producer_admin_unhide_page('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.producer(p),
    (select r.id from public.producer_page_hide_records r where r.producer_id = pg_temp.producer(p) and r.action = 'hidden'
      and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)),
    reason)
$$;

-- 店の休みの、定休日と臨時の休みの日の数の合計(Issue #509)。
create function pg_temp.closures(p integer) returns integer language sql as $$
  select (select cardinality(closed_weekdays) from public.producer_profiles where producer_id = pg_temp.producer(p))
    + (select count(*)::integer from public.producer_temporary_closed_dates where producer_id = pg_temp.producer(p))
$$;

select is(pg_temp.closures(1), 4, '用意: P1 は、定休日を2つと、臨時の休みを2日持つ');
select is(pg_temp.page_values(1), 12, '用意: P1 のページの情報は、すべての項目に値がある');
select is(pg_temp.unused_photos(1), 0, '用意: P1 の画像は、使われている間は、削除の対象にならない');

-- 役割が外れた日時のほかの列を変えても、削除しない。
update public.producers set application_fee_percent = 10 where id = pg_temp.producer(1);
select is(pg_temp.page_values(1) + pg_temp.articles(1), 14, '役割が外れた日時のほかの列を変えても、ページの情報と記事は変わらない');
update public.producers set removed_at = null where id = pg_temp.producer(2);
select is(pg_temp.page_values(2) + pg_temp.articles(2), 14, '役割が外れた日時を、空のまま書いても、ページの情報と記事は変わらない');

-- 役割が外れると、ページの情報を削除する(NFR-024)。
update public.producers set removed_at = now() where id = pg_temp.producer(1);
select is(pg_temp.page_values(1), 0, '役割が外れると、紹介文、売っているもの、画像の場所、店の情報、SNS とウェブサイトを削除する(NFR-024)');
select is(pg_temp.articles(1), 0, '役割が外れると、紹介の記事を削除する(NFR-024)');
select is(
  (select display_name from public.producer_profiles where producer_id = pg_temp.producer(1)),
  null,
  '役割が外れると、表示名を削除する(NFR-024)'
);
select is(pg_temp.closures(1), 0, '役割が外れると、定休日と臨時の休みを削除する(NFR-024)');
select is(pg_temp.closures(2), 4, '役割が外れても、ほかの生産者の定休日と臨時の休みは変わらない');
select row_eq(
  $$select seller_type, seller_name, postal_code, prefecture_code, address_line, phone, shipping_prefecture_code
    from public.producer_profiles where producer_id = pg_temp.producer(1)$$,
  row('individual'::text, '表記の氏名'::text, '0600001'::text, 1::smallint, '札幌市中央区1-1'::text, '0111111111'::text, 1::smallint),
  '特定商取引法に基づく表記と、発送元の都道府県は、役割が外れても残す(NFR-006、FR-166)'
);
select is(
  (select count(*)::integer from public.producer_pages where producer_id = pg_temp.producer(1)),
  1, 'ページの情報の行は、項目が空のまま残す'
);
select ok(
  (select terms_agreed_at is not null and member_id is not null and application_fee_percent = 10
   from public.producers where id = pg_temp.producer(1)),
  '生産者の登録の情報は、役割が外れても残す(NFR-006)'
);
select ok(not private.producer_page_is_public(pg_temp.producer(1)), '役割が外れた生産者のページは、公開されない(FR-163)');
select is(pg_temp.unused_photos(1), 4, '役割が外れた生産者の画像は、どれも使われていない画像になり、1日1回の処理が削除する(OPS-043)');

-- ほかの生産者は変わらない(TST-036)。
select is(pg_temp.page_values(2), 12, '役割が外れても、ほかの生産者のページの情報は変わらない');
select is(pg_temp.articles(2), 2, '役割が外れても、ほかの生産者の記事は変わらない');
select is(
  (select display_name from public.producer_profiles where producer_id = pg_temp.producer(2)),
  '店2',
  '役割が外れても、ほかの生産者の表示名は変わらない'
);
select is(pg_temp.unused_photos(2), 0, '役割が外れても、ほかの生産者の画像は、削除の対象にならない');
select ok(private.producer_page_is_public(pg_temp.producer(2)), '役割が外れても、ほかの生産者のページは、公開のままである');

-- 役割が外れた日時をもう一度書いても、誤りにならない。
select lives_ok(
  $$update public.producers set removed_at = now() + interval '1 minute' where id = pg_temp.producer(1)$$,
  '役割が外れた日時をもう一度書いても、誤りにならない'
);

-- 削除は、役割が外れたことを記録するのと同じトランザクションで行う。役割を外す書き込みが取り消されると、削除も取り消される。
do $$
begin
  update public.producers set removed_at = now() where id = pg_temp.producer(4);
  if pg_temp.page_values(4) <> 0 then
    raise exception 'not deleted';
  end if;
  raise exception 'rollback' using errcode = 'P0002';
exception
  when sqlstate 'P0002' then null;
end;
$$;
select is(
  (select removed_at from public.producers where id = pg_temp.producer(4)), null,
  '用意: P4 の役割を外す書き込みを、途中で取り消した'
);
select is(pg_temp.page_values(4) + pg_temp.articles(4), 14, '役割を外す書き込みが取り消されると、削除も取り消される');
select is(
  (select display_name from public.producer_profiles where producer_id = pg_temp.producer(4)),
  '店4', '役割を外す書き込みが取り消されると、表示名の削除も取り消される'
);
select is(pg_temp.closures(4), 4, '役割を外す書き込みが取り消されると、定休日と臨時の休みの削除も取り消される');

-- 役割が外れた生産者のページの情報には、内容を書き込めない。項目ごとに確かめる。
create function pg_temp.page_write_is_rejected(p integer, col text, val text) returns boolean language plpgsql as $$
begin
  execute format('update public.producer_pages set %I = $1 where producer_id = $2', col) using val, pg_temp.producer(p);
  return false;
exception
  when raise_exception then
    return sqlerrm = 'producer_role_removed';
end;
$$;
select ok(
  bool_and(pg_temp.page_write_is_rejected(1, col, val)),
  '役割が外れた生産者のページの情報は、どの項目にも、値を入れられない'
)
from (values
  ('introduction', '紹介'), ('offerings', '卵'), ('cover_photo_path', pg_temp.photo(1, 1)),
  ('profile_photo_path', pg_temp.photo(1, 2)), ('shop_address', '見本町'), ('business_hours', '9時から'),
  ('closed_days', '水曜日'), ('instagram_url', 'https://www.instagram.com/mihon/'), ('line_url', 'https://lin.ee/abc'),
  ('x_url', 'https://x.com/mihon'), ('facebook_url', 'https://www.facebook.com/mihon'),
  ('website_url', 'https://example.com/')
) v (col, val);
select is(pg_temp.page_values(1), 0, '断った書き込みのあとも、ページの情報は空のままである');
select ok(
  not pg_temp.page_write_is_rejected(2, col, val),
  '役割が外れていない生産者のページの情報は、書き込める(' || col || ')'
)
from (values ('offerings', '卵'), ('website_url', 'https://example.com/a')) v (col, val);
select lives_ok(
  $$update public.producer_pages set updated_at = now(), shop_address = null where producer_id = pg_temp.producer(1)$$,
  '役割が外れた生産者のページの情報でも、内容を入れない書き込みは通す'
);

-- 役割が外れた生産者の紹介の記事。
select throws_ok(
  $$insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body)
    values (pg_temp.producer(1), 1, pg_temp.photo(1, 3), '記事', '本文')$$,
  'P0001', 'producer_role_removed', '役割が外れた生産者の記事は、足せない'
);
select throws_ok(
  $$update public.producer_page_articles set producer_id = pg_temp.producer(1), photo_path = pg_temp.photo(1, 3)
    where producer_id = pg_temp.producer(2) and sort_order = 2$$,
  'P0001', 'producer_role_removed', 'ほかの生産者の記事を、役割が外れた生産者の記事に書き換えられない'
);
select is(pg_temp.articles(1), 0, '断った書き込みのあとも、役割が外れた生産者の記事はない');
select lives_ok(
  $$update public.producer_page_articles set heading = '変えた' where producer_id = pg_temp.producer(2) and sort_order = 2$$,
  '役割が外れていない生産者の記事は、書き込める'
);

-- 役割が外れた生産者の、公開の情報。表示名は入れられず、表記は書ける。
select throws_ok(
  $$update public.producer_profiles set display_name = '戻した店' where producer_id = pg_temp.producer(1)$$,
  'P0001', 'producer_role_removed', '役割が外れた生産者の表示名は、入れられない'
);
select lives_ok(
  $$update public.producer_profiles set phone = '0122222222' where producer_id = pg_temp.producer(1)$$,
  '役割が外れた生産者の表記は、書ける(残す期間を過ぎたときに削除するため。NFR-006)'
);
select lives_ok(
  $$update public.producer_profiles set display_name = '変えた店' where producer_id = pg_temp.producer(2)$$,
  '役割が外れていない生産者の表示名は、入れられる'
);

-- 役割が外れた生産者の、定休日と臨時の休み。
select throws_ok(
  $$update public.producer_profiles set closed_weekdays = '{3}' where producer_id = pg_temp.producer(1)$$,
  'P0001', 'producer_role_removed', '役割が外れた生産者の定休日は、入れられない'
);
select throws_ok(
  $$insert into public.producer_temporary_closed_dates (producer_id, closed_on) values (pg_temp.producer(1), '2027-05-01')$$,
  'P0001', 'producer_role_removed', '役割が外れた生産者の臨時の休みは、足せない'
);
select throws_ok(
  $$update public.producer_temporary_closed_dates set producer_id = pg_temp.producer(1) where producer_id = pg_temp.producer(2)$$,
  'P0001', 'producer_role_removed', 'ほかの生産者の臨時の休みを、役割が外れた生産者のものに書き換えられない'
);
select is(pg_temp.closures(1), 0, '断った書き込みのあとも、役割が外れた生産者の定休日と臨時の休みはない');

-- 役割が外れた生産者は、書き込みの関数でも書き込めない。
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000011", "session_id": "10000000-0000-0000-0000-000000000011", "role": "authenticated", "aal": "aal2"}';
select is(public.producer_save_page_content('店', '卵', '紹介', pg_temp.photo(1, 1)), 'not_producer', '役割が外れた生産者は、ページの情報を保存できない');
select is(public.producer_save_shop('見本町'), 'not_producer', '役割が外れた生産者は、店の情報を保存できない');
select is(public.producer_create_page_article(pg_temp.photo(1, 3), '記事', '本文'), 'not_producer', '役割が外れた生産者は、記事を登録できない');
reset role;

-- 管理者が公開停止にしたページ(P3)。公開停止にした日時と、公開停止の記録は、役割が外れても削除しない(FR-307)。
select is((pg_temp.hide(3, '苦情があったため')).status, 'hidden', '用意: P3 のページを公開停止にする');
update public.producers set removed_at = now() where id = pg_temp.producer(3);
select is(pg_temp.page_values(3) + pg_temp.articles(3), 0, '公開停止のページも、役割が外れると、ページの情報と記事を削除する');
select ok(
  (select hidden_at is not null from public.producer_pages where producer_id = pg_temp.producer(3)),
  '管理者が公開停止にした日時は、役割が外れても削除しない'
);
select results_eq(
  $$select action, reason, changed_by_admin_id from public.producer_page_hide_records where producer_id = pg_temp.producer(3)$$,
  $$values ('hidden'::text, '苦情があったため'::text, '00000000-0000-0000-0000-0000000000a2'::uuid)$$,
  '公開停止の記録は、役割が外れても削除しない(FR-307)'
);
set local role service_role;
select is(
  (select count(*)::integer from public.producer_list_hidden_page_photos(100)),
  0, '役割が外れた生産者のページには、置き換える画像がない'
);
reset role;
select is(pg_temp.unused_photos(3), 4, '公開停止のまま役割が外れた生産者の画像も、1日1回の処理が削除する(OPS-043)');
select is((pg_temp.hide(1, '理由')).status, 'removed', '役割が外れた生産者のページは、公開停止にしない(TRN-065)');
select is((pg_temp.unhide(3, '退会のため')).status, 'unhidden', '公開停止のまま役割が外れたページの公開停止は、解除できる(FR-305)');
select is(
  (select hidden_at from public.producer_pages where producer_id = pg_temp.producer(3)), null,
  '解除すると、公開停止にした日時が消える'
);
select is(
  (select count(*)::integer from public.producer_page_hide_records where producer_id = pg_temp.producer(3)),
  2, '解除したことも記録し、公開停止にした記録は残る(FR-307)'
);
select ok(not private.producer_page_is_public(pg_temp.producer(3)), '役割が外れた生産者のページは、解除しても公開に戻らない(FR-305)');

-- 生産者の行を消すと、ページの情報の行と記事も消える(残す期間を過ぎたとき。NFR-006)。
delete from public.producers where id = pg_temp.producer(4);
select is(
  (select count(*)::integer from public.producer_temporary_closed_dates where producer_id = pg_temp.producer(4)),
  0, '生産者の行を消すと、臨時の休みも消える'
);
select is(
  (select count(*)::integer from public.producer_pages where producer_id = pg_temp.producer(4)) + pg_temp.articles(4),
  0, '生産者の行を消すと、ページの情報の行と記事も消える'
);

select * from finish();
rollback;
