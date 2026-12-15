-- Bộ đếm cộng dồn cho số liệu cộng đồng (FR-59).
-- App chỉ giữ 10 lượt làm bài gần nhất mỗi người, nên count(*) trên quiz_attempts bị thiếu và có thể giảm.
-- Chạy được nhiều lần. Chạy riêng file này là đủ, kể cả khi chưa chạy add_site_visits_stats.sql.

-- 0. Những thứ file này cần, phòng khi máy chủ chưa có (đã có thì bỏ qua).
alter table public.profiles
  add column if not exists study_level text check (study_level in ('N5', 'N4', 'N3', 'N2', 'N1'));

create table if not exists public.site_metrics (
  metric_key text primary key,
  metric_value bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.site_metrics (metric_key, metric_value)
values ('web_visits', 0)
on conflict (metric_key) do nothing;

alter table public.site_metrics enable row level security;

drop policy if exists "site_metrics_select_public" on public.site_metrics;
create policy "site_metrics_select_public"
  on public.site_metrics
  for select
  to anon, authenticated
  using (true);

create or replace function public.record_site_visit()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next bigint;
begin
  insert into public.site_metrics (metric_key, metric_value, updated_at)
  values ('web_visits', 1, now())
  on conflict (metric_key) do update
    set metric_value = public.site_metrics.metric_value + 1,
        updated_at = now()
  returning metric_value into v_next;

  return coalesce(v_next, 0);
end;
$$;

grant execute on function public.record_site_visit() to anon, authenticated;

-- 1. Khởi tạo bộ đếm bằng số lượt đang có. Chạy lại thì không đổi.
--    Phải tạo trước trigger: nếu trigger chạy trước khi có dòng này, số khởi tạo sẽ bị bỏ qua.
insert into public.site_metrics (metric_key, metric_value)
select 'practice_attempts_total', count(*) from public.quiz_attempts
on conflict (metric_key) do nothing;

insert into public.site_metrics (metric_key, metric_value)
values ('demo_starts', 0)
on conflict (metric_key) do nothing;

-- 2. Mỗi lượt làm bài mới cộng 1. Xóa lượt cũ không trừ.
create or replace function public.bump_practice_counters()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.site_metrics (metric_key, metric_value, updated_at)
  values ('practice_attempts_total', 1, now())
  on conflict (metric_key) do update
    set metric_value = public.site_metrics.metric_value + 1,
        updated_at = now();
  return null;
end;
$$;

revoke all on function public.bump_practice_counters() from public;

drop trigger if exists quiz_attempts_bump_practice_counters on public.quiz_attempts;
create trigger quiz_attempts_bump_practice_counters
  after insert on public.quiz_attempts
  for each row
  execute function public.bump_practice_counters();

-- 3. Đếm lượt bấm "Dùng thử". Ai cũng gọi được, giống record_site_visit.
create or replace function public.record_demo_start()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next bigint;
begin
  insert into public.site_metrics (metric_key, metric_value, updated_at)
  values ('demo_starts', 1, now())
  on conflict (metric_key) do update
    set metric_value = public.site_metrics.metric_value + 1,
        updated_at = now()
  returning metric_value into v_next;

  return coalesce(v_next, 0);
end;
$$;

revoke all on function public.record_demo_start() from public;
grant execute on function public.record_demo_start() to anon, authenticated;

-- 4. Số liệu công khai: chỉ là tổng, không có thông tin cá nhân.
--    Giữ đủ các trường cũ (gồm totalVisits và levelCounts), thêm practicingLearners, demoStarts.
create or replace function public.get_public_community_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_users integer := 0;
  v_visits bigint := 0;
  v_attempts bigint := 0;
  v_learners integer := 0;
  v_demo_starts bigint := 0;
  v_reviews integer := 0;
  v_avg numeric := 0;
  v_level_counts jsonb := '{}'::jsonb;
begin
  select count(*)::integer into v_users from public.profiles;

  select
    coalesce(max(metric_value) filter (where metric_key = 'web_visits'), 0),
    coalesce(max(metric_value) filter (where metric_key = 'practice_attempts_total'), 0),
    coalesce(max(metric_value) filter (where metric_key = 'demo_starts'), 0)
  into v_visits, v_attempts, v_demo_starts
  from public.site_metrics
  where metric_key in ('web_visits', 'practice_attempts_total', 'demo_starts');

  select count(distinct user_id)::integer into v_learners from public.quiz_attempts;

  select count(*)::integer, coalesce(round(avg(rating)::numeric, 2), 0)
    into v_reviews, v_avg
  from public.app_reviews
  where is_hidden = false;

  select coalesce(jsonb_object_agg(study_level, cnt), '{}'::jsonb)
    into v_level_counts
  from (
    select study_level, count(*)::integer as cnt
    from public.profiles
    where study_level is not null
    group by study_level
  ) level_stats;

  return jsonb_build_object(
    'totalUsers', coalesce(v_users, 0),
    'totalVisits', coalesce(v_visits, 0),
    'totalAttempts', coalesce(v_attempts, 0),
    'practicingLearners', coalesce(v_learners, 0),
    'demoStarts', coalesce(v_demo_starts, 0),
    'totalReviews', coalesce(v_reviews, 0),
    'avgRating', coalesce(v_avg, 0),
    'levelCounts', coalesce(v_level_counts, '{}'::jsonb)
  );
end;
$$;

grant execute on function public.get_public_community_stats() to anon, authenticated;
