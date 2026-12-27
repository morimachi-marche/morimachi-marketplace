-- 管理者が、商品を非公開にし、非公開を解く(Issue #464。FR-177〜FR-184、FR-203、FR-221、FR-224)。
-- 商品の表示に問題があるとき(食品のアレルギーの表示の誤りなど)に、管理者がその商品だけを止める手段である。
-- 生産者の都合で商品を下げる操作(販売を止める、保管中に移す)とは別の、管理者の措置である。すでにある注文は変えない(FR-182)。
-- データを持つのは「商品と送料」である(SYS-035)。作りは、生産者のページの非公開(20261223150000_producer_page_hides.sql)にそろえる。

-- 管理者が非公開にした日時(FR-177)。空なら、非公開にしていない。商品の状態(下書き、公開、保管中)とは別に持つ。
-- 非公開の間に生産者が変えた内容、販売を止めたか、保管したかを、非公開を解いたあとも、変えたあとのままにするためである(FR-183)。
-- 書き込みは、下の2つの関数だけが行う。生産者は、自分では解けない(FR-203)。
alter table public.products
  add column hidden_at timestamptz;

-- 管理者の画面の「非公開にしている商品」の一覧に使う。
create index products_hidden_at_idx on public.products (hidden_at desc) where hidden_at is not null;

-- 公開した商品を、だれでも読める行ごとの決まりに、管理者が非公開にしていないことを足す(FR-178)。
-- 非公開の商品の行は、その生産者(products_select_own)と、管理者(下の関数)だけが読める。
drop policy products_select_public on public.products;

create policy products_select_public on public.products
  for select
  to anon, authenticated
  using (status = 'published' and hidden_at is null and private.producer_is_active(producer_id));

-- 一覧の中身の関数に、管理者が非公開にしていないことを足す(FR-178)。ほかの条件と並ぶ順は、前(20261225090000_home_sections.sql)と同じである。
-- 商品の一覧、検索、生産者のページ、トップページのセクションと「新しい商品」は、どれもこの関数で読むため、ここだけを直す。
create or replace function private.product_list_public_matching(
  p_producer_id uuid,
  p_only_available boolean,
  p_exclude_product_id uuid,
  p_terms text[],
  p_ids uuid[],
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  producer_id uuid,
  name text,
  price integer,
  stock integer,
  unit_label text,
  photo_path text,
  fulfillment_method text,
  shipping_fee_type text,
  flat_shipping_fee integer,
  regional_size smallint,
  regional_cool boolean,
  sales_stopped boolean,
  producer_accepts_orders boolean,
  published_at timestamptz,
  total_count bigint
)
language sql
stable
set search_path = ''
as $$
  with listed as (
    select p.*, public.producer_accepts_orders(p.producer_id) as accepts
    from public.products p
    where p.status = 'published'
      and p.hidden_at is null
      and private.producer_is_active(p.producer_id)
      and (p_producer_id is null or p.producer_id = p_producer_id)
      and (p_exclude_product_id is null or p.id <> p_exclude_product_id)
      and (p_ids is null or p.id = any (p_ids))
      and (
        p_terms is null
        or not exists (
          select 1
          from unnest(p_terms) as t (term)
          where not (
            private.search_text_contains(p.name, t.term)
            or private.search_text_contains(p.description, t.term)
          )
        )
      )
  ),
  marked as (
    select l.*, (l.accepts and not l.sales_stopped and l.stock > 0) as available
    from listed l
  )
  select
    m.id, m.producer_id, m.name, m.price, m.stock, m.unit_label, m.photo_paths[1], m.fulfillment_method,
    m.shipping_fee_type, m.flat_shipping_fee, m.regional_size, m.regional_cool, m.sales_stopped, m.accepts,
    m.published_at, count(*) over ()
  from marked m
  where m.available or not coalesce(p_only_available, false)
  order by m.available desc, m.published_at desc, m.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

-- 商品の非公開の記録(ENT-012。FR-184)。非公開にしたことと、非公開を解いたことの、1回ごと。
-- 操作した管理者は、メールアドレスではなく、管理者(ENT-025)の1件を指す(AUTH-036)。
-- 理由は、この表にだけ置く。読めるのは、その商品の生産者と管理者だけである。
-- 理由の長さは、Next.js のアプリの確かめ(src/modules/product/product-hide.ts)と同じにする(SYS-017)。
-- product_name は、操作したときの商品の名前である。通知(IF-082)を送り直しても同じ文面にするため、記録に残す(IF-105)。
-- restored_status と restored_sales_stopped は、非公開を解いたときの、商品の状態(公開か、保管中か)と、販売を止めていたかである。
-- 非公開の間に生産者が保管した商品と、販売を止めた商品は、解いても購入者には買えないため、通知に、そのことを書くのに使う。
-- notification_id は、この記録で送った通知(ENT-023)である。役割が外れた生産者の商品の非公開を解いたときは、
-- 通知しないため、空である(FR-224)。
-- 書き込みは、下の2つの関数だけが行う。
create table public.product_hide_records (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  producer_id uuid not null references public.producers (id),
  action text not null
    constraint product_hide_records_action_check check (action in ('hidden', 'unhidden')),
  reason text not null
    constraint product_hide_records_reason_check
      check (btrim(reason) = reason and char_length(reason) between 1 and 500 and reason !~ '\r'),
  product_name text not null,
  changed_by_admin_id uuid not null references public.admins (id),
  restored_status text
    constraint product_hide_records_restored_status_check check (restored_status in ('published', 'archived')),
  restored_sales_stopped boolean,
  notification_id uuid
    constraint product_hide_records_notification_id_key unique
    references public.sent_notifications (id),
  changed_at timestamptz not null default now(),
  constraint product_hide_records_restored_action_check
    check (
      (action = 'unhidden') = (restored_status is not null)
      and (action = 'unhidden') = (restored_sales_stopped is not null)
    ),
  constraint product_hide_records_hidden_notification_check
    check (action <> 'hidden' or notification_id is not null)
);

create index product_hide_records_product_idx
  on public.product_hide_records (product_id, changed_at desc);

create index product_hide_records_producer_idx
  on public.product_hide_records (producer_id);

alter table public.product_hide_records enable row level security;
grant select on public.product_hide_records to service_role;

-- 生産者は、自分の商品の記録の、理由と日時を読める(SCR-037、SCR-038 に、非公開であることと理由を示すため)。
-- 操作した管理者は、生産者に読ませない(列ごとの権限)。管理者は、下の関数で読む。
grant select (id, product_id, producer_id, action, reason, changed_at) on public.product_hide_records to authenticated;

create policy product_hide_records_select_own on public.product_hide_records
  for select
  to authenticated
  using (producer_id = (select private.producer_current_producer_id()));

-- 送った通知(ENT-023)に、商品の非公開と、解いた通知(IF-082)を足す。宛先は、生産者である。
-- 中身(商品の名前、理由)は、通知の id で、上の記録から読む。
alter table public.sent_notifications
  drop constraint sent_notifications_kind_check,
  add constraint sent_notifications_kind_check
    check (kind in (
      'registration_confirmation', 'already_registered', 'password_reset', 'member_registration_refused',
      'second_factor_enrollment', 'second_factor_registered', 'second_factor_removed', 'producer_invitation',
      'producer_stripe_requirements', 'second_factor_all_removed', 'producer_page_hidden', 'producer_page_unhidden',
      'product_hidden', 'product_unhidden'
    )),
  drop constraint sent_notifications_kind_recipient_check,
  add constraint sent_notifications_kind_recipient_check check (
    (kind in ('registration_confirmation', 'password_reset', 'second_factor_enrollment', 'producer_invitation')
      and recipient_link_id is not null)
    or (kind = 'already_registered' and recipient_member_id is not null)
    or (kind = 'member_registration_refused' and recipient_admin_id is not null)
    or (kind in ('second_factor_registered', 'second_factor_removed', 'second_factor_all_removed')
      and (recipient_member_id is not null or recipient_admin_id is not null))
    or (kind in (
        'producer_stripe_requirements', 'producer_page_hidden', 'producer_page_unhidden',
        'product_hidden', 'product_unhidden'
      )
      and recipient_producer_id is not null)
  );

-- 非公開にする関数と、解く関数が返す値。notification_ids は、記録した通知の id である(ないときは空の並び)。
create type public.product_hide_result as (
  status text,
  notification_ids uuid[]
);

-- 理由の形を確かめる。前後に空白がなく、1〜500文字で、CR を含まない(表の決まりと同じ)。
create function private.product_hide_reason_is_valid(p_reason text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_reason is not null
    and btrim(p_reason) = p_reason
    and char_length(p_reason) between 1 and 500
    and p_reason !~ '\r';
$$;

revoke execute on function private.product_hide_reason_is_valid(text) from public;

-- 管理者が、商品を非公開にする(SCR-049。FR-177、FR-178、FR-180、FR-184)。
-- Next.js のアプリが、リクエストごとの検証(AUTH-030)のあと、シークレットキーで呼ぶ(AUTH-041)。
-- 状態の変更、記録(ENT-012)、通知(IF-082)を、この関数1つで書く(SYS-022)。片方だけが書かれると、
-- 非公開なのに記録がない、理由が生産者に届かない、という状態になるためである。
-- (1) この画面が、ログインを終えた、外されていない管理者であることを確かめる(生産者の招待と同じ関数
--     producer_lock_signed_in_admin を使う)。オーナーとスタッフの両方を通す(FR-177 は「管理者」)。
-- (2) 理由の形を確かめる(FR-177)。
-- (3) 商品の行を押さえる。生産者の保存、公開、販売の停止、保管と、同じ行を押さえ、同時に動いても、片方が終わるのを待たせる。
-- (4) 非公開にできるのは、公開した商品だけである。下書きと保管中の商品は、もともと購入者に見えないためである。
-- (5) 役割が外れた生産者の商品は、開けないため(FR-163)、非公開にしない。役割は、行を押さえたあとに読む。
-- (6) すでに非公開のときは、何も変えず、記録も通知も作らない。続けて2回呼ばれても、記録と通知は1件だけになる。
-- (7) 非公開にした日時を入れ、通知と記録を作る。商品のほかの値(版の番号、更新した日時を含む)は変えない。
-- 返す値: status は hidden(非公開にした)、already_hidden(すでに非公開)、invalid_reason(理由の形が違う)、
-- not_found(記録にない商品)、not_published(公開した商品でない)、removed(役割が外れた生産者の商品)、
-- rejected(この画面が、ログインを終えた管理者でない)。
-- 商品の表と、通知の表を書くため、定義した者(postgres)の権限で動かす。
create function public.product_admin_hide(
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

  if v_product.hidden_at is not null then
    return row('already_hidden', '{}')::public.product_hide_result;
  end if;

  if v_product.status <> 'published' then
    return row('not_published', '{}')::public.product_hide_result;
  end if;

  if exists (select 1 from public.producers where id = v_product.producer_id and removed_at is not null) then
    return row('removed', '{}')::public.product_hide_result;
  end if;

  update public.products
  set hidden_at = now()
  where id = p_product_id;

  v_notification_id := gen_random_uuid();
  insert into public.sent_notifications (id, kind, recipient_producer_id)
  values (v_notification_id, 'product_hidden', v_product.producer_id);

  insert into public.product_hide_records (
    product_id, producer_id, action, reason, product_name, changed_by_admin_id, notification_id
  )
  values (
    p_product_id, v_product.producer_id, 'hidden', p_reason, v_product.name, v_admin_id, v_notification_id
  );

  return row('hidden', array[v_notification_id])::public.product_hide_result;
end;
$$;

revoke execute on function public.product_admin_hide(uuid, uuid, uuid, text) from public;
grant execute on function public.product_admin_hide(uuid, uuid, uuid, text) to service_role;

-- 管理者が、商品の非公開を解く(SCR-049。FR-183、FR-184、FR-203、FR-221、FR-224)。呼び方と、(1)〜(3) は、非公開にする関数と同じである。
-- (4) 非公開でないときは、何も変えず、記録も通知も作らない。
-- (5) 非公開にした日時を空にする。生産者が非公開の間に変えた内容、販売を止めたか、保管したか、在庫は、そのままにする(FR-183)。
--     公開のままの商品は、商品の一覧と商品ページに戻る。役割が外れた生産者の商品は、解いても出ない(FR-163。一覧の条件)。
-- (6) 役割が外れていない生産者には、通知を作る。役割が外れた生産者には、通知しない(FR-224)。記録は、どちらでも作る(FR-184)。
-- 返す値: status は unhidden(解いた)、not_hidden(非公開でない)、invalid_reason、not_found、rejected。
create function public.product_admin_unhide(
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
    restored_status, restored_sales_stopped, notification_id
  )
  values (
    p_product_id, v_product.producer_id, 'unhidden', p_reason, v_product.name, v_admin_id,
    v_product.status, v_product.sales_stopped, v_notification_id
  );

  return row(
    'unhidden',
    case when v_notification_id is null then '{}'::uuid[] else array[v_notification_id] end
  )::public.product_hide_result;
end;
$$;

revoke execute on function public.product_admin_unhide(uuid, uuid, uuid, text) from public;
grant execute on function public.product_admin_unhide(uuid, uuid, uuid, text) to service_role;

-- 商品の非公開の記録(ENT-012)を、新しい順に返す(SCR-049、SCR-007。FR-184)。役割が外れた生産者の商品の記録も返す。
-- 操作した管理者のメールアドレスは、管理者の Supabase の認証のアカウントのものである。アカウントが消えているとき
-- (外したスタッフ。AUTH-035)は、空である。
-- 管理者だけが読める。Next.js のアプリが、その人のログインの状態で呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、行を返さない。
-- 記録、管理者、Supabase の認証のアカウントの表を読むため、定義した者(postgres)の権限で動かす。
create function public.product_admin_list_hide_records(p_product_id uuid)
returns table (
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
  select r.changed_at, r.action, r.reason, u.email::text
  from public.product_hide_records r
  join public.admins a on a.id = r.changed_by_admin_id
  left join auth.users u on u.id = a.auth_user_id
  where r.product_id = p_product_id
    and private.account_current_admin_id() is not null
  order by r.changed_at desc, r.id;
$$;

revoke execute on function public.product_admin_list_hide_records(uuid) from public;
grant execute on function public.product_admin_list_hide_records(uuid) to authenticated;

-- 管理者が、商品をさがす(SCR-049)。苦情を受けた商品に、すぐたどり着くための読み取りである。
-- 返すのは、公開した商品と、管理者が非公開にしている商品である。下書きと、非公開でない保管中の商品は、購入者に見えたことがないか、
-- 生産者が自分で下げたもので、管理者の措置の対象でないため、返さない。役割が外れた生産者の商品も返す(非公開のまま残った商品を解くため)。
--   p_only_hidden: true のときは、管理者が非公開にしている商品だけを、非公開にした日時の新しい順に返す。
--   p_producer_id: この生産者の商品だけにする。null のときは、すべての生産者。
--   p_keyword: 商品の名前に、この言葉をすべて含む商品だけにする(言葉の区切りと上限は、購入者の検索と同じ)。空のときは、絞り込まない。
--              上限を超える言葉のときは、何も返さない。
--   p_limit、p_offset: 読む件数(1〜100)と、読み飛ばす件数。
-- hidden_reason は、非公開の商品の、いちばん新しい「非公開にした」記録の理由である。
-- edited_at は、非公開にしたあとに、生産者が商品を変えた日時である(変えていないときは空)。生産者が表示を修正した商品を、
-- 管理者が見つけて、確認して解くために返す。
-- producer_name は、生産者の表示名で、ないときは、特定商取引法に基づく表記の氏名(名称)である。
-- 管理者だけが読める。Next.js のアプリが、その人のログインの状態で呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、行を返さない。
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
  hidden_reason text,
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
    (
      select r.reason
      from public.product_hide_records r
      where r.product_id = p.id and r.action = 'hidden' and p.hidden_at is not null
      order by r.changed_at desc, r.id
      limit 1
    ),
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
grant execute on function public.product_admin_list(boolean, uuid, text, integer, integer) to authenticated;

-- 管理者は、公開したことのある商品(公開した商品と、保管中の商品)の行を読める(SCR-049。AUTH-039)。
-- 非公開の商品の内容を、購入者と同じ表示で確かめるためである。下書きは読めない(公開したことがない商品は、管理者の措置の対象でないため)。
-- Next.js のアプリが、その人のログインの状態で読む(AUTH-040)。
create policy products_select_admin on public.products
  for select
  to authenticated
  using (status <> 'draft' and (select private.account_current_admin_id()) is not null);

-- 非公開にした商品の写真を、前の URL で読めなくする(FR-178、TRN-048、SYS-025)。
-- 写真のファイルは、公開の置き場所(product-photos)に置いてあり、上の行ごとの決まりは効かない。商品を非公開にしても、
-- 写真は、SNS で共有された URL などから読めたままになる。そのため、非公開にしたときに、Next.js のアプリが、
-- 写真を新しい名前のファイルにコピーし、下の関数で場所を書き換えてから、前のファイルを消す。
-- コピーしてから書き換え、最後に消す順にするのは、途中で失敗しても、生産者の写真を失わないためである。
-- 途中で終わったときは、5分ごとの処理(OPS-051)が、残りを置き換える。

-- 非公開の商品が指す写真のうち、非公開にした日時より前に置かれたもの(公開されていたことがある写真)を返す。
-- 置き換えたあとの写真と、非公開の間に生産者が送った写真は、置かれた日時が非公開にした日時よりあとのため、返さない。
-- p_product_id を渡すと、その商品の写真だけを返す(非公開にした直後に呼ぶ)。
-- 定期実行の処理と、非公開にする操作のあとの処理(service_role)だけが呼べる。
-- ファイルの保存の表(storage.objects)を読むため、定義した者(postgres)の権限で動かす。
create function public.product_list_hidden_photos(p_limit integer, p_product_id uuid default null)
returns table (
  product_id uuid,
  producer_id uuid,
  path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.producer_id, v.path
  from public.products p
  cross join lateral unnest(p.photo_paths) v (path)
  join storage.objects o on o.bucket_id = 'product-photos' and o.name = v.path
  where p.hidden_at is not null
    and o.created_at < p.hidden_at
    and (p_product_id is null or p.id = p_product_id)
  order by p.id, v.path
  limit greatest(p_limit, 0);
$$;

revoke execute on function public.product_list_hidden_photos(integer, uuid) from public;
grant execute on function public.product_list_hidden_photos(integer, uuid) to service_role;

-- 非公開の商品の写真の場所を、コピーした新しいファイルの場所に書き換える。写真の順は変えない。
-- 生産者が開いている更新の画面は、前の場所を持っているため、版の番号を上げ、その画面からの保存を conflict にする
-- (前の場所を書き戻させないため)。更新した日時は変えない(生産者が商品を変えた日時として、管理者の画面に示すため)。
-- (1) 商品の行を押さえる(生産者の保存、非公開にする操作と解く操作と、同じ行を押さえる)。
-- (2) 非公開でない商品は、書き換えない(置き換えの途中で、管理者が非公開を解いたとき)。
-- (3) 新しい場所が、前の場所と違い、置いたばかりのファイルがあることを確かめる。ないファイルを指させないためである。
-- (4) 新しい場所が、その生産者の id の下でないときは、表の決まりで断る。
-- 返す値: replaced(書き換えた。前のファイルは、どの商品にも使われていない)、
-- replaced_in_use(書き換えた。前のファイルは、ほかの商品が使っているため、呼んだ側は消さない。コピーした商品は、同じファイルを使う)、
-- not_used(前の場所を指す写真がない。置き換えの途中で、生産者が写真を差し替えたとき)、
-- not_hidden(非公開でない)、not_found(記録にない商品)、new_photo_missing(新しい場所にファイルがない)、invalid(新しい場所の形が違う)。
-- replaced と replaced_in_use のほかでは、呼んだ側が、コピーした新しいファイルを消す。
-- service_role だけが呼べる。商品の表を書くため、定義した者(postgres)の権限で動かす。
create function public.product_replace_hidden_photo(
  p_product_id uuid,
  p_old_path text,
  p_new_path text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hidden_at timestamptz;
  v_photo_paths text[];
begin
  select hidden_at, photo_paths into v_hidden_at, v_photo_paths
  from public.products
  where id = p_product_id
  for update;
  if not found then
    return 'not_found';
  end if;

  if v_hidden_at is null then
    return 'not_hidden';
  end if;

  if p_new_path is null
    or p_old_path is null
    or p_new_path = p_old_path
    or not private.product_new_photos_exist(array[p_new_path])
  then
    return 'new_photo_missing';
  end if;

  if not (v_photo_paths @> array[p_old_path]) then
    return 'not_used';
  end if;

  begin
    update public.products
    set photo_paths = array_replace(photo_paths, p_old_path, p_new_path),
        version = version + 1
    where id = p_product_id;
  exception
    when check_violation then
      return 'invalid';
  end;

  if exists (select 1 from public.products where photo_paths @> array[p_old_path]) then
    return 'replaced_in_use';
  end if;
  return 'replaced';
end;
$$;

revoke execute on function public.product_replace_hidden_photo(uuid, text, text) from public;
grant execute on function public.product_replace_hidden_photo(uuid, text, text) to service_role;
