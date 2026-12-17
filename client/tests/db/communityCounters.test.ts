import { describe, expect, it } from 'vitest';
import { A, B, C, createDatabase, session } from './stub';

/** Các bảng trong schema.sql mà get_public_community_stats đọc, đã rút gọn. */
const TABLES = `
  create table public.quiz_attempts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    quiz_type text not null default 'vocab',
    level text not null default 'N5',
    created_at timestamptz not null default now()
  );
  alter table public.quiz_attempts enable row level security;
  create policy quiz_attempts_owner on public.quiz_attempts for all to authenticated
    using (auth.uid() = user_id) with check (auth.uid() = user_id);
  create table public.app_reviews (
    id uuid primary key default gen_random_uuid(),
    rating smallint not null,
    is_hidden boolean not null default false
  );
  insert into public.quiz_attempts (user_id) values ('${C}'), ('${C}');
`;

const SETUP = `
  alter table public.profiles add column study_level text;
  update public.profiles set study_level = 'N3' where id = '${B}';
  ${TABLES}
`;

interface Stats {
  totalUsers: number;
  totalVisits: number;
  totalAttempts: number;
  practicingLearners: number;
  demoStarts: number;
  totalReviews: number;
  avgRating: number;
  levelCounts: Record<string, number>;
}

describe('community counters (add_community_counters.sql)', async () => {
  const db = await createDatabase(
    ['migrations_manual/add_site_visits_stats.sql', 'migrations_manual/add_community_counters.sql'],
    SETUP,
  );
  // Supabase grants table rights to both roles by default; RLS is what protects the rows
  await db.exec(`
    grant select, insert, update, delete on public.site_metrics to anon, authenticated;
    grant select, insert, update, delete on public.quiz_attempts to authenticated;
  `);
  const { as, asOwner, rows, error } = session(db);
  const stats = async () => (await rows<{ s: Stats }>('select public.get_public_community_stats() as s'))[0].s;
  const metric = async (key: string) =>
    Number((await rows<{ v: string }>('select metric_value as v from public.site_metrics where metric_key = $1', [key]))[0]?.v);

  it('khởi tạo bằng số lượt đang có, chạy migration lần 2 không cộng thêm', async () => {
    await as('anon');
    const s = await stats();
    expect(s.totalAttempts).toBe(2);
    expect(s.demoStarts).toBe(0);
    expect(s.practicingLearners).toBe(1);
  });

  it('15 lượt mới, xóa 5 lượt cũ: tổng vẫn cộng dồn', async () => {
    await as('authenticated', A);
    for (let i = 0; i < 15; i += 1) await rows('insert into public.quiz_attempts (user_id) values (auth.uid())');
    await rows(
      'delete from public.quiz_attempts where id in (select id from public.quiz_attempts where user_id = auth.uid() limit 5)',
    );
    expect(await rows('select id from public.quiz_attempts where user_id = auth.uid()')).toHaveLength(10);
    const s = await stats();
    expect(s.totalAttempts).toBe(17);
    expect(s.practicingLearners).toBe(2);
  });

  it('người dùng chỉ thêm được lượt của chính mình, không đổi được bộ đếm', async () => {
    await as('authenticated', A);
    expect(await error('insert into public.quiz_attempts (user_id) values ($1)', [B])).not.toBeNull();
    await rows(`update public.site_metrics set metric_value = 0 where metric_key = 'practice_attempts_total'`);
    expect(await metric('practice_attempts_total')).toBe(17);
  });

  it('record_demo_start gọi 3 lần → demoStarts = 3', async () => {
    await as('anon');
    for (let i = 1; i <= 3; i += 1) {
      expect(Number((await rows<{ n: string }>('select public.record_demo_start() as n'))[0].n)).toBe(i);
    }
    expect((await stats()).demoStarts).toBe(3);
  });

  it('anon không sửa, thêm, xóa trực tiếp site_metrics được', async () => {
    await as('anon');
    await rows(`update public.site_metrics set metric_value = 999999`);
    await rows('delete from public.site_metrics');
    expect(await error(`insert into public.site_metrics (metric_key, metric_value) values ('x', 1)`)).not.toBeNull();
    expect(await metric('demo_starts')).toBe(3);
    expect(await metric('practice_attempts_total')).toBe(17);
  });

  it('giữ đủ các trường cũ, không có dữ liệu cá nhân', async () => {
    await asOwner();
    await db.exec(`
      insert into public.app_reviews (rating) values (5), (4), (1);
      update public.app_reviews set is_hidden = true where rating = 1;
    `);
    await rows('select public.record_site_visit()');
    await as('anon');
    const s = await stats();
    expect(Object.keys(s).sort()).toEqual(
      ['avgRating', 'demoStarts', 'levelCounts', 'practicingLearners', 'totalAttempts', 'totalReviews', 'totalUsers', 'totalVisits'].sort(),
    );
    expect(s).toMatchObject({ totalUsers: 3, totalVisits: 1, totalReviews: 2, avgRating: 4.5, levelCounts: { N3: 1 } });
    expect(JSON.stringify(s)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });
});

describe('máy chủ cũ chưa có site_metrics và profiles.study_level', async () => {
  const db = await createDatabase(['migrations_manual/add_community_counters.sql'], TABLES);
  const { as, rows } = session(db);

  it('chạy riêng file này là đủ', async () => {
    await as('anon');
    await rows('select public.record_site_visit()');
    await rows('select public.record_demo_start()');
    const [{ s }] = await rows<{ s: Stats }>('select public.get_public_community_stats() as s');
    expect(s).toMatchObject({ totalVisits: 1, demoStarts: 1, totalAttempts: 2, practicingLearners: 1, levelCounts: {} });
  });
});
