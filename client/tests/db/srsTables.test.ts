import { describe, expect, it } from 'vitest';
import { A, B, createDatabase, readSql, session } from './stub';

const MIGRATION = 'migrations_manual/add_srs_tables.sql';

/** Supabase cấp sẵn quyền bảng cho hai vai trò; chỉ RLS và `revoke` trong file SQL mới chặn được việc ghi thẳng. */
const SETUP = `
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create table public.user_reminders (
    user_id uuid primary key references auth.users (id) on delete cascade,
    timezone text default 'Asia/Ho_Chi_Minh'
  );
  insert into public.user_reminders (user_id) values ('${A}'), ('${B}');
`;

let counter = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`;
const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

const log = (over: Record<string, unknown> = {}) => ({
  id: uuid(),
  card_type: 'vocab',
  item_id: '5001',
  rating: 3,
  duration_ms: 1200,
  reviewed_at: minutesFromNow(-5),
  ...over,
});

/** Mọi mốc ôn phải ở quá khứ: máy chủ từ chối thẻ có last_review_at ở tương lai quá 10 phút. */
const card = (over: Record<string, unknown> = {}) => ({
  card_type: 'vocab',
  item_id: '5001',
  state: 'review',
  stability: 4.2,
  difficulty: 5.1,
  learning_step: 0,
  scheduled_days: 4,
  reps: 2,
  lapses: 0,
  first_review_at: '2026-09-01T08:00:00Z',
  due_at: '2026-11-09T08:00:00Z',
  last_review_at: '2026-11-05T08:00:00Z',
  ...over,
});

interface SubmitResult {
  inserted: number;
  skipped: number;
  cardsUpdated: number;
  serverTime: string;
}

describe('srs tables (add_srs_tables.sql)', async () => {
  const db = await createDatabase([MIGRATION], SETUP);
  const { as, asOwner, rows, error } = session(db);

  const submit = async (logs: unknown[], cards: unknown[] = []) =>
    (
      await rows<{ r: SubmitResult }>('select public.submit_srs_reviews($1::jsonb, $2::jsonb) as r', [
        JSON.stringify(logs),
        JSON.stringify(cards),
      ])
    )[0].r;
  const submitError = (logs: unknown, cards: unknown = []) =>
    error('select public.submit_srs_reviews($1::jsonb, $2::jsonb)', [JSON.stringify(logs), JSON.stringify(cards)]);
  const count = async (table: string) =>
    Number((await rows<{ n: string }>(`select count(*) as n from public.${table}`))[0].n);

  it('gửi một lô hai lần: lần hai không thêm log nào, skipped đúng', async () => {
    await as('authenticated', A);
    const batch = [log(), log(), log()];
    const first = await submit(batch);
    expect(first).toMatchObject({ inserted: 3, skipped: 0 });
    expect(Number.isNaN(Date.parse(first.serverTime))).toBe(false);
    const second = await submit(batch);
    expect(second).toMatchObject({ inserted: 0, skipped: 3 });
    expect(await count('srs_review_logs')).toBe(3);
  });

  it('cùng id nằm hai lần trong một lô: chỉ ghi một lần', async () => {
    await as('authenticated', A);
    const dup = log();
    expect(await submit([dup, dup])).toMatchObject({ inserted: 1, skipped: 1 });
  });

  it('user_id do client gửi bị bỏ qua: log luôn thuộc người gọi', async () => {
    await as('authenticated', A);
    const sneaky = { ...log(), user_id: B };
    await submit([sneaky]);
    const owners = await rows<{ user_id: string }>('select distinct user_id from public.srs_review_logs where id = $1', [sneaky.id]);
    expect(owners.map((o) => o.user_id)).toEqual([A]);
  });

  it('hai người dùng trùng id log không ảnh hưởng nhau', async () => {
    await as('authenticated', A);
    const shared = log();
    await submit([shared]);
    await as('authenticated', B);
    expect(await submit([shared])).toMatchObject({ inserted: 1, skipped: 0 });
    await asOwner();
    expect(await rows('select 1 from public.srs_review_logs where id = $1', [shared.id])).toHaveLength(2);
  });

  it('A không đọc được log và thẻ của B; không ghi thẳng được', async () => {
    await as('authenticated', B);
    await submit([log({ item_id: 'b-only' })], [card({ item_id: 'b-only' })]);

    await as('authenticated', A);
    expect(await rows(`select 1 from public.srs_review_logs where item_id = 'b-only'`)).toHaveLength(0);
    expect(await rows(`select 1 from public.srs_cards where item_id = 'b-only'`)).toHaveLength(0);
    expect(await rows('select 1 from public.srs_review_logs where user_id = auth.uid()')).not.toHaveLength(0);

    const insertLog = `insert into public.srs_review_logs (id, user_id, card_type, item_id, rating, reviewed_at)
      values ('${uuid()}', auth.uid(), 'vocab', 'x', 3, now())`;
    expect(await error(insertLog)).toMatch(/permission denied/);
    expect(
      await error(`insert into public.srs_cards (user_id, card_type, item_id, state, stability, difficulty, learning_step,
        scheduled_days, reps, lapses, due_at, last_review_at)
        values (auth.uid(), 'vocab', 'x', 'review', 1, 1, 0, 1, 1, 0, now(), now())`),
    ).toMatch(/permission denied/);
    expect(await error(`update public.srs_cards set reps = 99`)).toMatch(/permission denied/);
    expect(await error(`delete from public.srs_review_logs`)).toMatch(/permission denied/);
  });

  it('khách (anon) không gọi được RPC và không đọc được bảng', async () => {
    await as('anon');
    expect(await submitError([log()])).toMatch(/permission denied/);
    expect(await error('select * from public.srs_review_logs')).toMatch(/permission denied/);
    expect(await error(`select public.get_srs_due_summary('Asia/Tokyo')`)).toMatch(/permission denied/);
  });

  it('lô 501 log bị từ chối; lô 500 được nhận', async () => {
    await as('authenticated', A);
    const many = (n: number) => Array.from({ length: n }, () => log({ item_id: 'bulk' }));
    expect(await submitError(many(501))).toMatch(/too large/i);
    expect(await submitError([], Array.from({ length: 501 }, (_, i) => card({ item_id: `c${i}` })))).toMatch(/too large/i);
    expect(await submit(many(500))).toMatchObject({ inserted: 500 });
  });

  it('vượt 5.000 log trong 24 giờ thì bị từ chối và không ghi gì; lô gửi lại không bị tính', async () => {
    await asOwner();
    await db.exec(`
      delete from public.srs_review_logs where user_id = '${B}';
      insert into public.srs_review_logs (id, user_id, card_type, item_id, rating, reviewed_at)
      select gen_random_uuid(), '${B}', 'vocab', 'old-' || g, 3, now() from generate_series(1, 4990) g;
    `);
    await as('authenticated', B);
    expect(await submitError(Array.from({ length: 11 }, () => log()))).toMatch(/rate limit/i);
    expect(await count('srs_review_logs')).toBe(4990);
    const ok = Array.from({ length: 10 }, () => log());
    expect(await submit(ok)).toMatchObject({ inserted: 10 });
    expect(await submit(ok)).toMatchObject({ inserted: 0, skipped: 10 });
  });

  it.each([
    ['rating 5', { rating: 5 }],
    ['rating 0', { rating: 0 }],
    ['card_type lạ', { card_type: 'video' }],
    ['item_id rỗng', { item_id: '' }],
    ['item_id dài 129 ký tự', { item_id: 'x'.repeat(129) }],
    ['duration âm', { duration_ms: -1 }],
    ['duration quá 600000', { duration_ms: 600001 }],
    ['reviewed_at ở tương lai quá 10 phút', { reviewed_at: minutesFromNow(11) }],
    ['reviewed_at trước 2024', { reviewed_at: '2023-12-31T00:00:00Z' }],
    ['thiếu id', { id: null }],
  ])('log không hợp lệ (%s) bị từ chối, cả lô không ghi gì', async (_name, bad) => {
    await as('authenticated', A);
    const before = await count('srs_review_logs');
    expect(await submitError([log(), log(bad)])).not.toBeNull();
    expect(await count('srs_review_logs')).toBe(before);
  });

  it('log đến sớm hơn 10 phút trong tương lai vẫn nhận (lệch đồng hồ nhỏ)', async () => {
    await as('authenticated', A);
    expect(await submit([log({ reviewed_at: minutesFromNow(9) })])).toMatchObject({ inserted: 1 });
  });

  it('p_logs không phải mảng bị từ chối', async () => {
    await as('authenticated', A);
    expect(await submitError({ id: 1 })).not.toBeNull();
  });

  describe('thẻ (cache)', () => {
    const cardOf = async (item: string, user = A) =>
      (await rows<Record<string, unknown>>(
        'select reps, last_review_at, stability from public.srs_cards where user_id = $1 and item_id = $2',
        [user, item],
      ))[0];

    it('thẻ mới được thêm; gửi lại cùng thẻ không đổi', async () => {
      await as('authenticated', A);
      expect(await submit([], [card({ item_id: 'k1' })])).toMatchObject({ cardsUpdated: 1 });
      expect(await submit([], [card({ item_id: 'k1' })])).toMatchObject({ cardsUpdated: 0 });
      expect(await count('srs_cards')).toBeGreaterThan(0);
    });

    it('thẻ cũ hơn không ghi đè thẻ mới hơn; thẻ mới hơn ghi đè', async () => {
      await as('authenticated', A);
      await submit([], [card({ item_id: 'k2', last_review_at: '2026-11-05T08:00:00Z', reps: 3, stability: 9 })]);
      await submit([], [card({ item_id: 'k2', last_review_at: '2026-11-04T08:00:00Z', reps: 2, stability: 1 })]);
      expect(await cardOf('k2')).toMatchObject({ reps: 3, stability: 9 });
      await submit([], [card({ item_id: 'k2', last_review_at: '2026-11-06T08:00:00Z', reps: 4, stability: 12 })]);
      expect(await cardOf('k2')).toMatchObject({ reps: 4, stability: 12 });
    });

    it('cùng last_review_at: bản có nhiều lần ôn hơn (reps lớn hơn) thắng', async () => {
      await as('authenticated', A);
      const at = '2026-10-01T08:00:00Z';
      await submit([], [card({ item_id: 'k3', last_review_at: at, reps: 2, stability: 3 })]);
      await submit([], [card({ item_id: 'k3', last_review_at: at, reps: 3, stability: 5 })]);
      expect(await cardOf('k3')).toMatchObject({ reps: 3, stability: 5 });
      await submit([], [card({ item_id: 'k3', last_review_at: at, reps: 2, stability: 99 })]);
      expect(await cardOf('k3')).toMatchObject({ reps: 3, stability: 5 });
    });

    it('một lô có hai bản của cùng một thẻ: không lỗi, giữ bản mới nhất', async () => {
      await as('authenticated', A);
      const result = await submit(
        [],
        [
          card({ item_id: 'k4', last_review_at: '2026-11-01T08:00:00Z', reps: 5, stability: 7 }),
          card({ item_id: 'k4', last_review_at: '2026-10-01T08:00:00Z', reps: 4, stability: 6 }),
        ],
      );
      expect(result.cardsUpdated).toBe(1);
      expect(await cardOf('k4')).toMatchObject({ reps: 5, stability: 7 });
    });

    it.each([
      ['state lạ', { state: 'sleeping' }],
      ['difficulty 11', { difficulty: 11 }],
      ['stability âm', { stability: -1 }],
      ['thiếu last_review_at', { last_review_at: null }],
      ['last_review_at ở tương lai quá 10 phút', { last_review_at: minutesFromNow(11) }],
      ['item_id dài 129 ký tự', { item_id: 'x'.repeat(129) }],
      ['reps âm', { reps: -1 }],
    ])('thẻ không hợp lệ (%s) bị từ chối, log cùng lô cũng không ghi', async (_name, bad) => {
      await as('authenticated', A);
      const before = await count('srs_review_logs');
      expect(await submitError([log()], [card({ item_id: 'bad' }), card(bad)])).not.toBeNull();
      expect(await count('srs_review_logs')).toBe(before);
    });
  });

  describe('get_srs_due_summary', () => {
    const dueSummary = async (tz: string | null, now: string) =>
      (
        await rows<{ s: { dueToday: number; overdue: number } }>(
          'select public.get_srs_due_summary($1, $2::timestamptz) as s',
          [tz, now],
        )
      )[0].s;

    it('đúng ở mốc 03:59 / 04:00 theo Asia/Tokyo', async () => {
      await asOwner();
      await db.exec(`delete from public.srs_cards where user_id = '${A}'`);
      await as('authenticated', A);
      // 18:59Z = 03:59 JST ngày 11/3: vẫn thuộc ngày học 10/3
      await submit([], [card({ item_id: 'edge', due_at: '2027-03-10T18:59:00Z', last_review_at: '2026-12-01T08:00:00Z' })]);
      expect(await dueSummary('Asia/Tokyo', '2027-03-10T18:59:00Z')).toEqual({ dueToday: 1, overdue: 0 });
      // 19:00Z = 04:00 JST ngày 11/3: ngày học mới, thẻ đó quá hạn
      expect(await dueSummary('Asia/Tokyo', '2027-03-10T19:00:00Z')).toEqual({ dueToday: 0, overdue: 1 });
    });

    it('thẻ có hạn ngày mai không tính; thẻ ôn lại trong ngày thì tính là đến hạn', async () => {
      await asOwner();
      await db.exec(`delete from public.srs_cards where user_id = '${A}'`);
      await as('authenticated', A);
      await submit(
        [],
        [
          card({ item_id: 'later', due_at: '2027-03-12T08:00:00Z', last_review_at: '2026-12-01T08:00:00Z' }),
          card({ item_id: 'soon', state: 'learning', due_at: '2027-03-10T12:00:00Z', last_review_at: '2026-12-01T11:50:00Z' }),
        ],
      );
      expect(await dueSummary('Asia/Tokyo', '2027-03-10T11:55:00Z')).toEqual({ dueToday: 1, overdue: 0 });
    });

    it('đúng ngày đổi giờ mùa hè (New York 14/3/2027): ngày học vẫn bắt đầu lúc 04:00 giờ địa phương', async () => {
      await asOwner();
      await db.exec(`delete from public.srs_cards where user_id = '${A}'`);
      await as('authenticated', A);
      const old = '2026-12-01T08:00:00Z';
      await submit(
        [],
        [
          card({ item_id: 'before', due_at: '2027-03-14T07:59:00Z', last_review_at: old }), // 03:59 EDT: ngày học 13/3
          card({ item_id: 'after', due_at: '2027-03-14T08:00:00Z', last_review_at: old }), // 04:00 EDT: ngày học 14/3
          card({ item_id: 'tomorrow', due_at: '2027-03-15T08:00:00Z', last_review_at: old }), // 04:00 EDT 15/3: ngày mai
        ],
      );
      expect(await dueSummary('America/New_York', '2027-03-14T12:00:00Z')).toEqual({ dueToday: 1, overdue: 1 });
      // ngày học 13/3 chỉ dài 23 giờ (đổi giờ lúc 02:00 ngày 14/3): kết thúc 04:00 EDT = 08:00Z, không phải 09:00Z
      await asOwner();
      await db.exec(`delete from public.srs_cards where user_id = '${A}'`);
      await as('authenticated', A);
      await submit(
        [],
        [
          card({ item_id: 'last-minutes', due_at: '2027-03-14T07:30:00Z', last_review_at: old }), // 03:30 EDT: còn ngày học 13/3
          card({ item_id: 'next-day', due_at: '2027-03-14T08:30:00Z', last_review_at: old }), // 04:30 EDT: đã sang ngày học 14/3
        ],
      );
      expect(await dueSummary('America/New_York', '2027-03-13T20:00:00Z')).toEqual({ dueToday: 1, overdue: 0 });
    });

    it('múi giờ không hợp lệ hoặc rỗng dùng Asia/Ho_Chi_Minh', async () => {
      await asOwner();
      await db.exec(`delete from public.srs_cards where user_id = '${A}'`);
      await as('authenticated', A);
      await submit([], [card({ item_id: 'tz', due_at: '2027-03-10T10:00:00Z', last_review_at: '2026-12-01T08:00:00Z' })]);
      const now = '2027-03-10T20:30:00Z'; // Hà Nội 03:30 ngày 11/3 (ngày học 10/3), Tokyo 05:30 (ngày học 11/3)
      expect(await dueSummary('Asia/Tokyo', now)).toEqual({ dueToday: 0, overdue: 1 });
      const hcm = { dueToday: 1, overdue: 0 };
      expect(await dueSummary('Asia/Ho_Chi_Minh', now)).toEqual(hcm);
      expect(await dueSummary('Mars/Phobos', now)).toEqual(hcm);
      expect(await dueSummary(null, now)).toEqual(hcm);
      expect(await dueSummary('', now)).toEqual(hcm);
    });

    it('chỉ đếm thẻ của chính người gọi', async () => {
      await asOwner();
      await db.exec('delete from public.srs_cards');
      const old = '2026-12-01T08:00:00Z';
      await as('authenticated', A);
      await submit([], [card({ item_id: 'a1', due_at: '2027-03-10T10:00:00Z', last_review_at: old })]);
      await as('authenticated', B);
      await submit(
        [],
        [
          card({ item_id: 'b1', due_at: '2027-03-10T10:00:00Z', last_review_at: old }),
          card({ item_id: 'b2', due_at: '2027-03-09T10:00:00Z', last_review_at: old }),
        ],
      );
      const now = '2027-03-10T20:30:00Z';
      expect(await dueSummary('Asia/Ho_Chi_Minh', now)).toEqual({ dueToday: 1, overdue: 1 });
      await as('authenticated', A);
      expect(await dueSummary('Asia/Ho_Chi_Minh', now)).toEqual({ dueToday: 1, overdue: 0 });
    });
  });

  describe('user_reminders.timezone_chosen', () => {
    it('có sẵn, mặc định false cho mọi dòng cũ', async () => {
      await asOwner();
      const all = await rows<{ timezone_chosen: boolean }>('select timezone_chosen from public.user_reminders');
      expect(all).toHaveLength(2);
      expect(all.every((r) => r.timezone_chosen === false)).toBe(true);
    });

    it('chạy lại migration không xóa lựa chọn đã lưu', async () => {
      await asOwner();
      await db.exec(`update public.user_reminders set timezone = 'Asia/Tokyo', timezone_chosen = true where user_id = '${A}'`);
      await db.exec(readSql(MIGRATION));
      const [row] = await rows<{ timezone: string; timezone_chosen: boolean }>(
        `select timezone, timezone_chosen from public.user_reminders where user_id = '${A}'`,
      );
      expect(row).toEqual({ timezone: 'Asia/Tokyo', timezone_chosen: true });
    });
  });

  it('log hoặc thẻ kèm dữ liệu thừa quá lớn (payload > 512KB) bị từ chối', async () => {
    await as('authenticated', A);
    const bloated = Array.from({ length: 400 }, () => ({ ...log({ item_id: 'fat' }), junk: 'y'.repeat(2000) }));
    expect(await submitError(bloated)).toMatch(/payload too large/i);
  });

  it('thẻ bị tính thời điểm vô lý hoặc mâu thuẫn thì bị từ chối', async () => {
    await as('authenticated', A);
    const bad: Array<[string, Record<string, unknown>]> = [
      ['lapses lớn hơn reps', { reps: 2, lapses: 5 }],
      ['first_review_at sau last_review_at', { first_review_at: '2026-12-02T00:00:00Z', last_review_at: '2026-12-01T00:00:00Z' }],
      ['due_at năm 3000', { due_at: '3000-01-01T00:00:00Z' }],
      ['due_at trước 2024', { due_at: '2023-01-01T00:00:00Z' }],
      ['reps 100001', { reps: 100001 }],
      ['thiếu due_at', { due_at: null }],
    ];
    for (const [name, over] of bad) {
      expect(await submitError([], [card({ item_id: 'weird', ...over })]), name).not.toBeNull();
    }
  });

  it('last_review_at lệch tương lai vài phút được nhận nhưng bị kẹp về giờ máy chủ, không khóa được thẻ', async () => {
    await as('authenticated', A);
    await submit([], [card({ item_id: 'skew', last_review_at: minutesFromNow(5), first_review_at: minutesFromNow(-60), reps: 9 })]);
    const [{ ok }] = await rows<{ ok: boolean }>(
      `select last_review_at <= now() as ok from public.srs_cards where item_id = 'skew' and user_id = auth.uid()`,
    );
    expect(ok).toBe(true);
    // lần ôn kế tiếp (cũng bị kẹp về giờ máy chủ, muộn hơn lần trước) vẫn ghi đè được
    await submit([], [card({ item_id: 'skew', last_review_at: minutesFromNow(3), reps: 10 })]);
    const [{ reps }] = await rows<{ reps: number }>(`select reps from public.srs_cards where item_id = 'skew' and user_id = auth.uid()`);
    expect(reps).toBe(10);
  });

  it('vượt 20.000 thẻ thì bị từ chối và không ghi gì', async () => {
    await asOwner();
    await db.exec(`
      delete from public.srs_cards where user_id = '${B}';
      insert into public.srs_cards (user_id, card_type, item_id, state, stability, difficulty, learning_step, scheduled_days, reps, lapses, due_at, last_review_at)
      select '${B}', 'vocab', 'fill-' || g, 'review', 1, 1, 0, 1, 1, 0, now(), now() from generate_series(1, 19995) g;
    `);
    await as('authenticated', B);
    const extra = (n: number, tag: string) => Array.from({ length: n }, (_, i) => card({ item_id: `${tag}${i}` }));
    expect(await submitError([], extra(10, 'over'))).toMatch(/card limit/i);
    expect(await count('srs_cards')).toBe(19995);
    expect(await submit([], extra(5, 'fits'))).toMatchObject({ cardsUpdated: 5 });
    expect(await count('srs_cards')).toBe(20000);
  });

  it('kéo log theo (created_at, id): hai trang liên tiếp đủ, không sót, không trùng, kể cả log cùng created_at', async () => {
    await asOwner();
    await db.exec(`delete from public.srs_review_logs where user_id = '${A}'`);
    await as('authenticated', A);
    await submit(Array.from({ length: 5 }, () => log())); // cùng một giao dịch → cùng created_at
    const page = (created: string, id: string) =>
      rows<{ id: string; created_at: string }>(
        `select id, created_at::text as created_at from public.srs_review_logs
         where user_id = auth.uid() and (created_at, id) > ($1::timestamptz, $2::uuid)
         order by created_at, id limit 2`,
        [created, id],
      );
    const seen: string[] = [];
    let cursor = { created: '-infinity', id: '00000000-0000-0000-0000-000000000000' };
    for (;;) {
      const got = await page(cursor.created, cursor.id);
      if (got.length === 0) break;
      seen.push(...got.map((r) => r.id));
      cursor = { created: got[got.length - 1].created_at, id: got[got.length - 1].id };
    }
    expect(seen).toHaveLength(5);
    expect(new Set(seen).size).toBe(5);
  });

  it('chạy lại migration khi bảng đã có dữ liệu: không mất và không đổi dòng nào', async () => {
    await asOwner();
    const before = [await count('srs_review_logs'), await count('srs_cards')];
    expect(before[0]).toBeGreaterThan(0);
    await db.exec(readSql(MIGRATION));
    expect([await count('srs_review_logs'), await count('srs_cards')]).toEqual(before);
  });

  it('bảng và hàm có đủ chỉ mục và RLS', async () => {
    await asOwner();
    const rls = await rows<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relname in ('srs_review_logs', 'srs_cards') order by relname`,
    );
    expect(rls).toEqual([
      { relname: 'srs_cards', relrowsecurity: true },
      { relname: 'srs_review_logs', relrowsecurity: true },
    ]);
    const idx = (await rows<{ indexname: string }>(`select indexname from pg_indexes where tablename in ('srs_review_logs','srs_cards')`)).map(
      (r) => r.indexname,
    );
    expect(idx).toEqual(expect.arrayContaining(['srs_review_logs_user_created_idx', 'srs_review_logs_user_reviewed_idx', 'srs_cards_user_due_idx']));
  });
});
