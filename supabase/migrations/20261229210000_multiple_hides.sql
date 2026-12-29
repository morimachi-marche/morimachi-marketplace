-- 商品と、生産者のページが、公開停止を同時に複数持てるようにする(Issue #492。FR-177、FR-183、FR-203、FR-300、FR-304、FR-305。TRN-048、TRN-065、TRN-066)。
-- これまでは、1つの商品(1つの生産者のページ)が持てる公開停止は1件で、理由も1つだった。公開停止の商品に別の問題が
-- 見つかっても追加できず、記録するには、一度解除して、公開停止にし直すしかなかった。その間、問題のある商品が購入者に
-- 表示され、解除は公開停止の全体に効くため、管理者が確認した問題と、解除される問題がずれた。
-- 公開停止を、問題1件ごとの記録にする。
--   - 「公開停止にした」記録(ENT-012、ENT-037)の1件が、公開停止の1件である。解除の記録から指されていないものが、
--     解除されていない公開停止である(20261229150000_unhide_shown_record.sql の hidden_record_id を、そのまま使う)。
--   - 解除されていない公開停止が1件でも残っている間は、表示しない。解除は1件ずつ行い、最後の1件を解除したときに、表示に戻る。
--   - 商品(生産者のページ)の hidden_at は、解除されていない公開停止が0件から1件になったときに入れ、0件に戻ったときに
--     空にする。表示するかどうかの条件、写真の置き換え、「公開停止のあとに生産者が編集した」の判定は、この日時を
--     使っているため、変えない。
-- 商品と、生産者のページで、同じ作りにする。

-- 記録に、その操作のあとの、解除されていない公開停止の件数を残す。
-- 通知(IF-082、IF-111)に、公開停止を追加したのか、解除したあとに公開停止が残っているのかを書くのに使う。
-- 通知を送り直しても同じ文面にするため、操作した時点の値を残す(IF-105)。
-- これまでの記録は、公開停止と解除を交互にしか行えなかったため、「公開停止にした」記録は1、解除の記録は0である。
alter table public.product_hide_records
  add column open_hides_after integer;

update public.product_hide_records
set open_hides_after = case action when 'hidden' then 1 else 0 end;

alter table public.product_hide_records
  alter column open_hides_after set not null,
  add constraint product_hide_records_open_hides_after_check
    check (
      (action = 'hidden' and open_hides_after >= 1)
      or (action = 'unhidden' and open_hides_after >= 0)
    );

alter table public.producer_page_hide_records
  add column open_hides_after integer;

update public.producer_page_hide_records
set open_hides_after = case action when 'hidden' then 1 else 0 end;

alter table public.producer_page_hide_records
  alter column open_hides_after set not null,
  add constraint producer_page_hide_records_open_hides_after_check
    check (
      (action = 'hidden' and open_hides_after >= 1)
      or (action = 'unhidden' and open_hides_after >= 0)
    );

-- 生産者は、自分の記録の、どの「公開停止にした」記録を解除したかを読める。生産者の画面(SCR-037、SCR-038、SCR-039)に、
-- 解除されていない公開停止の理由を、すべて示すためである(FR-180、FR-302)。操作した管理者は、これまでどおり読ませない。
grant select (hidden_record_id) on public.product_hide_records to authenticated;
grant select (hidden_record_id) on public.producer_page_hide_records to authenticated;

-- 管理者が、商品を公開停止にする。公開停止の商品には、別の理由の公開停止を追加する(SCR-049。FR-177、FR-178、FR-180、FR-184)。
-- 前の定義(20261227150000_product_hides.sql)から変えるのは、次の3つである。
-- (1) すでに公開停止の商品でも、断らない。生産者の役割が外れていないことは、追加するときも求める。
--     公開した商品であることは、最初の公開停止のときだけ求める。公開停止の間に、生産者が非公開にした商品にも、追加できる。
--     最後の1件を解除したあとは、生産者が自分で公開に戻せるため、追加できないと、別の問題が、記録も通知もないまま残るためである。
-- (2) 解除されていない公開停止に、同じ理由のものがあるときは、何も変えず、記録も通知も作らない(duplicate_reason)。
--     続けて2回呼ばれても、記録と通知は1件だけになる。
-- (3) 公開停止にした日時(hidden_at)を入れるのは、解除されていない公開停止がなかったときだけである。追加のときは変えない
--     (公開されていたことがある写真を、この日時で見分けるため)。
-- 返す値: status は hidden(公開停止にした)、hide_added(公開停止の商品に、公開停止を追加した)、
-- duplicate_reason(同じ理由の、解除されていない公開停止がある)、invalid_reason、not_found、not_published、removed、rejected。
create or replace function public.product_admin_hide(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_product_id uuid,
  p_reason text
)
returns public.product_hide_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_product public.products%rowtype;
  v_open integer;
  v_notification_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return row('rejected', '{}')::public.product_hide_result;
  end if;

  if not private.product_hide_reason_is_valid(p_reason) then
    return row('invalid_reason', '{}')::public.product_hide_result;
  end if;

  select * into v_product
  from public.products
  where id = p_product_id
  for update;
  if not found then
    return row('not_found', '{}')::public.product_hide_result;
  end if;

  select count(*) into v_open
  from public.product_hide_records r
  where r.product_id = p_product_id
    and r.action = 'hidden'
    and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id);

  if v_open = 0 and v_product.status <> 'published' then
    return row('not_published', '{}')::public.product_hide_result;
  end if;

  if exists (select 1 from public.producers where id = v_product.producer_id and removed_at is not null) then
    return row('removed', '{}')::public.product_hide_result;
  end if;

  if exists (
    select 1
    from public.product_hide_records r
    where r.product_id = p_product_id
      and r.action = 'hidden'
      and r.reason = p_reason
      and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
  ) then
    return row('duplicate_reason', '{}')::public.product_hide_result;
  end if;

  if v_open = 0 then
    update public.products
    set hidden_at = now()
    where id = p_product_id;
  end if;

  v_notification_id := gen_random_uuid();
  insert into public.sent_notifications (id, kind, recipient_producer_id)
  values (v_notification_id, 'product_hidden', v_product.producer_id);

  insert into public.product_hide_records (
    product_id, producer_id, action, reason, product_name, changed_by_admin_id, notification_id, open_hides_after
  )
  values (
    p_product_id, v_product.producer_id, 'hidden', p_reason, v_product.name, v_admin_id, v_notification_id, v_open + 1
  );

  return row(
    case when v_open = 0 then 'hidden' else 'hide_added' end,
    array[v_notification_id]
  )::public.product_hide_result;
end;
$$;

-- 管理者が、商品の公開停止を1件、解除する(SCR-049。FR-183、FR-184、FR-203、FR-221、FR-224)。
-- 前の定義(20261229150000_unhide_shown_record.sql)から変えるのは、次の2つである。
-- (1) 解除するのは、渡された「公開停止にした」記録の1件だけである。ほかの公開停止は残る。その記録が、この商品の、
--     解除されていない公開停止でないときは、何も変えず、記録も通知も作らない(already_unhidden)。2人の管理者が、
--     同じ1件を同時に解除しても、商品の行を押さえて順に動くため、解除の記録と通知は1件だけになる。
-- (2) 公開停止にした日時(hidden_at)を空にするのは、解除されていない公開停止が、ほかに残っていないときだけである。
--     残っている間、商品は表示に戻らない。
-- 返す値: status は unhidden(解除し、解除されていない公開停止がなくなった)、unhidden_one(解除したが、ほかの公開停止が残っている)、
-- not_hidden(公開停止でない)、already_unhidden(その公開停止は、すでに解除されている)、invalid_reason、not_found、rejected。
create or replace function public.product_admin_unhide(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_product_id uuid,
  p_hide_record_id uuid,
  p_reason text
)
returns public.product_hide_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_product public.products%rowtype;
  v_remaining integer;
  v_removed boolean;
  v_notification_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return row('rejected', '{}')::public.product_hide_result;
  end if;

  if not private.product_hide_reason_is_valid(p_reason) then
    return row('invalid_reason', '{}')::public.product_hide_result;
  end if;

  select * into v_product
  from public.products
  where id = p_product_id
  for update;
  if not found then
    return row('not_found', '{}')::public.product_hide_result;
  end if;

  if v_product.hidden_at is null then
    return row('not_hidden', '{}')::public.product_hide_result;
  end if;

  if not exists (
    select 1
    from public.product_hide_records r
    where r.id = p_hide_record_id
      and r.product_id = p_product_id
      and r.action = 'hidden'
      and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
  ) then
    return row('already_unhidden', '{}')::public.product_hide_result;
  end if;

  select count(*) into v_remaining
  from public.product_hide_records r
  where r.product_id = p_product_id
    and r.action = 'hidden'
    and r.id <> p_hide_record_id
    and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id);

  if v_remaining = 0 then
    update public.products
    set hidden_at = null
    where id = p_product_id;
  end if;

  select removed_at is not null into v_removed
  from public.producers
  where id = v_product.producer_id;

  if not v_removed then
    v_notification_id := gen_random_uuid();
    insert into public.sent_notifications (id, kind, recipient_producer_id)
    values (v_notification_id, 'product_unhidden', v_product.producer_id);
  end if;

  insert into public.product_hide_records (
    product_id, producer_id, action, reason, product_name, changed_by_admin_id,
    restored_status, restored_sales_stopped, notification_id, hidden_record_id, open_hides_after
  )
  values (
    p_product_id, v_product.producer_id, 'unhidden', p_reason, v_product.name, v_admin_id,
    v_product.status, v_product.sales_stopped, v_notification_id, p_hide_record_id, v_remaining
  );

  return row(
    case when v_remaining = 0 then 'unhidden' else 'unhidden_one' end,
    case when v_notification_id is null then '{}'::uuid[] else array[v_notification_id] end
  )::public.product_hide_result;
end;
$$;

-- 商品の、解除されていない公開停止を、公開停止にした順に返す(SCR-049)。公開停止でない商品では、行を返さない。
-- 商品の詳細と解除のページが、1件ごとの日時と理由を示し、解除する記録の id を、解除の関数に渡すために読む。
-- 「商品管理」のページは、公開停止にしている商品の id をまとめて渡し、商品ごとの理由を、すべて示す(FR-348)。
-- 1件だけを返す前の関数(product_admin_get_hide)は、なくす。
-- 管理者だけが読める。Next.js のアプリが、その人のログインの状態で呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、行を返さない。
-- 管理者だけの列を読むため、定義した者(postgres)の権限で動かす。
drop function public.product_admin_get_hide(uuid);

create function public.product_admin_list_open_hides(p_product_ids uuid[])
returns table (
  product_id uuid,
  id uuid,
  reason text,
  changed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.product_id, r.id, r.reason, r.changed_at
  from public.product_hide_records r
  where r.product_id = any (p_product_ids)
    and r.action = 'hidden'
    and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
    and private.account_current_admin_id() is not null
  order by r.product_id, r.changed_at, r.id;
$$;

revoke execute on function public.product_admin_list_open_hides(uuid[]) from public;
grant execute on function public.product_admin_list_open_hides(uuid[]) to authenticated;

-- 商品の公開停止の記録(ENT-012)を、新しい順に返す(SCR-049、SCR-007。FR-184)。
-- 前の定義から変えるのは、記録の id と、解除の記録が指す「公開停止にした」記録の id を返すことだけである。
-- 画面で、解除の記録を、その公開停止の記録と一緒に示すためである。返す列が変わるため、作り直す。
drop function public.product_admin_list_hide_records(uuid);

create function public.product_admin_list_hide_records(p_product_id uuid)
returns table (
  id uuid,
  hidden_record_id uuid,
  changed_at timestamptz,
  action text,
  reason text,
  changed_by_email text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.hidden_record_id, r.changed_at, r.action, r.reason, u.email::text
  from public.product_hide_records r
  join public.admins a on a.id = r.changed_by_admin_id
  left join auth.users u on u.id = a.auth_user_id
  where r.product_id = p_product_id
    and private.account_current_admin_id() is not null
  order by r.changed_at desc, r.id;
$$;

revoke execute on function public.product_admin_list_hide_records(uuid) from public;
grant execute on function public.product_admin_list_hide_records(uuid) to authenticated;

-- 管理者が、商品をさがす(SCR-049)。前の定義(20261227150000_product_hides.sql)から変えるのは、公開停止の理由(hidden_reason)を
-- 返さないことだけである。理由は、商品ごとに1つとは限らなくなったため、上の product_admin_list_open_hides で読む。
-- 返す列が変わるため、作り直す。
drop function public.product_admin_list(boolean, uuid, text, integer, integer);

create function public.product_admin_list(
  p_only_hidden boolean,
  p_producer_id uuid,
  p_keyword text,
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  producer_id uuid,
  producer_name text,
  producer_removed boolean,
  name text,
  photo_path text,
  status text,
  sales_stopped boolean,
  stock integer,
  hidden_at timestamptz,
  edited_at timestamptz,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with terms as (
    select case when nullif(btrim(coalesce(p_keyword, '')), '') is null then null else private.search_terms(p_keyword) end
      as value,
      nullif(btrim(coalesce(p_keyword, '')), '') is not null as given
  )
  select
    p.id, p.producer_id, coalesce(pp.display_name, pp.seller_name), pr.removed_at is not null,
    p.name, p.photo_paths[1], p.status, p.sales_stopped, p.stock, p.hidden_at,
    case when p.hidden_at is not null and p.updated_at > p.hidden_at then p.updated_at end,
    count(*) over ()
  from public.products p
  join public.producers pr on pr.id = p.producer_id
  left join public.producer_profiles pp on pp.producer_id = p.producer_id
  cross join terms t
  where private.account_current_admin_id() is not null
    and (p.hidden_at is not null or (p.status = 'published' and not coalesce(p_only_hidden, false)))
    and (p_producer_id is null or p.producer_id = p_producer_id)
    and (not t.given or t.value is not null)
    and (
      t.value is null
      or not exists (
        select 1
        from unnest(t.value) as k (term)
        where not private.search_text_contains(p.name, k.term)
      )
    )
  order by
    case when coalesce(p_only_hidden, false) then p.hidden_at end desc nulls last,
    p.published_at desc nulls last,
    p.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke execute on function public.product_admin_list(boolean, uuid, text, integer, integer) from public;
revoke execute on function public.product_admin_list(boolean, uuid, text, integer, integer) from public;
grant execute on function public.product_admin_list(boolean, uuid, text, integer, integer) to authenticated;

-- 管理者が、生産者のページを公開停止にする。公開停止のページには、別の理由の公開停止を追加する(SCR-048。FR-300〜FR-302、FR-307)。
-- 前の定義(20261223150000_producer_page_hides.sql)から変えるのは、上の product_admin_hide と同じ3つである。
-- 返す値: status は hidden、hide_added、duplicate_reason、invalid_reason、not_found、removed、rejected。
create or replace function public.producer_admin_hide_page(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_producer_id uuid,
  p_reason text
)
returns public.producer_page_hide_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_open integer;
  v_notification_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return row('rejected', '{}')::public.producer_page_hide_result;
  end if;

  if not private.producer_page_hide_reason_is_valid(p_reason) then
    return row('invalid_reason', '{}')::public.producer_page_hide_result;
  end if;

  perform 1
  from public.producer_pages
  where producer_id = p_producer_id
  for update;
  if not found then
    return row('not_found', '{}')::public.producer_page_hide_result;
  end if;

  if exists (select 1 from public.producers where id = p_producer_id and removed_at is not null) then
    return row('removed', '{}')::public.producer_page_hide_result;
  end if;

  if exists (
    select 1
    from public.producer_page_hide_records r
    where r.producer_id = p_producer_id
      and r.action = 'hidden'
      and r.reason = p_reason
      and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)
  ) then
    return row('duplicate_reason', '{}')::public.producer_page_hide_result;
  end if;

  select count(*) into v_open
  from public.producer_page_hide_records r
  where r.producer_id = p_producer_id
    and r.action = 'hidden'
    and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id);

  if v_open = 0 then
    update public.producer_pages
    set hidden_at = now()
    where producer_id = p_producer_id;
  end if;

  v_notification_id := gen_random_uuid();
  insert into public.sent_notifications (id, kind, recipient_producer_id)
  values (v_notification_id, 'producer_page_hidden', p_producer_id);

  insert into public.producer_page_hide_records (
    producer_id, action, reason, changed_by_admin_id, notification_id, open_hides_after
  )
  values (p_producer_id, 'hidden', p_reason, v_admin_id, v_notification_id, v_open + 1);

  return row(
    case when v_open = 0 then 'hidden' else 'hide_added' end,
    array[v_notification_id]
  )::public.producer_page_hide_result;
end;
$$;

-- 管理者が、生産者のページの公開停止を1件、解除する(SCR-048。FR-304〜FR-307)。
-- 前の定義(20261229150000_unhide_shown_record.sql)から変えるのは、上の product_admin_unhide と同じ2つである。
-- 返す値: status は unhidden、unhidden_one、not_hidden、already_unhidden、invalid_reason、not_found、rejected。
create or replace function public.producer_admin_unhide_page(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_producer_id uuid,
  p_hide_record_id uuid,
  p_reason text
)
returns public.producer_page_hide_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_page public.producer_pages%rowtype;
  v_remaining integer;
  v_removed boolean;
  v_display_name text;
  v_missing text[];
  v_notification_id uuid;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return row('rejected', '{}')::public.producer_page_hide_result;
  end if;

  if not private.producer_page_hide_reason_is_valid(p_reason) then
    return row('invalid_reason', '{}')::public.producer_page_hide_result;
  end if;

  select * into v_page
  from public.producer_pages
  where producer_id = p_producer_id
  for update;
  if not found then
    return row('not_found', '{}')::public.producer_page_hide_result;
  end if;

  if v_page.hidden_at is null then
    return row('not_hidden', '{}')::public.producer_page_hide_result;
  end if;

  if not exists (
    select 1
    from public.producer_page_hide_records r
    where r.id = p_hide_record_id
      and r.producer_id = p_producer_id
      and r.action = 'hidden'
      and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)
  ) then
    return row('already_unhidden', '{}')::public.producer_page_hide_result;
  end if;

  select count(*) into v_remaining
  from public.producer_page_hide_records r
  where r.producer_id = p_producer_id
    and r.action = 'hidden'
    and r.id <> p_hide_record_id
    and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id);

  if v_remaining = 0 then
    update public.producer_pages
    set hidden_at = null
    where producer_id = p_producer_id;
  end if;

  select removed_at is not null into v_removed
  from public.producers
  where id = p_producer_id;

  select display_name into v_display_name
  from public.producer_profiles
  where producer_id = p_producer_id;

  -- 並びは、生産者の情報の画面(SCR-039)の欄の順である。
  v_missing := array_remove(array[
    case when v_display_name is null then 'display_name' end,
    case when v_page.offerings is null then 'offerings' end,
    case when v_page.cover_photo_path is null then 'cover_photo' end,
    case when v_page.profile_photo_path is null then 'profile_photo' end,
    case when v_page.introduction is null then 'introduction' end
  ], null);

  if not v_removed then
    v_notification_id := gen_random_uuid();
    insert into public.sent_notifications (id, kind, recipient_producer_id)
    values (v_notification_id, 'producer_page_unhidden', p_producer_id);
  end if;

  insert into public.producer_page_hide_records (
    producer_id, action, reason, changed_by_admin_id, missing_fields, page_published, notification_id,
    hidden_record_id, open_hides_after
  )
  values (
    p_producer_id, 'unhidden', p_reason, v_admin_id, v_missing, v_page.published_at is not null, v_notification_id,
    p_hide_record_id, v_remaining
  );

  return row(
    case when v_remaining = 0 then 'unhidden' else 'unhidden_one' end,
    case when v_notification_id is null then '{}'::uuid[] else array[v_notification_id] end
  )::public.producer_page_hide_result;
end;
$$;

-- 生産者のページの、解除されていない公開停止を、公開停止にした順に返す(SCR-048)。公開停止でないページでは、行を返さない。
-- 読める人と、使い方は、上の product_admin_list_open_hides と同じである。1件だけを返す前の関数(producer_admin_get_page_hide)は、なくす。
drop function public.producer_admin_get_page_hide(uuid);

create function public.producer_admin_list_open_page_hides(p_producer_id uuid)
returns table (
  id uuid,
  reason text,
  changed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.reason, r.changed_at
  from public.producer_page_hide_records r
  where r.producer_id = p_producer_id
    and r.action = 'hidden'
    and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)
    and private.account_current_admin_id() is not null
  order by r.changed_at, r.id;
$$;

revoke execute on function public.producer_admin_list_open_page_hides(uuid) from public;
grant execute on function public.producer_admin_list_open_page_hides(uuid) to authenticated;

-- 生産者のページの公開停止の記録(ENT-037)を、新しい順に返す(SCR-048、SCR-007。FR-307)。
-- 前の定義から変えるのは、記録の id と、解除の記録が指す「公開停止にした」記録の id を返すことだけである。返す列が変わるため、作り直す。
drop function public.producer_list_page_hide_records(uuid);

create function public.producer_list_page_hide_records(p_producer_id uuid)
returns table (
  id uuid,
  hidden_record_id uuid,
  changed_at timestamptz,
  action text,
  reason text,
  changed_by_email text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.hidden_record_id, r.changed_at, r.action, r.reason, u.email::text
  from public.producer_page_hide_records r
  join public.admins a on a.id = r.changed_by_admin_id
  left join auth.users u on u.id = a.auth_user_id
  where r.producer_id = p_producer_id
    and private.account_current_admin_id() is not null
  order by r.changed_at desc, r.id;
$$;

revoke execute on function public.producer_list_page_hide_records(uuid) from public;
grant execute on function public.producer_list_page_hide_records(uuid) to authenticated;
