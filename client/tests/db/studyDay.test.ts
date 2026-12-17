import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getStudyDay } from '../../src/services/srs/studyDay';

/** T59 và T62 tính ngày học trong SQL: phải ra đúng như getStudyDay trên máy người dùng. */
describe('getStudyDay khớp công thức SQL', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await PGlite.create();
  }, 60_000); // khởi động Postgres chậm khi máy đang chạy nhiều test
  afterAll(() => db?.close());

  it.each(['Asia/Ho_Chi_Minh', 'Asia/Tokyo', 'America/New_York', 'Australia/Lord_Howe'])(
    '%s: cả năm 2027, mỗi 59 phút',
    async (tz) => {
      const { rows } = await db.query<{ ms: string; day: string }>(
        `select (extract(epoch from ts) * 1000)::bigint::text as ms,
                (((ts at time zone $1) - interval '4 hours')::date)::text as day
         from generate_series('2027-01-01T00:00:00Z'::timestamptz, '2027-12-31T23:59:00Z', interval '59 minutes') as ts`,
        [tz],
      );
      expect(rows.length).toBeGreaterThan(8_000);
      const wrong = rows.filter(({ ms, day }) => getStudyDay(new Date(Number(ms)), tz) !== day);
      expect(wrong.slice(0, 3)).toEqual([]);
    },
  );
});
