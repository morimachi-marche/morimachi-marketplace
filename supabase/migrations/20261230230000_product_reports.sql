-- お客さんが商品を報告し、生産者が答え、答えのない報告を管理者に上げる(Issue #465)。
-- 管理者は、購入者と生産者のお金の流れに入らないため、商品の表示の問題は、まず生産者が受け取って直す。
-- 管理者の画面に上げるのは、安全に関わる報告と、答える期限までに生産者が答えなかった報告だけである。
-- 期限を過ぎたかは、読むときに、答える期限と今の時刻を比べて決める。管理者にはメールを送らない(FR-116)ため、
-- 期限の時刻に動かす処理は要らない。定期実行の処理が止まって、管理者の画面に上がらない、ということも起きない。
-- データを持つのは「商品と送料」である(SYS-035)。

-- 商品の報告の記録。会員が1回報告するごとに、1件。同じ商品への報告も、1件ずつ別に持つ。
-- kind は、表示の誤り(display)、安全に関わること(safety)、そのほか(other)である。
-- body は、報告した会員が入れた内容、answer_reason は、生産者が「問題ありません」と答えた理由である。
-- どちらの長さも、Next.js のアプリの確かめと同じにする(SYS-017)。
-- product_name は、報告したときの商品の名前である。通知を送り直しても同じ文面にするため、記録に残す(IF-105)。
-- answer_due_on は、生産者が答える期限の日(日本の日付)である。報告した日の翌日から数えて3日目で、その日の23時59分までに答える。
-- 報告した日時から必ず決まる値のため、データベースが計算する。
-- answer は、「対応しました」(handled)か、「問題ありません」(no_problem)である。答えるまでは、空である。
-- closed_at と closed_by_admin_id は、管理者が「対応済み」を押した日時と、その管理者である。押すまでは、空である。
-- 報告した会員は、メールアドレスではなく、会員の1件を指す。退会して、認証のアカウントが消えると、メールアドレスは読めなくなる。
-- 書き込みは、下の3つの関数(報告する、答える、対応済みにする)だけが行う。
create table public.product_reports (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  producer_id uuid not null references public.producers (id),
  reporter_member_id uuid not null references public.members (id),
  kind text not null
    constraint product_reports_kind_check check (kind in ('display', 'safety', 'other')),
  body text not null
    constraint product_reports_body_check
      check (btrim(body) = body and char_length(body) between 1 and 500 and body !~ '\r'),
  product_name text not null,
  notification_id uuid not null
    constraint product_reports_notification_id_key unique
    references public.sent_notifications (id),
  reported_at timestamptz not null default now(),
  answer_due_on date not null
    generated always as ((reported_at at time zone 'Asia/Tokyo')::date + 3) stored,
  answer text
    constraint product_reports_answer_check check (answer in ('handled', 'no_problem')),
  answer_reason text
    constraint product_reports_answer_reason_check
      check (
        btrim(answer_reason) = answer_reason
        and char_length(answer_reason) between 1 and 500
        and answer_reason !~ '\r'
      ),
  answered_at timestamptz,
  closed_at timestamptz,
  closed_by_admin_id uuid references public.admins (id),
  constraint product_reports_answered_check
    check ((answer is null) = (answered_at is null)),
  -- 理由は、「問題ありません」のときだけ、必ず持つ。
  constraint product_reports_reason_check
    check ((answer is not distinct from 'no_problem') = (answer_reason is not null)),
  constraint product_reports_closed_check
    check ((closed_at is null) = (closed_by_admin_id is null))
);

-- 同じ会員が、同じ商品に、答えのない報告を2件以上持たない(続けての送信を止める)。
create unique index product_reports_unanswered_key
  on public.product_reports (product_id, reporter_member_id) where answered_at is null;

create index product_reports_product_idx on public.product_reports (product_id, reported_at desc);
create index product_reports_producer_unanswered_idx
  on public.product_reports (producer_id, answer_due_on) where answered_at is null;
create index product_reports_reporter_idx on public.product_reports (reporter_member_id, reported_at desc);
create index product_reports_open_idx on public.product_reports (product_id) where closed_at is null;

alter table public.product_reports enable row level security;
grant select on public.product_reports to service_role;

-- 生産者は、自分の商品への報告を読める。だれが報告したか(reporter_member_id)と、管理者が対応済みにしたことは、
-- 生産者に読ませない(列ごとの権限)。報告した会員は、送った報告を読めない。管理者は、下の関数で読む。
grant select (id, product_id, producer_id, kind, body, reported_at, answer_due_on, answer, answer_reason, answered_at)
  on public.product_reports to authenticated;

create policy product_reports_select_own on public.product_reports
  for select
  to authenticated
  using (producer_id = (select private.producer_current_producer_id()));

-- 送った通知(ENT-023)に、商品の報告が届いたことを伝える通知を足す。宛先は、生産者である。
-- 中身(商品の名前、種類、内容、答える期限)は、通知の id で、上の記録から読む。
alter table public.sent_notifications
  drop constraint sent_notifications_kind_check,
  add constraint sent_notifications_kind_check
    check (kind in (
      'registration_confirmation', 'already_registered', 'password_reset', 'member_registration_refused',
      'second_factor_enrollment', 'second_factor_registered', 'second_factor_removed', 'producer_invitation',
      'producer_stripe_requirements', 'second_factor_all_removed', 'producer_page_hidden', 'producer_page_unhidden',
      'product_hidden', 'product_unhidden', 'product_admin_note',
      'product_hide_unresolved', 'producer_page_hide_unresolved', 'product_report'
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
        'product_hidden', 'product_unhidden', 'product_admin_note',
        'product_hide_unresolved', 'producer_page_hide_unresolved', 'product_report'
      )
      and recipient_producer_id is not null)
  );

-- 報告の内容と、答えの理由の形を確かめる。前後に空白がなく、1〜500文字で、CR を含まない(表の決まりと同じ)。
create function private.product_report_text_is_valid(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_text is not null
    and btrim(p_text) = p_text
    and char_length(p_text) between 1 and 500
    and p_text !~ '\r';
$$;

revoke execute on function private.product_report_text_is_valid(text) from public;

-- 答える期限の日が終わる時刻(次の日の、日本時間の0時)を返す。この時刻になると、期限を過ぎている。
create function private.product_report_due_end(p_answer_due_on date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (p_answer_due_on + 1)::timestamp at time zone 'Asia/Tokyo';
$$;

revoke execute on function private.product_report_due_end(date) from public;

-- 管理者の対応が要る報告かを返す。管理者がまだ対応済みにしていない報告のうち、安全に関わる報告か、答える期限までに
-- 生産者が答えなかった報告である。期限のあとに生産者が答えても、管理者が対応済みにするまで、対応が要る報告のままにする。
create function private.product_report_needs_admin(
  p_kind text,
  p_answer_due_on date,
  p_answered_at timestamptz,
  p_closed_at timestamptz
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_closed_at is null
    and (
      p_kind = 'safety'
      or coalesce(p_answered_at, now()) >= private.product_report_due_end(p_answer_due_on)
    );
$$;

revoke execute on function private.product_report_needs_admin(text, date, timestamptz, timestamptz) from public;

-- 会員が、その商品を報告できない理由を返す。報告できるときは、空を返す。
-- (1) not_found: 購入者に表示されていない商品(下書き、非公開、公開停止、役割が外れた生産者の商品)か、記録にない商品。
-- (2) own_product: 自分の商品。
-- (3) already_reported: 前に送った報告に、生産者がまだ答えていない。
-- (4) too_many: 24時間のうちに、5件を送っている。生産者へのメールを、続けて送れないようにするためである。
create function private.product_report_refusal(p_member_id uuid, p_product_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when not exists (
      select 1
      from public.products p
      where p.id = p_product_id
        and p.status = 'published'
        and p.hidden_at is null
        and private.producer_is_active(p.producer_id)
    ) then 'not_found'
    when exists (
      select 1
      from public.products p
      join public.producers pr on pr.id = p.producer_id
      where p.id = p_product_id
        and pr.member_id = p_member_id
    ) then 'own_product'
    when exists (
      select 1
      from public.product_reports r
      where r.product_id = p_product_id
        and r.reporter_member_id = p_member_id
        and r.answered_at is null
    ) then 'already_reported'
    when (
      select count(*)
      from public.product_reports r
      where r.reporter_member_id = p_member_id
        and r.reported_at > now() - interval '24 hours'
    ) >= 5 then 'too_many'
  end;
$$;

revoke execute on function private.product_report_refusal(uuid, uuid) from public;

-- 報告のページを開いたときに、今の会員が、その商品を報告できるかを返す(書き込む前に、送れないことを示すため)。
-- 返す値: can_report(報告できる)、not_found、own_product、already_reported、too_many(上の関数と同じ)、
-- not_member(ログインを終えた会員でない)。
-- 報告の記録を読むため、定義した者(postgres)の権限で動かす。
create function public.product_report_check(p_product_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.account_current_member_id() is null then 'not_member'
    else coalesce(
      private.product_report_refusal(public.account_current_member_id(), p_product_id),
      'can_report'
    )
  end;
$$;

revoke execute on function public.product_report_check(uuid) from public;
grant execute on function public.product_report_check(uuid) to authenticated;

-- 報告する関数が返す値。notification_ids は、記録した通知の id である(ないときは空の並び)。
create type public.product_report_result as (
  status text,
  notification_ids uuid[]
);

-- 会員が、商品を報告する。
-- Next.js のアプリが、人のブラウザからの送信かを確かめたあと(AUTH-042)、その人のログインの状態で呼ぶ。
-- だれの報告かは、ログインの状態から決め、引数では受け取らない。続けての送信は、画面を通さないリクエストでも止まるよう、
-- この関数で止める(NFR-011)。
-- (1) 種類と内容の形を確かめる。
-- (2) 会員ごとのロックを取る。同じ会員の報告が同時に届いても、件数の確かめをすり抜けないためである。
-- (3) 商品の行を共有で押さえる。管理者の公開停止、生産者の非公開と、同時に動いても、片方が終わるのを待つ。
-- (4) 報告できるかを確かめる(product_report_refusal)。
-- (5) 通知と記録を、この関数1つで書く(SYS-022)。
-- 返す値: status は reported(報告した)、invalid(種類か内容の形が違う)、not_found、own_product、already_reported、too_many、
-- not_member(ログインを終えた会員でない)。
-- 生産者への通知を書くため、定義した者(postgres)の権限で動かす。
create function public.product_report_send(p_product_id uuid, p_kind text, p_body text)
returns public.product_report_result
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_id uuid := public.account_current_member_id();
  v_product public.products%rowtype;
  v_refusal text;
  v_notification_id uuid;
begin
  if v_member_id is null then
    return row('not_member', '{}')::public.product_report_result;
  end if;

  if p_kind is null
    or p_kind not in ('display', 'safety', 'other')
    or not private.product_report_text_is_valid(p_body)
  then
    return row('invalid', '{}')::public.product_report_result;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('product_reports:' || v_member_id::text, 0));

  select * into v_product
  from public.products
  where id = p_product_id
  for share;

  v_refusal := private.product_report_refusal(v_member_id, p_product_id);
  if v_refusal is not null then
    return row(v_refusal, '{}')::public.product_report_result;
  end if;

  v_notification_id := gen_random_uuid();
  insert into public.sent_notifications (id, kind, recipient_producer_id)
  values (v_notification_id, 'product_report', v_product.producer_id);

  insert into public.product_reports (
    product_id, producer_id, reporter_member_id, kind, body, product_name, notification_id
  )
  values (
    p_product_id, v_product.producer_id, v_member_id, p_kind, p_body, v_product.name, v_notification_id
  );

  return row('reported', array[v_notification_id])::public.product_report_result;
end;
$$;

revoke execute on function public.product_report_send(uuid, text, text) from public;
grant execute on function public.product_report_send(uuid, text, text) to authenticated;

-- 生産者が、自分の商品への報告に答える。答えは1回だけで、あとから変えられない。
-- Next.js のアプリが、その人のログインの状態で呼ぶ。だれの商品への報告かは、ログインの状態から決める。
-- 答える期限を過ぎたあとも、管理者が対応済みにしたあとも、答えられる(生産者の「お知らせ」の行は、答えるまで残るため)。
-- 報告した会員と管理者には、通知しない。管理者は、管理者の画面で読む。
-- 返す値: answered(答えた)、already_answered(すでに答えている)、invalid(答えか理由の形が違う。「対応しました」に理由がある、
-- 「問題ありません」に理由がないときを含む)、not_found(自分の商品への報告にない)、
-- not_producer(ログインを終えた、役割が外れていない生産者でない)。
-- p_reason は、「対応しました」のときは渡さない。
-- 報告の記録を書くため、定義した者(postgres)の権限で動かす。
create function public.product_report_answer(p_report_id uuid, p_answer text, p_reason text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer_id uuid := private.producer_current_producer_id();
  v_answered_at timestamptz;
begin
  if v_producer_id is null then
    return 'not_producer';
  end if;

  if p_answer is null
    or p_answer not in ('handled', 'no_problem')
    or (p_answer = 'handled' and p_reason is not null)
    or (p_answer = 'no_problem' and not private.product_report_text_is_valid(p_reason))
  then
    return 'invalid';
  end if;

  select answered_at into v_answered_at
  from public.product_reports
  where id = p_report_id
    and producer_id = v_producer_id
  for update;
  if not found then
    return 'not_found';
  end if;

  if v_answered_at is not null then
    return 'already_answered';
  end if;

  update public.product_reports
  set answer = p_answer,
      answer_reason = p_reason,
      answered_at = now()
  where id = p_report_id;

  return 'answered';
end;
$$;

revoke execute on function public.product_report_answer(uuid, text, text) from public;
grant execute on function public.product_report_answer(uuid, text, text) to authenticated;

-- 管理者が、報告を対応済みにする。報告は「対応が要る商品」から外れる。商品は変えない。通知はしない。
-- Next.js のアプリが、リクエストごとの検証(AUTH-030)のあと、シークレットキーで呼ぶ(AUTH-041)。
-- この画面が、ログインを終えた、外されていない管理者であることを確かめる(producer_lock_signed_in_admin)。
-- オーナーとスタッフの両方を通す。
-- 対応済みにするのは、p_report_id の報告だけである。商品の報告をまとめて対応済みにしない。管理者が画面を開いたあとに
-- 届いた報告を、読まないまま対応済みにしないためである。
-- 返す値: closed(対応済みにした)、already_closed(すでに対応済み。最初に押した管理者と日時が残る)、
-- not_needed(対応が要る報告でない。期限の前の、安全に関わらない報告と、期限までに答えた報告)、
-- not_found(この商品への報告にない)、rejected(この画面が、ログインを終えた管理者でない)。
create function public.product_admin_close_report(
  p_session_id uuid,
  p_auth_user_id uuid,
  p_product_id uuid,
  p_report_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_report public.product_reports%rowtype;
begin
  v_admin_id := public.producer_lock_signed_in_admin(p_session_id, p_auth_user_id);
  if v_admin_id is null then
    return 'rejected';
  end if;

  select * into v_report
  from public.product_reports
  where id = p_report_id
    and product_id = p_product_id
  for update;
  if not found then
    return 'not_found';
  end if;

  if v_report.closed_at is not null then
    return 'already_closed';
  end if;

  if not private.product_report_needs_admin(
    v_report.kind, v_report.answer_due_on, v_report.answered_at, v_report.closed_at
  ) then
    return 'not_needed';
  end if;

  update public.product_reports
  set closed_at = now(),
      closed_by_admin_id = v_admin_id
  where id = p_report_id;

  return 'closed';
end;
$$;

revoke execute on function public.product_admin_close_report(uuid, uuid, uuid, uuid) from public;
grant execute on function public.product_admin_close_report(uuid, uuid, uuid, uuid) to service_role;

-- 対応が要る報告が1件以上ある商品を返す(「対応が要る商品」。SCR-049)。
-- 安全に関わる報告がある商品を先に、その中では、対応が要る報告の古い順に並べる。
-- 生産者が非公開にした商品と、公開停止の商品も返す(生産者が答えないまま商品を下げても、管理者の画面から消えないようにするため)。
-- 役割が外れた生産者の商品は、返さない(購入者に表示されず、生産者は答えられないため)。
-- producer_name は、生産者の表示名で、ないときは、特定商取引法に基づく表記の氏名(名称)である。
-- 返す列は、product_admin_list と同じである。管理者だけが読める。Next.js のアプリが、その人のログインの状態で呼ぶ(AUTH-040)。
-- ログインを終えた管理者でないときは、行を返さない。
create function public.product_admin_list_reported(p_limit integer, p_offset integer)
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
  select
    p.id, p.producer_id, coalesce(pp.display_name, pp.seller_name), false,
    p.name, p.photo_paths[1], p.status, p.sales_stopped, p.stock, p.hidden_at,
    case when p.updated_at > p.hidden_at then p.updated_at end,
    count(*) over ()
  from public.products p
  join public.producers pr on pr.id = p.producer_id
  left join public.producer_profiles pp on pp.producer_id = p.producer_id
  join lateral (
    select min(r.reported_at) as first_reported_at, bool_or(r.kind = 'safety') as has_safety
    from public.product_reports r
    where r.product_id = p.id
      and private.product_report_needs_admin(r.kind, r.answer_due_on, r.answered_at, r.closed_at)
  ) o on o.first_reported_at is not null
  where private.account_current_admin_id() is not null
    and pr.removed_at is null
  order by o.has_safety desc, o.first_reported_at, p.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke execute on function public.product_admin_list_reported(integer, integer) from public;
grant execute on function public.product_admin_list_reported(integer, integer) to authenticated;

-- 商品への報告と、生産者の答えを、報告の新しい順に返す(SCR-049)。
-- p_only_needed が true のときは、対応が要る報告だけを返す(「対応が要る商品」の一覧)。false のときは、すべてを返す(商品の詳細)。
-- overdue は、答える期限までに、生産者が答えなかったか(期限のあとに答えた報告を含む)である。
-- needs_admin は、対応が要る報告か(「対応済み」のボタンを出すか)である。
-- reporter_email は、報告した会員のメールアドレスである。いたずらの報告を繰り返す会員に、管理者が気づけるようにするためで、
-- 生産者には見せない。退会して、認証のアカウントが消えているときは、空である。
-- closed_by_email は、対応済みにした管理者のメールアドレスである。アカウントが消えているとき(外したスタッフ。AUTH-035)は、空である。
-- 管理者だけが読める(上の関数と同じ)。
create function public.product_admin_list_reports(p_product_ids uuid[], p_only_needed boolean)
returns table (
  id uuid,
  product_id uuid,
  kind text,
  body text,
  reported_at timestamptz,
  reporter_email text,
  answer_due_on date,
  answer text,
  answer_reason text,
  answered_at timestamptz,
  overdue boolean,
  needs_admin boolean,
  closed_at timestamptz,
  closed_by_email text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, r.product_id, r.kind, r.body, r.reported_at, mu.email::text, r.answer_due_on,
    r.answer, r.answer_reason, r.answered_at,
    coalesce(r.answered_at, now()) >= private.product_report_due_end(r.answer_due_on),
    n.needs_admin, r.closed_at, au.email::text
  from public.product_reports r
  cross join lateral (
    select private.product_report_needs_admin(r.kind, r.answer_due_on, r.answered_at, r.closed_at) as needs_admin
  ) n
  join public.members m on m.id = r.reporter_member_id
  left join auth.users mu on mu.id = m.auth_user_id
  left join public.admins a on a.id = r.closed_by_admin_id
  left join auth.users au on au.id = a.auth_user_id
  where private.account_current_admin_id() is not null
    and r.product_id = any (coalesce(p_product_ids, '{}'))
    and (n.needs_admin or not coalesce(p_only_needed, false))
  order by r.reported_at desc, r.id;
$$;

revoke execute on function public.product_admin_list_reports(uuid[], boolean) from public;
grant execute on function public.product_admin_list_reports(uuid[], boolean) to authenticated;

-- ダッシュボード(SCR-046)の「対応が必要なもの」に示す、対応が要る商品の数(FR-136)。報告の件数ではなく、商品で数える
-- (上の product_admin_list_reported と同じ条件)。管理者だけが読める。ログインを終えた管理者でないときは、0 を返す。
create function public.product_admin_count_reported()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.products p
  join public.producers pr on pr.id = p.producer_id
  where private.account_current_admin_id() is not null
    and pr.removed_at is null
    and exists (
      select 1
      from public.product_reports r
      where r.product_id = p.id
        and private.product_report_needs_admin(r.kind, r.answer_due_on, r.answered_at, r.closed_at)
    );
$$;

revoke execute on function public.product_admin_count_reported() from public;
grant execute on function public.product_admin_count_reported() to authenticated;
