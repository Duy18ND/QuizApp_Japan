-- Thông báo thông minh (T62, FR-70): nhắc theo việc cần làm, tối đa 1 lần mỗi ngày học, thêm nhắc buổi tối nếu bật.
-- Chạy trong Supabase → SQL Editor, SAU add_srs_tables.sql (hàm bên dưới đọc bảng srs_review_logs và srs_cards).
-- Chạy lại cũng không sao, dữ liệu cũ được giữ nguyên.

-- 1. Cột mới ------------------------------------------------------------------------------------------------------------
-- Ngày học ('YYYY-MM-DD', đổi lúc 4:00 giờ địa phương) của lần nhắc đã gửi. Mỗi thiết bị một dòng nên mỗi thiết bị nhận tối đa 1 lần.
alter table public.user_push_subscriptions
  add column if not exists last_sent_study_day text,
  add column if not exists evening_sent_study_day text;

-- Người dùng tự ghi được các cột này (RLS cho sửa dòng của mình), nên giới hạn kích thước. NOT VALID: không quét dòng cũ.
alter table public.user_push_subscriptions drop constraint if exists user_push_subscriptions_smart_len_check;
alter table public.user_push_subscriptions
  add constraint user_push_subscriptions_smart_len_check
  check (
    char_length(last_sent_study_day) <= 10
    and char_length(evening_sent_study_day) <= 10
    and char_length(timezone) <= 64
  ) not valid;

-- Người dùng bật thì có thêm 1 nhắc lúc tối nếu chưa học. Mặc định tắt; màn Cài đặt chưa có nút bật (việc sau).
alter table public.user_reminders
  add column if not exists evening_reminder boolean not null default false;

-- 2. Việc cần làm của một người dùng ------------------------------------------------------------------------------------
-- Edge Function chạy bằng service_role (auth.uid() rỗng) nên không dùng được get_srs_due_summary. Hàm này chỉ service_role gọi được,
-- chạy bằng quyền của người gọi (không SECURITY DEFINER): có lỡ cấp quyền nhầm thì RLS vẫn chặn.
-- Ngày học hiện tại là [v_start, v_end): 4:00 hôm nay tới 4:00 ngày mai theo giờ địa phương, giống get_srs_due_summary.
--   dueToday / overdue : thẻ đến hạn trong ngày học này / ngày học trước
--   studiedToday       : đã có lần ôn thẻ hoặc bài luyện nào trong ngày học này
-- Múi giờ rỗng hoặc không hợp lệ dùng Asia/Ho_Chi_Minh. p_now chỉ để test.
create or replace function public.get_reminder_activity(p_user uuid, p_tz text default null, p_now timestamptz default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_tz text := 'Asia/Ho_Chi_Minh';
  v_now timestamptz := coalesce(p_now, now());
  v_start timestamptz;
  v_end timestamptz;
  v_due_today bigint;
  v_overdue bigint;
  v_studied boolean;
begin
  if p_user is null then
    raise exception 'user required' using errcode = '22023';
  end if;

  if p_tz is not null and exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then
    v_tz := p_tz;
  end if;

  v_start := ((((v_now at time zone v_tz) - interval '4 hours')::date)::timestamp + interval '4 hours') at time zone v_tz;
  v_end := ((((v_start at time zone v_tz)::date + 1)::timestamp) + interval '4 hours') at time zone v_tz;

  select
    count(*) filter (where due_at >= v_start),
    count(*) filter (where due_at < v_start)
  into v_due_today, v_overdue
  from public.srs_cards
  where user_id = p_user and due_at < v_end;

  -- Lần ôn tính theo giờ ôn thật (reviewed_at), vì lần ôn lúc offline lên máy chủ muộn hơn
  v_studied :=
    exists (
      select 1 from public.srs_review_logs
      where user_id = p_user and reviewed_at >= v_start and reviewed_at < v_end
    )
    or exists (
      select 1 from public.quiz_attempts
      where user_id = p_user and created_at >= v_start and created_at < v_end
    );

  return jsonb_build_object('dueToday', v_due_today, 'overdue', v_overdue, 'studiedToday', v_studied);
end;
$$;

revoke all on function public.get_reminder_activity(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.get_reminder_activity(uuid, text, timestamptz) to service_role;

-- cho API nhận ra cột và hàm mới ngay
notify pgrst, 'reload schema';
