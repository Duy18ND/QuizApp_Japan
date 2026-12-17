-- Ghi lỗi của app trên máy người dùng (T63, FR-77b). Chạy được nhiều lần.
-- Chỉ Admin xem được. Không ai ghi thẳng vào bảng: app gọi log_client_error(), hàm giới hạn tần suất,
-- cắt độ dài và xóa chuỗi giống email trước khi lưu.
-- Cần sẵn hàm public.is_admin_or_super() (có trong schema.sql).

create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  message text not null check (char_length(message) between 1 and 500),
  stack text check (char_length(stack) <= 2000),
  route text check (char_length(route) <= 200),
  app_version text check (char_length(app_version) <= 20),
  created_at timestamptz not null default now()
);

create index if not exists client_errors_created_idx on public.client_errors (created_at desc);
-- Đếm số lỗi của một người trong 1 giờ (giới hạn tần suất)
create index if not exists client_errors_user_created_idx on public.client_errors (user_id, created_at);

alter table public.client_errors enable row level security;

drop policy if exists "client_errors_admin_select" on public.client_errors;
create policy "client_errors_admin_select"
  on public.client_errors
  for select
  to authenticated
  using (public.is_admin_or_super());

-- Không có policy insert/update/delete, và bỏ luôn quyền ghi ở mức bảng.
revoke all on public.client_errors from public, anon, authenticated;
grant select on public.client_errors to authenticated;

-- Xóa những gì không được lưu: email (kể cả dạng %40), JWT, giá trị token/mật khẩu, phần sau ? và # của URL.
create or replace function public.scrub_client_text(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(coalesce(p_text, ''), '%40', '@', 'g'),
          -- giữ lại ":dòng:cột" ở cuối URL trong stack
          '(https?://[^\s?#)]+)[?#][^\s:)]*', '\1', 'g'),
        'eyJ[A-Za-z0-9_.-]+', '[token]', 'g'),
      '(access_token|refresh_token|token|apikey|api_key|password)=[^&\s"'']+', '\1=[token]', 'gi'),
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}', '[email]', 'g');
$$;

revoke all on function public.scrub_client_text(text) from public, anon, authenticated;

-- Ghi một lỗi. Chỉ người đã đăng nhập; tối đa 20 lỗi mỗi người mỗi giờ, 500 lỗi toàn hệ thống mỗi giờ.
-- Lỗi quá 30 ngày bị xóa khi có lỗi mới. Chuỗi được làm sạch trước khi cắt độ dài.
create or replace function public.log_client_error(
  p_message text,
  p_stack text default null,
  p_route text default null,
  p_version text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_message text;
  c_max_per_hour constant int := 20;
  -- Nhiều tài khoản cùng ghi cũng không làm đầy database
  c_max_total_per_hour constant int := 500;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  -- Kiểm tra giới hạn trước, để lời gọi bị từ chối không tốn công làm sạch chuỗi.
  -- Khóa: hai lời gọi cùng lúc của một người không được cùng lọt qua giới hạn.
  perform pg_advisory_xact_lock(hashtextextended('client_errors:' || v_uid::text, 0));
  if (
    select count(*) from public.client_errors
    where user_id = v_uid and created_at > now() - interval '1 hour'
  ) >= c_max_per_hour then
    raise exception 'rate limit exceeded (max % errors per hour)', c_max_per_hour using errcode = '54000';
  end if;
  if (
    select count(*) from public.client_errors where created_at > now() - interval '1 hour'
  ) >= c_max_total_per_hour then
    raise exception 'rate limit exceeded (error log is full for this hour)' using errcode = '54000';
  end if;

  -- Cắt trước để biểu thức chính quy không phải chạy trên chuỗi khổng lồ
  v_message := left(public.scrub_client_text(left(p_message, 2000)), 500);
  if btrim(v_message) = '' then
    raise exception 'message required' using errcode = '22023';
  end if;

  delete from public.client_errors where created_at < now() - interval '30 days';

  insert into public.client_errors (user_id, message, stack, route, app_version)
  values (
    v_uid,
    v_message,
    left(public.scrub_client_text(left(p_stack, 4000)), 2000),
    -- Bỏ phần sau dấu ? của đường dẫn: có thể mang mã mời hoặc token
    left(public.scrub_client_text(split_part(left(coalesce(p_route, ''), 400), '?', 1)), 200),
    left(coalesce(p_version, ''), 20)
  );
end;
$$;

revoke all on function public.log_client_error(text, text, text, text) from public, anon;
grant execute on function public.log_client_error(text, text, text, text) to authenticated;

-- cho API nhận ra bảng và hàm mới ngay
notify pgrst, 'reload schema';
