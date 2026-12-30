-- 管理者の「森びと管理」の一覧に、生産者の名前を示す(SCR-047。Issue #497)。

-- 生産者の一覧(SCR-047)の読み取りに、生産者の名前を足す。
-- producer_name は、生産者の表示名で、ないときは、特定商取引法に基づく表記の氏名(名称)である。どちらもないときは空である。
-- 管理者の商品の一覧の関数(product_admin_list など)と、同じ決まりである。
-- そのほかの列、並ぶ順、読める人(ログインを終えた管理者だけ)は、変えない。
-- 返す列を変えるため、作り直す。足した列は最後に置き、前のコードは、足した列を読まないだけで動く。
drop function public.producer_list_producers();

create function public.producer_list_producers()
returns table (
  producer_id uuid,
  email text,
  role_granted_at timestamptz,
  removed_at timestamptz,
  stripe_payments_stopped_at timestamptz,
  page_hidden boolean,
  page_fix_reported_at timestamptz,
  producer_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, u.email::text, p.created_at, p.removed_at, p.stripe_payments_stopped_at,
    coalesce(pg.hidden_at is not null, false),
    case
      when p.removed_at is null then (
        select max(r.fix_reported_at)
        from public.producer_page_hide_records r
        where r.producer_id = p.id
          and r.action = 'hidden'
          and not exists (select 1 from public.producer_page_hide_records x where x.hidden_record_id = r.id)
      )
    end,
    coalesce(pp.display_name, pp.seller_name)
  from public.producers p
  join public.members m on m.id = p.member_id
  left join auth.users u on u.id = m.auth_user_id
  left join public.producer_pages pg on pg.producer_id = p.id
  left join public.producer_profiles pp on pp.producer_id = p.id
  where private.account_current_admin_id() is not null
  order by p.created_at desc, p.id;
$$;

grant execute on function public.producer_list_producers() to authenticated;
