import { describe, expect, it } from 'vitest';
import { A, B, createDatabase, session } from './stub';

const MIGRATIONS = ['migrations_manual/add_srs_tables.sql', 'migrations_manual/add_smart_reminder_columns.sql'];

/** Các bảng của schema.sql mà migration đọc hoặc sửa, giữ đúng những cột cần. */
const SETUP = `
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create role service_role nologin bypassrls;
  grant usage on schema public to service_role;
  alter default privileges in schema public grant execute on functions to service_role;
  alter default privileges in schema public grant all on tables to service_role;
  create table public.user_reminders (
    user_id uuid primary key references auth.users (id) on delete cascade,
    timezone text default 'Asia/Ho_Chi_Minh'
  );
  create table public.user_push_subscriptions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    endpoint text not null,
    timezone text not null default 'Asia/Ho_Chi_Minh'
  );
  create table public.quiz_attempts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz not null default now()
  );
  insert into public.user_reminders (user_id) values ('${A}'), ('${B}');
  insert into public.user_push_subscriptions (user_id, endpoint) values ('${A}', 'https://push.example/a');
`;

interface Activity {
  dueToday: number;
  overdue: number;
  studiedToday: boolean;
}

describe('thông báo thông minh (add_smart_reminder_columns.sql)', async () => {
  const db = await createDatabase(MIGRATIONS, SETUP);
  const { asOwner, rows, error } = session(db);
  // Edge Function chạy bằng service_role; auth.uid() ở đó rỗng
  const asService = () => db.exec(`reset role; select set_config('test.uid', '', false); set role service_role;`);
  const as = async (role: 'anon' | 'authenticated', uid: string) =>
    db.exec(`reset role; select set_config('test.uid', '${uid}', false); set role ${role};`);

  const activity = async (user: string, tz: string | null, now: string) =>
    (
      await rows<{ r: Activity }>('select public.get_reminder_activity($1::uuid, $2, $3::timestamptz) as r', [
        user,
        tz,
        now,
      ])
    )[0].r;

  const card = (item: string, dueAt: string) => `
    insert into public.srs_cards (user_id, card_type, item_id, state, stability, difficulty, learning_step, scheduled_days,
                                  reps, lapses, first_review_at, due_at, last_review_at)
    values ('${A}', 'vocab', '${item}', 'review', 3, 5, 0, 2, 2, 0, '2026-10-01T00:00:00Z', '${dueAt}', '2026-11-01T00:00:00Z')`;

  const reset = async () => {
    await asOwner();
    await db.exec(`delete from public.srs_cards; delete from public.srs_review_logs; delete from public.quiz_attempts;`);
  };

  it('cột mới có giá trị mặc định đúng và chạy lại không mất dữ liệu', async () => {
    await asOwner();
    expect(await rows('select last_sent_study_day, evening_sent_study_day from public.user_push_subscriptions')).toEqual([
      { last_sent_study_day: null, evening_sent_study_day: null },
    ]);
    expect(await rows('select user_id, evening_reminder from public.user_reminders order by user_id')).toEqual([
      { user_id: A, evening_reminder: false },
      { user_id: B, evening_reminder: false },
    ]);
    await db.exec(`update public.user_reminders set evening_reminder = true where user_id = '${A}'`);
    await db.exec(`update public.user_push_subscriptions set last_sent_study_day = '2026-12-14'`);
    const sql = (await import('./stub')).readSql('migrations_manual/add_smart_reminder_columns.sql');
    await db.exec(sql);
    expect(await rows('select evening_reminder from public.user_reminders where user_id = $1', [A])).toEqual([
      { evening_reminder: true },
    ]);
    expect(await rows('select last_sent_study_day from public.user_push_subscriptions')).toEqual([
      { last_sent_study_day: '2026-12-14' },
    ]);
    await db.exec(`update public.user_reminders set evening_reminder = false where user_id = '${A}'`);
  });

  it('giới hạn kích thước các cột người dùng tự ghi được', async () => {
    await asOwner();
    const update = (set: string) => error(`update public.user_push_subscriptions set ${set}`);
    expect(await update(`last_sent_study_day = '2026-12-15'`)).toBeNull();
    expect(await update(`last_sent_study_day = '2026-12-15-and-more'`)).toMatch(/check constraint/);
    expect(await update(`evening_sent_study_day = repeat('x', 5000)`)).toMatch(/check constraint/);
    expect(await update(`timezone = repeat('Z', 65)`)).toMatch(/check constraint/);
    expect(await update(`timezone = 'Asia/Tokyo', last_sent_study_day = null`)).toBeNull();
    await db.exec(`update public.user_push_subscriptions set last_sent_study_day = null, timezone = 'Asia/Ho_Chi_Minh'`);
  });

  it('hàm chạy bằng quyền người gọi, không phải SECURITY DEFINER', async () => {
    await asOwner();
    expect(
      await rows(`select prosecdef from pg_proc where proname = 'get_reminder_activity'`),
    ).toEqual([{ prosecdef: false }]);
  });

  it('chỉ service_role gọi được; người dùng và khách bị từ chối', async () => {
    await reset();
    await as('authenticated', A);
    expect(await error(`select public.get_reminder_activity('${B}'::uuid, null, null)`)).toMatch(/permission denied/);
    await as('anon', A);
    expect(await error(`select public.get_reminder_activity('${B}'::uuid, null, null)`)).toMatch(/permission denied/);
    await asService();
    expect(await error(`select public.get_reminder_activity('${B}'::uuid, null, null)`)).toBeNull();
  });

  it('đếm thẻ đến hạn và quá hạn theo ngày học 4:00 của múi giờ', async () => {
    await reset();
    // Ngày học 15/12 theo giờ Hà Nội chạy từ 21:00Z 14/12 (04:00 ICT) tới 21:00Z 15/12
    await db.exec(
      [
        card('quá-hạn', '2026-12-14T10:00:00Z'), // 17:00 ICT 14/12: ngày học trước
        card('trước-4h', '2026-12-14T20:59:00Z'), // 03:59 ICT 15/12: vẫn là ngày học 14/12
        card('đúng-4h', '2026-12-14T21:00:00Z'), // 04:00 ICT 15/12: ngày học 15/12
        card('chiều', '2026-12-15T08:00:00Z'),
        card('mai', '2026-12-15T21:00:00Z'), // 04:00 ICT 16/12: sang ngày sau
      ].join(';'),
    );
    await asService();
    expect(await activity(A, 'Asia/Ho_Chi_Minh', '2026-12-15T05:00:00Z')).toMatchObject({ dueToday: 2, overdue: 2 });
    // Cùng thời điểm, ở New York là 00:00 ngày 15/12: vẫn là ngày học 14/12 (từ 09:00Z 14/12 tới 09:00Z 15/12)
    expect(await activity(A, 'America/New_York', '2026-12-15T05:00:00Z')).toMatchObject({ dueToday: 4, overdue: 0 });
  });

  it('múi giờ rỗng hoặc sai dùng giờ Việt Nam', async () => {
    await reset();
    await db.exec(card('x', '2026-12-14T21:00:00Z'));
    await asService();
    const now = '2026-12-15T05:00:00Z';
    const expected = await activity(A, 'Asia/Ho_Chi_Minh', now);
    expect(await activity(A, null, now)).toEqual(expected);
    expect(await activity(A, '', now)).toEqual(expected);
    expect(await activity(A, 'Not/AZone', now)).toEqual(expected);
  });

  it('chỉ đếm thẻ của người được hỏi', async () => {
    await reset();
    await db.exec(card('của-A', '2026-12-15T08:00:00Z'));
    await asService();
    expect(await activity(A, 'Asia/Ho_Chi_Minh', '2026-12-15T05:00:00Z')).toMatchObject({ dueToday: 1 });
    expect(await activity(B, 'Asia/Ho_Chi_Minh', '2026-12-15T05:00:00Z')).toEqual({
      dueToday: 0,
      overdue: 0,
      studiedToday: false,
    });
  });

  describe('đã học hôm nay', () => {
    const now = '2026-12-15T05:00:00Z'; // 12:00 ICT ngày học 15/12, ngày học bắt đầu 21:00Z 14/12
    const log = (at: string) =>
      `insert into public.srs_review_logs (id, user_id, card_type, item_id, rating, reviewed_at)
       values (gen_random_uuid(), '${A}', 'vocab', 'w', 3, '${at}')`;
    const attempt = (at: string) => `insert into public.quiz_attempts (user_id, created_at) values ('${A}', '${at}')`;

    it('chưa có gì thì chưa học', async () => {
      await reset();
      await asService();
      expect((await activity(A, 'Asia/Ho_Chi_Minh', now)).studiedToday).toBe(false);
    });

    it('có lần ôn thẻ trong ngày học', async () => {
      await reset();
      await db.exec(log('2026-12-15T02:00:00Z'));
      await asService();
      expect((await activity(A, 'Asia/Ho_Chi_Minh', now)).studiedToday).toBe(true);
    });

    it('có bài luyện trong ngày học', async () => {
      await reset();
      await db.exec(attempt('2026-12-15T01:00:00Z'));
      await asService();
      expect((await activity(A, 'Asia/Ho_Chi_Minh', now)).studiedToday).toBe(true);
    });

    it('lần ôn của ngày học trước không tính', async () => {
      await reset();
      await db.exec(`${log('2026-12-14T20:59:00Z')}; ${attempt('2026-12-14T10:00:00Z')}`);
      await asService();
      expect((await activity(A, 'Asia/Ho_Chi_Minh', now)).studiedToday).toBe(false);
    });

    it('ôn lúc 3:59 sáng vẫn tính cho ngày hôm trước, 4:00 tính cho ngày mới', async () => {
      await reset();
      await db.exec(log('2026-12-14T21:00:00Z'));
      await asService();
      expect((await activity(A, 'Asia/Ho_Chi_Minh', '2026-12-15T05:00:00Z')).studiedToday).toBe(true);
      // Cùng log, nhưng hỏi lúc đã sang ngày học 16/12
      expect((await activity(A, 'Asia/Ho_Chi_Minh', '2026-12-16T05:00:00Z')).studiedToday).toBe(false);
    });

    it('lần ôn của người khác không tính', async () => {
      await reset();
      await db.exec(log('2026-12-15T02:00:00Z'));
      await asService();
      expect((await activity(B, 'Asia/Ho_Chi_Minh', now)).studiedToday).toBe(false);
    });

    it('log ôn lúc offline được tính theo giờ ôn thật, không theo giờ gửi lên', async () => {
      await reset();
      await db.exec(
        `insert into public.srs_review_logs (id, user_id, card_type, item_id, rating, reviewed_at, created_at)
         values (gen_random_uuid(), '${A}', 'vocab', 'w', 3, '2026-12-13T02:00:00Z', '2026-12-15T02:00:00Z')`,
      );
      await asService();
      expect((await activity(A, 'Asia/Ho_Chi_Minh', now)).studiedToday).toBe(false);
    });
  });
});
