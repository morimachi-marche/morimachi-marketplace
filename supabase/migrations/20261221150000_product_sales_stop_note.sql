-- 販売を止めた商品に添える、森びとの一言(FR-326。議事録_2026_1221)。
-- 販売を止めた商品は、購入者に「販売停止中」と表示される。理由や次の予定が分からないと、購入者は、もう買えない商品だと受け取る。
-- 森びとが一言(例: 次は6月ごろに販売します)を添えられるようにし、また買えることを分かるようにする。

-- 一言は任意で、ないときは空(null)にする。1行の言葉なので、改行を持たない。前後に空白を持たない(ほかの文字の列と同じ)。
-- 40文字は、理由と次の予定の2文が入り、スマートフォンの幅で2行に収まる長さである。
alter table public.products
  add column sales_stop_note text
    constraint products_sales_stop_note_check
      check (btrim(sales_stop_note) = sales_stop_note and char_length(sales_stop_note) between 1 and 40
        and sales_stop_note !~ '[\r\n]');

-- 販売を止める、または再開する(FR-033)。止めるときは、一言(p_note)も書く。すでに止めている商品に止める操作をすると、
-- 一言だけを書き換える(一言を直す操作)。再開しても、一言は消さない(季節の商品は、次に止めるときも同じ一言が合うことが多いため。
-- 森びとの画面では、止めるときに今の一言を欄に入れて示す)。購入者に一言を見せるのは、販売を止めている間だけである。
-- 販売の停止と再開と一言は、保存が書き換えない列だけを変えるため、版の番号を上げない。止めても、すでにある注文は変えない(FR-216)。
-- 返す値: saved、not_published(公開した商品でない)、invalid(p_stopped が空、一言が決まりに合わない)、not_found、not_producer。
drop function public.product_set_sales_stopped(uuid, boolean);

create function public.product_set_sales_stopped(p_product_id uuid, p_stopped boolean, p_note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_status text;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;
  if p_stopped is null then
    return 'invalid';
  end if;
  select status into v_status
  from public.products
  where id = p_product_id
    and producer_id = v_producer_id
  for update;
  if not found then
    return 'not_found';
  end if;
  if v_status <> 'published' then
    return 'not_published';
  end if;
  begin
    update public.products
    set sales_stopped = p_stopped,
        sales_stop_note = case when p_stopped then p_note else sales_stop_note end,
        updated_at = now()
    where id = p_product_id;
  exception
    when check_violation then
      return 'invalid';
  end;
  return 'saved';
end;
$$;

grant execute on function public.product_set_sales_stopped(uuid, boolean, text) to authenticated;

-- 公開した商品を保管する(FR-324)。保管すると、一言を消す。保管を解除すると、商品は販売停止中で公開に戻る(TRN-064)ため、
-- 一言を残すと、何か月も前の一言が、解除した瞬間に購入者に見える。保管中の商品は直せず、解除の前に一言を直せないためである。
-- 一言のほかは、前と同じである(20261221120000_product_archive.sql)。
create or replace function public.product_archive(p_product_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_status text;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;
  select status into v_status
  from public.products
  where id = p_product_id
    and producer_id = v_producer_id
  for update;
  if not found then
    return 'not_found';
  end if;
  if v_status <> 'published' then
    return 'not_published';
  end if;
  update public.products
  set status = 'archived',
      sales_stopped = true,
      sales_stop_note = null,
      updated_at = now()
  where id = p_product_id;
  return 'archived';
end;
$$;

-- コピーの関数(product_copy)は、一言を引き継がない。コピーで作るのは新しい下書きで、販売を止めていないためである
-- (コピーの関数は、写す列を名前で並べているため、変えなくても写らない)。
