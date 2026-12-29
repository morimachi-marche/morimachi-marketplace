-- 公開停止の解除を、管理者が画面で見た公開停止だけに限る(Issue #490。FR-203、FR-304。TRN-048、TRN-066)。
-- これまでの解除の関数は、商品(生産者)の id だけを受け取り、公開停止かどうかだけを見ていた。管理者が解除のページを
-- 開いている間に、ほかの管理者が解除し、別の理由でもう一度公開停止にすると、画面に示していない2回目の公開停止を
-- 解除できた。表示が修正されたかを管理者が確認してから戻す(FR-203)ために、解除の関数は、画面が示していた
-- 「公開停止にした」記録の id を受け取り、それが今の公開停止の記録でないときは、解除しない。
-- 商品(ENT-012)と、生産者のページ(ENT-037)で、同じ作りにする。

-- 解除した記録に、どの「公開停止にした」記録を解除したかを残す。「公開停止にした」記録では、空である。
-- 今の公開停止の記録は、まだ解除されていない(どの解除の記録からも指されていない)「公開停止にした」記録である。
-- 日時の順で決めないのは、日時が、操作の始まった時刻で、操作の終わった順と入れ替わることがあるためである。
-- 1つの「公開停止にした」記録を、2回は解除できない(下の一意の索引)。
alter table public.product_hide_records
  add column hidden_record_id uuid references public.product_hide_records (id);

-- これまでの記録は、商品ごとに、n 回目の「公開停止にした」記録と、n 回目の解除の記録を組にする
-- (公開停止と解除は、商品の行を押さえて、交互にしか行えないため)。
with numbered as (
  select
    id, product_id, action,
    row_number() over (partition by product_id, action order by changed_at, id) as n
  from public.product_hide_records
)
update public.product_hide_records r
set hidden_record_id = h.id
from numbered u
join numbered h on h.product_id = u.product_id and h.action = 'hidden' and h.n = u.n
where u.action = 'unhidden'
  and r.id = u.id;

alter table public.product_hide_records
  add constraint product_hide_records_hidden_record_action_check
    check ((action = 'unhidden') = (hidden_record_id is not null));

create unique index product_hide_records_hidden_record_key
  on public.product_hide_records (hidden_record_id);

alter table public.producer_page_hide_records
  add column hidden_record_id uuid references public.producer_page_hide_records (id);

with numbered as (
  select
    id, producer_id, action,
    row_number() over (partition by producer_id, action order by changed_at, id) as n
  from public.producer_page_hide_records
)
update public.producer_page_hide_records r
set hidden_record_id = h.id
from numbered u
join numbered h on h.producer_id = u.producer_id and h.action = 'hidden' and h.n = u.n
where u.action = 'unhidden'
  and r.id = u.id;

alter table public.producer_page_hide_records
  add constraint producer_page_hide_records_hidden_record_action_check
    check ((action = 'unhidden') = (hidden_record_id is not null));

create unique index producer_page_hide_records_hidden_record_key
  on public.producer_page_hide_records (hidden_record_id);

-- 商品の、今の公開停止の記録(まだ解除されていない「公開停止にした」記録)を返す(SCR-049)。公開停止でない商品では、行を返さない。
-- 解除のページが、解除する公開停止の理由と日時を示し、その記録の id を、解除の関数に渡すために読む。
-- 管理者だけが読める。Next.js のアプリが、その人のログインの状態で呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、行を返さない。
-- 管理者だけの列を読むため、定義した者(postgres)の権限で動かす。
create function public.product_admin_get_hide(p_product_id uuid)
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
  from public.product_hide_records r
  where r.product_id = p_product_id
    and r.action = 'hidden'
    and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
    and private.account_current_admin_id() is not null;
$$;

revoke execute on function public.product_admin_get_hide(uuid) from public;
grant execute on function public.product_admin_get_hide(uuid) to authenticated;

-- 管理者が、商品の公開停止を解除する(SCR-049。FR-183、FR-184、FR-203、FR-221、FR-224)。
-- 前の定義(20261227150000_product_hides.sql)から変えるのは、次の2つである。引数が変わるため、作り直す。
-- (1) 画面が示していた「公開停止にした」記録の id(p_hide_record_id)を受け取る。商品の行を押さえたあとに、
--     その記録が、この商品の、まだ解除されていない「公開停止にした」記録であることを確かめる。違うときは、
--     何も変えず、記録も通知も作らない(hide_changed)。
-- (2) 解除の記録に、解除した「公開停止にした」記録を残す。
-- 返す値: status は unhidden(解除した)、not_hidden(公開停止でない)、hide_changed(画面が示していた公開停止は、
-- すでに解除され、今の公開停止は別のものである)、invalid_reason、not_found、rejected。
drop function public.product_admin_unhide(uuid, uuid, uuid, text);

create function public.product_admin_unhide(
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
    return row('hide_changed', '{}')::public.product_hide_result;
  end if;

  update public.products
  set hidden_at = null
  where id = p_product_id;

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
    restored_status, restored_sales_stopped, notification_id, hidden_record_id
  )
  values (
    p_product_id, v_product.producer_id, 'unhidden', p_reason, v_product.name, v_admin_id,
    v_product.status, v_product.sales_stopped, v_notification_id, p_hide_record_id
  );

  return row(
    'unhidden',
    case when v_notification_id is null then '{}'::uuid[] else array[v_notification_id] end
  )::public.product_hide_result;
end;
$$;

revoke execute on function public.product_admin_unhide(uuid, uuid, uuid, uuid, text) from public;
grant execute on function public.product_admin_unhide(uuid, uuid, uuid, uuid, text) to service_role;

-- 生産者のページの、今の公開停止の記録を返す(SCR-048)。公開停止でないページでは、行を返さない。
-- 読める人と、使い方は、上の product_admin_get_hide と同じである。
create function public.producer_admin_get_page_hide(p_producer_id uuid)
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
    and private.account_current_admin_id() is not null;
$$;

revoke execute on function public.producer_admin_get_page_hide(uuid) from public;
grant execute on function public.producer_admin_get_page_hide(uuid) to authenticated;

-- 管理者が、生産者のページの公開停止を解除する(SCR-048。FR-304〜FR-307)。
-- 前の定義(20261224210000_producer_page_publish.sql)から変えるのは、上の product_admin_unhide と同じ2つである。
-- 返す値: status は unhidden、not_hidden、hide_changed、invalid_reason、not_found、rejected。
drop function public.producer_admin_unhide_page(uuid, uuid, uuid, text);

create function public.producer_admin_unhide_page(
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
    return row('hide_changed', '{}')::public.producer_page_hide_result;
  end if;

  update public.producer_pages
  set hidden_at = null
  where producer_id = p_producer_id;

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
    hidden_record_id
  )
  values (
    p_producer_id, 'unhidden', p_reason, v_admin_id, v_missing, v_page.published_at is not null, v_notification_id,
    p_hide_record_id
  );

  return row(
    'unhidden',
    case when v_notification_id is null then '{}'::uuid[] else array[v_notification_id] end
  )::public.producer_page_hide_result;
end;
$$;

revoke execute on function public.producer_admin_unhide_page(uuid, uuid, uuid, uuid, text) from public;
grant execute on function public.producer_admin_unhide_page(uuid, uuid, uuid, uuid, text) to service_role;
