import { describe, expect, it } from 'vitest';
import { computeStreak } from '../../src/utils/streak';

/**
 * Tham chiếu lịch tuần (Thứ Hai – Chủ Nhật):
 * - Tuần 1: 2026-12-07 (T2) .. 2026-12-13 (CN)
 * - Tuần 2: 2026-12-14 (T2) .. 2026-12-20 (CN)
 * - Tuần 3: 2026-12-21 (T2) .. 2026-12-27 (CN)
 */
describe('computeStreak', () => {
  describe('chế độ every_day (nghỉ 1 ngày/tuần T2–CN không mất chuỗi)', () => {
    it('giữ nguyên chuỗi và bật restDayUsedThisWeek khi bỏ đúng 1 ngày trong tuần', () => {
      // Học T2 (14), nghỉ T3 (15), học T4 (16 = hôm nay)
      const result = computeStreak(['2026-12-14', '2026-12-16'], '2026-12-16', 'every_day');

      expect(result.currentStreak).toBe(2);
      expect(result.longestStreak).toBe(2);
      expect(result.totalCompletedDays).toBe(2);
      expect(result.completedToday).toBe(true);
      expect(result.restDayUsedThisWeek).toBe(true);
      expect(result.isRestDayToday).toBe(false);
    });

    it('giữ chuỗi khi hôm nay chưa học và đã nghỉ 1 ngày trước đó trong tuần', () => {
      // Học T2 (14), nghỉ T3 (15), hôm nay T4 (16) chưa học
      const result = computeStreak(['2026-12-14'], '2026-12-16', 'every_day');

      expect(result.currentStreak).toBe(1);
      expect(result.completedToday).toBe(false);
      expect(result.restDayUsedThisWeek).toBe(true);
      expect(result.isRestDayToday).toBe(false);
    });

    it('đứt chuỗi khi bỏ 2 ngày trong cùng một tuần (T2–CN)', () => {
      // Học CN tuần trước (13), bỏ T2 (14) và T3 (15), hôm nay T4 (16) chưa học
      const notYetToday = computeStreak(['2026-12-13'], '2026-12-16', 'every_day');
      expect(notYetToday.currentStreak).toBe(0);
      expect(notYetToday.longestStreak).toBe(1);

      // Học T2 (14), bỏ T3 (15) và T4 (16), học lại T5 (17) -> chuỗi bắt đầu lại từ 1
      const restarted = computeStreak(['2026-12-14', '2026-12-17'], '2026-12-17', 'every_day');
      expect(restarted.currentStreak).toBe(1);
      expect(restarted.longestStreak).toBe(1);
      expect(restarted.restDayUsedThisWeek).toBe(false);
    });

    it('giữ đúng phần chuỗi nối qua ngày nghỉ thứ hai trong cùng tuần (T2, T4, T6 -> chuỗi 2)', () => {
      // Bỏ T3 (15) và T5 (17) trong cùng tuần: T4 + T6 vẫn tạo thành chuỗi 2 (nghỉ T5), T2 bị tách
      const result = computeStreak(
        ['2026-12-14', '2026-12-16', '2026-12-18'],
        '2026-12-18',
        'every_day',
      );
      expect(result.currentStreak).toBe(2);
      expect(result.longestStreak).toBe(2);
      expect(result.restDayUsedThisWeek).toBe(true);
    });

    it('chuyển tuần (CN sang T2): làm mới quyền nghỉ 1 ngày ở tuần mới', () => {
      // Tuần 1: học T6 (11), T7 (12), nghỉ CN (13 — 1 ngày nghỉ tuần 1)
      // Tuần 2: nghỉ T2 (14 — 1 ngày nghỉ tuần 2), học T3 (15), T4 (16)
      const result = computeStreak(
        ['2026-12-11', '2026-12-12', '2026-12-15', '2026-12-16'],
        '2026-12-16',
        'every_day',
      );

      expect(result.currentStreak).toBe(4);
      expect(result.longestStreak).toBe(4);
      expect(result.restDayUsedThisWeek).toBe(true);
    });

    it('không bật restDayUsedThisWeek ở tuần mới sau khi tuần trước đã nghỉ 1 ngày', () => {
      // Tuần 1 nghỉ CN (13), sang T2 (14) học đều
      const result = computeStreak(['2026-12-12', '2026-12-14'], '2026-12-14', 'every_day');

      expect(result.currentStreak).toBe(2);
      expect(result.restDayUsedThisWeek).toBe(false);
    });

    it('người mới bắt đầu giữa tuần không bị tính là đã dùng ngày nghỉ cho những ngày trước khi bắt đầu', () => {
      // Lần đầu tiên học là T4 (16)
      const result = computeStreak(['2026-12-16'], '2026-12-16', 'every_day');
      expect(result.currentStreak).toBe(1);
      expect(result.restDayUsedThisWeek).toBe(false);
    });
  });

  describe('chế độ custom_weekly (chỉ tính các ngày đã chọn)', () => {
    // Chọn T2 (1), T4 (3), T6 (5)
    const monWedFri = [1, 3, 5];

    it('bỏ các ngày không chọn không làm mất chuỗi và báo isRestDayToday vào ngày nghỉ', () => {
      // Học T2 (14), T4 (16); hôm nay là T5 (17 — không nằm trong [1,3,5])
      const result = computeStreak(['2026-12-14', '2026-12-16'], '2026-12-17', 'custom_weekly', monWedFri);

      expect(result.currentStreak).toBe(2);
      expect(result.longestStreak).toBe(2);
      expect(result.isRequiredToday).toBe(false);
      expect(result.isRestDayToday).toBe(true);
      expect(result.completedToday).toBe(false);
      expect(result.restDayUsedThisWeek).toBe(false);
    });

    it('đứt chuỗi nếu bỏ một ngày bắt buộc đã chọn', () => {
      // Chọn T2, T4, T6; học T2 (14), bỏ T4 (16), hôm nay T6 (18) chưa học
      const result = computeStreak(['2026-12-14'], '2026-12-18', 'custom_weekly', monWedFri);

      expect(result.currentStreak).toBe(0);
      expect(result.longestStreak).toBe(1);
      expect(result.isRequiredToday).toBe(true);
      expect(result.isRestDayToday).toBe(false);
    });

    it('học bù vào ngày nghỉ vẫn giữ chuỗi và không làm gãy thứ tự ngày bắt buộc', () => {
      // Học T2 (14), T3 (15 - ngày nghỉ), T4 (16); hôm nay T5 (17 - ngày nghỉ)
      const result = computeStreak(
        ['2026-12-14', '2026-12-15', '2026-12-16'],
        '2026-12-17',
        'custom_weekly',
        monWedFri,
      );

      expect(result.currentStreak).toBe(2);
      expect(result.totalCompletedDays).toBe(3);
      expect(result.isRestDayToday).toBe(true);
    });
  });

  describe('mốc đổi ngày học lúc 4:00 sáng (studyDay.ts)', () => {
    it('03:59 giờ Việt Nam vẫn thuộc ngày học hôm trước; 04:00 chuyển sang ngày học mới', () => {
      const tz = 'Asia/Ho_Chi_Minh';
      // 2026-12-16 03:59 +07:00 = 2026-12-15T20:59:00Z -> ngày học vẫn là 2026-12-15
      const beforeFourAm = new Date('2026-12-15T20:59:00.000Z');
      const resBefore = computeStreak(['2026-12-14', '2026-12-15'], beforeFourAm, 'every_day', [1, 2, 3, 4, 5, 6, 0], tz);
      expect(resBefore.completedToday).toBe(true);
      expect(resBefore.currentStreak).toBe(2);

      // 2026-12-16 04:00 +07:00 = 2026-12-15T21:00:00Z -> ngày học đã sang 2026-12-16
      const atFourAm = new Date('2026-12-15T21:00:00.000Z');
      const resAt = computeStreak(['2026-12-14', '2026-12-15'], atFourAm, 'every_day', [1, 2, 3, 4, 5, 6, 0], tz);
      expect(resAt.completedToday).toBe(false);
      expect(resAt.currentStreak).toBe(2);
    });
  });

  describe('biên dữ liệu (rỗng, trùng lặp, ngày tương lai)', () => {
    it('trả 0 khi chưa có ngày học nào nhưng vẫn xác định đúng isRestDayToday', () => {
      const restToday = computeStreak([], '2026-12-19', 'custom_weekly', [1, 2, 3, 4, 5]); // T7 nghỉ
      expect(restToday.currentStreak).toBe(0);
      expect(restToday.longestStreak).toBe(0);
      expect(restToday.totalCompletedDays).toBe(0);
      expect(restToday.isRestDayToday).toBe(true);
      expect(restToday.restDayUsedThisWeek).toBe(false);
    });

    it('bỏ qua ngày trùng, chuỗi lỗi và ngày trong tương lai', () => {
      const result = computeStreak(
        ['2026-12-15', '2026-12-15', 'invalid', '2026-12-20', '2026-12-16'],
        '2026-12-16',
        'every_day',
      );
      expect(result.currentStreak).toBe(2);
      expect(result.totalCompletedDays).toBe(2);
    });
  });
});
