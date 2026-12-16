import { describe, expect, it } from 'vitest';
import type { SrsReviewLog } from '../../src/types/srs';
import { buildWeeklyRecap, compareWithLastWeek } from '../../src/utils/weeklyRecap';

const TZ = 'Asia/Ho_Chi_Minh';
/** Chủ nhật 07/03/2027, 20:00 giờ Việt Nam. Tuần: 01/03 – 07/03. */
const SUNDAY = new Date('2027-03-07T13:00:00Z');

const log = (itemId: string, vnTime: string, cardType: SrsReviewLog['cardType'] = 'vocab'): SrsReviewLog => ({
  id: `${itemId}-${vnTime}`, cardType, itemId, rating: 3,
  reviewedAt: new Date(`${vnTime}+07:00`).toISOString(), durationMs: null, syncedAt: null,
});

const days = (completed: string[] = [], seconds: Record<string, number> = {}) => ({ completed, seconds });

describe('buildWeeklyRecap', () => {
  it('tuần trống cho toàn số 0', () => {
    expect(buildWeeklyRecap([], days(), SUNDAY, TZ)).toEqual({
      weekStart: '2027-03-01', daysStudied: 0, minutes: 0, reviews: 0, newItems: 0, streak: 0,
    });
  });

  it('đếm ngày, phút, lượt ôn, thẻ mới và chuỗi trong tuần thứ Hai – Chủ nhật', () => {
    const logs = [
      log('cu', '2027-02-27T09:00:00'),
      log('cu', '2027-03-02T09:00:00'),
      log('moi', '2027-03-03T09:00:00'),
      log('moi', '2027-03-03T09:05:00'),
      log('moi', '2027-03-04T09:00:00', 'kanji'),
    ];
    const studyDays = days(['2027-03-05', '2027-03-06', '2027-03-07'], {
      '2027-02-28': 6000, '2027-03-02': 600, '2027-03-05': 930, '2027-03-07': 90, '2027-03-08': 6000,
    });
    expect(buildWeeklyRecap(logs, studyDays, SUNDAY, TZ)).toEqual({
      weekStart: '2027-03-01',
      daysStudied: 6, // 02, 03, 04 (ôn thẻ) + 05, 06, 07 (đạt ngày học)
      minutes: 27,
      reviews: 4,
      newItems: 2, // "moi" từ vựng và "moi" Kanji là hai thẻ khác nhau
      streak: 3,
    });
  });

  it('ngày đổi lúc 4:00: học 3 giờ sáng thứ Hai vẫn thuộc tuần trước', () => {
    const logs = [log('a', '2027-03-01T03:59:00'), log('b', '2027-03-08T03:59:00'), log('c', '2027-03-08T04:00:00')];
    expect(buildWeeklyRecap(logs, days(), SUNDAY, TZ)).toMatchObject({ reviews: 1, newItems: 1 });
    expect(buildWeeklyRecap(logs, days(), new Date('2027-03-07T20:30:00Z'), TZ).weekStart).toBe('2027-03-01');
  });

  it('múi giờ quyết định tuần', () => {
    const logs = [log('a', '2027-03-01T05:00:00')]; // = 28/02 17:00 ở Los Angeles
    expect(buildWeeklyRecap(logs, days(), SUNDAY, TZ).reviews).toBe(1);
    expect(buildWeeklyRecap(logs, days(), SUNDAY, 'America/Los_Angeles').reviews).toBe(0);
  });

  it('chuỗi theo chế độ ngày tự chọn', () => {
    const studyDays = { ...days(['2027-03-01', '2027-03-03', '2027-03-05']), streakMode: 'custom_weekly' as const, streakDaysOfWeek: [1, 3, 5] };
    expect(buildWeeklyRecap([], studyDays, SUNDAY, TZ).streak).toBe(3);
  });
});

describe('so với tuần trước', () => {
  const recap = (minutes: number) => ({ weekStart: '', daysStudied: 0, minutes, reviews: 0, newItems: 0, streak: 0 });

  it.each([
    [50, 30, 'Nhiều hơn tuần trước 20 phút'],
    [30, 50, 'Ít hơn tuần trước 20 phút'],
    [40, 40, 'Bằng tuần trước: 40 phút'],
  ])('%i so với %i', (now, before, text) => {
    expect(compareWithLastWeek(recap(now), recap(before))).toBe(text);
  });
});
