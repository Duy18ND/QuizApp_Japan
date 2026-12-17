-- Gia sư nhắc học viên học bài (FR-76, T69): bảng public.tutor_nudges + RPC send_tutor_nudge, set_tutor_nudges.
-- Chạy SAU add_shared_roadmaps.sql và add_roadmap_members.sql trong Supabase SQL Editor (chạy lại nhiều lần vẫn an toàn).
--
-- Quy tắc:
--   * Chỉ chủ mã nhắc được, và chỉ nhắc học viên đang gửi tiến độ cho mã đó.
--   * Tối đa 1 lần / học viên / mã / ngày học (ngày học đổi lúc 4:00 theo múi giờ của học viên).
--   * Học viên tắt được nhắc của gia sư (allow_tutor_nudges = false) thì mọi lần nhắc bị từ chối.
--   * Không ai ghi thẳng vào bảng: chỉ qua RPC. Học viên chỉ đọc được nhắc gửi cho mình.
--   * Edge Function send-study-reminders (service role) gửi Web Push cho nhắc có pushed_at null rồi đánh dấu.

-- 1. Học viên cho phép gia sư nhắc hay không (mặc định cho phép) --------------------------------------------------------
alter table public.shared_roadmap_members
  add column if not exists allow_tutor_nudges boolean not null default true;

-- 2. Bảng nhắc -----------------------------------------------------------------------------------------------------------
create table if not exists public.tutor_nudges (
  id bigint generated always as identity primary key,
  code text not null,
  learner_id uuid not null references auth.users (id) on delete cascade,
  tutor_id uuid not null references auth.users (id) on delete cascade,
  study_day date not null,
  created_at timestamptz not null default now(),
  -- lần quét cron đã xử lý nhắc này (đã gửi Push, hoặc học viên không bật Push)
  pushed_at timestamptz,
  -- học viên rời đi, bị xóa, hoặc gia sư ngừng chia sẻ mã: nhắc bị xóa theo
  constraint tutor_nudges_member_fkey foreign key (code, learner_id)
    references public.shared_roadmap_members (code, user_id) on delete cascade,
  constraint tutor_nudges_once_per_day unique (code, learner_id, study_day)
);

create index if not exists idx_tutor_nudges_learner_day on public.tutor_nudges (learner_id, study_day);
create index if not exists idx_tutor_nudges_tutor on public.tutor_nudges (tutor_id);
create index if not exists idx_tutor_nudges_unpushed on public.tutor_nudges (created_at) where pushed_at is null;

alter table public.tutor_nudges enable row level security;

drop policy if exists "tutor_nudges_select_learner" on public.tutor_nudges;
create policy "tutor_nudges_select_learner"
  on public.tutor_nudges
  for select
  to authenticated
  using (
    learner_id = auth.uid()
    and exists (
      select 1 from public.shared_roadmap_members m
      where m.code = tutor_nudges.code
        and m.user_id = tutor_nudges.learner_id
        and m.allow_tutor_nudges
    )
  );

-- Không có policy insert/update/delete: chỉ ghi qua RPC (security definer) hoặc service role.

-- 3. Học viên bật/tắt nhắc của gia sư cho một mã -------------------------------------------------------------------------
create or replace function public.set_tutor_nudges(p_code text, p_allow boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_allow is null then
    raise exception 'invalid value' using errcode = '22023';
  end if;

  update public.shared_roadmap_members
     set allow_tutor_nudges = p_allow
   where code = p_code
     and user_id = auth.uid();
  return found;
end;
$$;

revoke all on function public.set_tutor_nudges(text, boolean) from public, anon;
grant execute on function public.set_tutor_nudges(text, boolean) to authenticated;

-- 4. Gia sư nhắc một học viên ----------------------------------------------------------------------------------------------
create or replace function public.send_tutor_nudge(p_code text, p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_allow boolean;
  v_tz text;
  v_day date;
  v_rows integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.shared_roadmaps where code = p_code and owner_id = v_uid) then
    raise exception 'not roadmap owner' using errcode = '42501';
  end if;

  select allow_tutor_nudges into v_allow
    from public.shared_roadmap_members
   where code = p_code and user_id = p_user_id;
  if not found then
    raise exception 'not a member' using errcode = 'P0002';
  end if;
  if not v_allow then
    raise exception 'nudges disabled' using errcode = '42501';
  end if;

  -- Ngày học của học viên: đổi lúc 4:00 theo múi giờ của họ, giống getStudyDay() trên máy
  select nullif(btrim(timezone), '') into v_tz from public.user_reminders where user_id = p_user_id;
  if v_tz is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    v_tz := 'Asia/Ho_Chi_Minh';
  end if;
  v_day := ((now() at time zone v_tz) - interval '4 hours')::date;

  insert into public.tutor_nudges (code, learner_id, tutor_id, study_day)
  values (p_code, p_user_id, v_uid, v_day)
  on conflict (code, learner_id, study_day) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'already nudged today' using errcode = '54000';
  end if;
  return true;
end;
$$;

revoke all on function public.send_tutor_nudge(text, uuid) from public, anon;
grant execute on function public.send_tutor_nudge(text, uuid) to authenticated;

-- cho API nhận ra cột, bảng và hàm mới ngay
notify pgrst, 'reload schema';
