-- Lịch sử ôn tập SRS lên tài khoản (FR-68, T59).
-- Chạy một lần trong Supabase → SQL Editor. Chạy lại cũng không sao, dữ liệu cũ được giữ nguyên.
-- Chưa có code app nào gọi các hàm này: việc nối vào client là T60.
--
-- Thiết kế: LOG LÀ DỮ LIỆU GỐC, thẻ chỉ là bản tóm tắt dựng lại được.
--   srs_review_logs  chỉ thêm, không sửa. Client tạo id (UUID) nên gửi lại hoặc gộp giữa các máy không bị trùng.
--   srs_cards        cache lịch của thẻ ĐÃ ÔN. Thẻ mới chưa ôn lần nào không có dòng ở đây; nguồn nạp thẻ
--                    (lộ trình, sao, câu sai) do app tự dựng lại từ dữ liệu học.
-- Client không ghi thẳng vào hai bảng: chỉ đọc (RLS) và ghi qua submit_srs_reviews.

-- 1. Log ôn tập ---------------------------------------------------------------------------------------------------
-- Khóa chính (user_id, id), không chỉ id: hai người trùng UUID không chặn nhau và không lộ được log của nhau.
create table if not exists public.srs_review_logs (
  id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  card_type text not null check (card_type in ('vocab', 'kanji', 'grammar', 'jlpt')),
  item_id text not null check (char_length(item_id) between 1 and 128),
  rating smallint not null check (rating between 1 and 4),
  review_duration_ms integer check (review_duration_ms between 0 and 600000),
  reviewed_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Kéo log về thiết bị khác: phân trang theo (created_at, id), KHÔNG dùng reviewed_at (đồng hồ máy khách có thể lệch).
--   select ... where user_id = auth.uid()
--     and (created_at, id) > ($cursor_created_at, $cursor_id)
--   order by created_at, id limit 1000;
-- Lưu ý khi viết T60:
--   * created_at là giờ bắt đầu giao dịch, nên mọi log trong một lô có cùng created_at: phải có id làm vế thứ hai.
--   * Giao dịch bắt đầu sớm nhưng commit muộn có thể hiện ra SAU con trỏ: lùi con trỏ khoảng 1 phút khi kéo.
--     Kéo lại log đã có không sao vì client chống trùng theo id.
create index if not exists srs_review_logs_user_created_idx
  on public.srs_review_logs (user_id, created_at, id);
create index if not exists srs_review_logs_user_reviewed_idx
  on public.srs_review_logs (user_id, reviewed_at);

-- 2. Thẻ đã ôn (cache) --------------------------------------------------------------------------------------------
create table if not exists public.srs_cards (
  user_id uuid not null references auth.users (id) on delete cascade,
  card_type text not null check (card_type in ('vocab', 'kanji', 'grammar', 'jlpt')),
  item_id text not null check (char_length(item_id) between 1 and 128),
  state text not null check (state in ('new', 'learning', 'review', 'relearning')),
  stability double precision not null check (stability between 0 and 100000),
  difficulty double precision not null check (difficulty between 0 and 10),
  learning_step integer not null check (learning_step between 0 and 20),
  scheduled_days integer not null check (scheduled_days between 0 and 36500),
  reps integer not null check (reps between 0 and 100000),
  lapses integer not null check (lapses between 0 and 100000),
  first_review_at timestamptz,
  due_at timestamptz not null check (due_at >= '2024-01-01T00:00:00Z' and due_at < '2200-01-01T00:00:00Z'),
  last_review_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, card_type, item_id),
  check (lapses <= reps),
  check (first_review_at is null or first_review_at <= last_review_at)
);

create index if not exists srs_cards_user_due_idx on public.srs_cards (user_id, due_at);

-- 3. Quyền: chỉ đọc dữ liệu của chính mình ----------------------------------------------------------------------------
alter table public.srs_review_logs enable row level security;
alter table public.srs_cards enable row level security;

drop policy if exists "srs_review_logs_select_own" on public.srs_review_logs;
create policy "srs_review_logs_select_own"
  on public.srs_review_logs
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "srs_cards_select_own" on public.srs_cards;
create policy "srs_cards_select_own"
  on public.srs_cards
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Không có policy ghi nào. Gỡ luôn quyền ghi của vai trò (Supabase cấp sẵn) để có hai lớp chặn.
revoke all on public.srs_review_logs from public, anon, authenticated;
revoke all on public.srs_cards from public, anon, authenticated;
grant select on public.srs_review_logs to authenticated;
grant select on public.srs_cards to authenticated;

-- 4. Ghi theo lô --------------------------------------------------------------------------------------------------------
-- p_logs: [{ id, card_type, item_id, rating, duration_ms, reviewed_at }]
-- p_cards: [{ card_type, item_id, state, stability, difficulty, learning_step, scheduled_days, reps, lapses,
--            first_review_at, due_at, last_review_at }]
-- Cả lô hoặc không gì cả: một dòng sai thì hàm báo lỗi và không ghi gì.
-- Trả { inserted, skipped, cardsUpdated, serverTime }.
create or replace function public.submit_srs_reviews(p_logs jsonb, p_cards jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_max_batch constant integer := 500;
  c_max_per_day constant integer := 5000;
  c_max_cards constant integer := 20000;
  c_max_payload constant integer := 524288;
  c_earliest constant timestamptz := '2024-01-01T00:00:00Z';
  v_uid uuid := auth.uid();
  v_logs jsonb := coalesce(p_logs, '[]'::jsonb);
  v_cards jsonb := coalesce(p_cards, '[]'::jsonb);
  v_latest timestamptz := now() + interval '10 minutes';
  v_total integer;
  v_inserted integer;
  v_cards_updated integer;
  v_recent bigint;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if jsonb_typeof(v_logs) is distinct from 'array' or jsonb_typeof(v_cards) is distinct from 'array' then
    raise exception 'p_logs and p_cards must be JSON arrays' using errcode = '22023';
  end if;

  v_total := jsonb_array_length(v_logs);
  if v_total > c_max_batch or jsonb_array_length(v_cards) > c_max_batch then
    raise exception 'batch too large (max % per call)', c_max_batch using errcode = '54000';
  end if;
  if pg_column_size(v_logs) + pg_column_size(v_cards) > c_max_payload then
    raise exception 'payload too large' using errcode = '54000';
  end if;

  -- Hai lệnh gọi cùng lúc của một người xếp hàng, để trần 24 giờ và trần số thẻ không bị vượt bằng gọi song song.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

  -- Log: kiểm cả lô trước khi ghi. reviewed_at không ở tương lai quá 10 phút (lệch đồng hồ nhỏ thì chấp nhận).
  if exists (
    select 1
    from jsonb_to_recordset(v_logs) as x(
      id uuid, card_type text, item_id text, rating integer, duration_ms integer, reviewed_at timestamptz
    )
    where x.id is null
      or x.card_type is null or x.card_type not in ('vocab', 'kanji', 'grammar', 'jlpt')
      or x.item_id is null or char_length(x.item_id) not between 1 and 128
      or x.rating is null or x.rating not between 1 and 4
      or x.duration_ms < 0 or x.duration_ms > 600000
      or x.reviewed_at is null or x.reviewed_at > v_latest or x.reviewed_at < c_earliest
  ) then
    raise exception 'invalid review log in batch' using errcode = '22023';
  end if;

  -- Thẻ: các ràng buộc khoảng giá trị do bảng kiểm; ở đây chỉ chặn thời điểm vô lý.
  if exists (
    select 1
    from jsonb_to_recordset(v_cards) as x(
      card_type text, last_review_at timestamptz, first_review_at timestamptz, due_at timestamptz
    )
    where x.last_review_at is null or x.last_review_at > v_latest or x.last_review_at < c_earliest
      or x.first_review_at > v_latest
      or x.due_at is null or x.due_at < c_earliest or x.due_at > now() + interval '101 years'
  ) then
    raise exception 'invalid card in batch' using errcode = '22023';
  end if;

  -- user_id luôn là người gọi; user_id client gửi lên bị bỏ qua. Log trùng id (kể cả trong cùng lô) bị bỏ qua.
  insert into public.srs_review_logs (user_id, id, card_type, item_id, rating, review_duration_ms, reviewed_at)
  select v_uid, x.id, x.card_type, x.item_id, x.rating, x.duration_ms, x.reviewed_at
  from jsonb_to_recordset(v_logs) as x(
    id uuid, card_type text, item_id text, rating integer, duration_ms integer, reviewed_at timestamptz
  )
  on conflict (user_id, id) do nothing;
  get diagnostics v_inserted = row_count;

  -- Trần 24 giờ tính SAU khi ghi: lô gửi lại (toàn log trùng) không bị tính, vượt trần thì cả lô bị hoàn tác.
  select count(*) into v_recent
  from public.srs_review_logs
  where user_id = v_uid and created_at > now() - interval '24 hours';
  if v_recent > c_max_per_day then
    raise exception 'rate limit exceeded (max % review logs per 24 hours)', c_max_per_day using errcode = '54000';
  end if;

  -- Thẻ: cùng một thẻ xuất hiện nhiều lần trong lô thì giữ bản mới nhất (nếu không, upsert báo lỗi
  -- "cannot affect row a second time"). Chỉ ghi đè khi bản gửi lên mới hơn: so (last_review_at, reps), vì cùng
  -- last_review_at mà reps lớn hơn nghĩa là đã gộp thêm log từ máy khác.
  insert into public.srs_cards as c (
    user_id, card_type, item_id, state, stability, difficulty, learning_step, scheduled_days, reps, lapses,
    first_review_at, due_at, last_review_at
  )
  select distinct on (x.card_type, x.item_id)
    v_uid, x.card_type, x.item_id, x.state, x.stability, x.difficulty, x.learning_step, x.scheduled_days,
    x.reps, x.lapses, least(x.first_review_at, now()), x.due_at, least(x.last_review_at, now())
  from jsonb_to_recordset(v_cards) as x(
    card_type text, item_id text, state text, stability double precision, difficulty double precision,
    learning_step integer, scheduled_days integer, reps integer, lapses integer,
    first_review_at timestamptz, due_at timestamptz, last_review_at timestamptz
  )
  order by x.card_type, x.item_id, least(x.last_review_at, now()) desc, x.reps desc
  on conflict (user_id, card_type, item_id) do update
    set state = excluded.state,
        stability = excluded.stability,
        difficulty = excluded.difficulty,
        learning_step = excluded.learning_step,
        scheduled_days = excluded.scheduled_days,
        reps = excluded.reps,
        lapses = excluded.lapses,
        first_review_at = excluded.first_review_at,
        due_at = excluded.due_at,
        last_review_at = excluded.last_review_at,
        updated_at = now()
    where (excluded.last_review_at, excluded.reps) > (c.last_review_at, c.reps);
  get diagnostics v_cards_updated = row_count;

  -- Thẻ chỉ là cache của thẻ đã ôn: kho nội dung của app chưa tới vài nghìn thẻ, nên trần này rất rộng.
  if v_cards_updated > 0 and (select count(*) from public.srs_cards where user_id = v_uid) > c_max_cards then
    raise exception 'card limit exceeded (max % cards)', c_max_cards using errcode = '54000';
  end if;

  return jsonb_build_object(
    'inserted', v_inserted,
    'skipped', v_total - v_inserted,
    'cardsUpdated', v_cards_updated,
    'serverTime', now()
  );
end;
$$;

revoke all on function public.submit_srs_reviews(jsonb, jsonb) from public, anon;
grant execute on function public.submit_srs_reviews(jsonb, jsonb) to authenticated;

-- 5. Tóm tắt thẻ đến hạn (cho thông báo thông minh, T62) -------------------------------------------------------------------
-- Ngày học đổi lúc 4:00 theo múi giờ người dùng, giống getStudyDay() trên máy: ((ts at time zone tz) - 4 giờ)::date.
--   dueToday = hạn rơi vào ngày học hiện tại (kể cả thẻ ôn lại trong vài phút tới)
--   overdue  = hạn rơi vào ngày học trước đó
-- Không có "thẻ mới còn lại": thẻ chưa ôn không có dòng ở đây, server không đếm được.
-- Múi giờ rỗng hoặc không hợp lệ dùng Asia/Ho_Chi_Minh. p_now chỉ để test; bỏ trống là giờ hiện tại.
create or replace function public.get_srs_due_summary(p_tz text default null, p_now timestamptz default null)
returns jsonb
language plpgsql
stable
set search_path = public, pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
  v_tz text := 'Asia/Ho_Chi_Minh';
  v_now timestamptz := coalesce(p_now, now());
  v_start timestamptz;
  v_end timestamptz;
  v_due_today bigint;
  v_overdue bigint;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if p_tz is not null and exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then
    v_tz := p_tz;
  end if;

  -- Ngày học hiện tại là [v_start, v_end): từ 4:00 hôm nay tới 4:00 ngày mai theo giờ địa phương. Dùng khoảng thời gian thay vì
  -- đổi từng dòng sang ngày, để dùng được chỉ mục (user_id, due_at) và vẫn đúng khi múi giờ đổi giờ mùa hè.
  v_start := ((((v_now at time zone v_tz) - interval '4 hours')::date)::timestamp + interval '4 hours') at time zone v_tz;
  v_end := ((((v_start at time zone v_tz)::date + 1)::timestamp) + interval '4 hours') at time zone v_tz;

  select
    count(*) filter (where due_at >= v_start),
    count(*) filter (where due_at < v_start)
  into v_due_today, v_overdue
  from public.srs_cards
  where user_id = v_uid and due_at < v_end;

  return jsonb_build_object('dueToday', v_due_today, 'overdue', v_overdue);
end;
$$;

revoke all on function public.get_srs_due_summary(text, timestamptz) from public, anon;
grant execute on function public.get_srs_due_summary(text, timestamptz) to authenticated;

-- 6. Ghi nhớ múi giờ do người dùng tự chọn ---------------------------------------------------------------------------------
-- user_reminders.timezone là múi giờ đang áp dụng, và bản cũ ghi 'Asia/Ho_Chi_Minh' cho mọi người, nên không biết
-- ai đã tự chọn. Cột này đánh dấu lựa chọn thật (app đặt true khi người dùng chọn: việc của T62). Dòng cũ là false.
alter table public.user_reminders
  add column if not exists timezone_chosen boolean not null default false;

-- cho API nhận ra cột và hàm mới ngay
notify pgrst, 'reload schema';
