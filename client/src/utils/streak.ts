/**
 * Bộ tính chuỗi ngày học linh hoạt (FR-71 · T64) — nguồn sự thật duy nhất cho toàn app.
 *
 * - Ngày học theo `studyDay.ts` (đổi ngày lúc 4:00 sáng theo múi giờ người dùng).
 * - Chế độ `every_day`: mỗi tuần (Thứ Hai – Chủ Nhật) được bỏ tối đa 1 ngày mà không mất chuỗi.
 * - Chế độ `custom_weekly`: chỉ các ngày được chọn trong tuần mới tính chuỗi; các ngày khác là ngày nghỉ.
 */
import { DAY_START_HOUR, getStudyDay, getUserTimezone } from '../services/srs/studyDay';
import type { StudyDay } from '../types/srs';

export type StreakMode = 'every_day' | 'custom_weekly';

export interface StreakResult {
  mode: StreakMode;
  currentStreak: number;
  longestStreak: number;
  totalCompletedDays: number;
  completedToday: boolean;
  isRequiredToday: boolean;
  /** True khi ở chế độ `every_day` và chuỗi hiện tại đã dùng 1 ngày nghỉ trong tuần (T2–CN) này. */
  restDayUsedThisWeek: boolean;
  /** True khi hôm nay là ngày nghỉ theo lịch (`custom_weekly` và thứ hôm nay không nằm trong ngày chọn). */
  isRestDayToday: boolean;
}

const VALID_DAY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALL_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;

function resolveStudyDay(today: StudyDay | Date, timezone?: string): StudyDay {
  if (today instanceof Date) {
    return getStudyDay(today, timezone ?? getUserTimezone(), DAY_START_HOUR);
  }
  if (VALID_DAY_REGEX.test(today)) return today;
  return getStudyDay(new Date(), timezone ?? getUserTimezone(), DAY_START_HOUR);
}

function sanitizeWeekdays(daysOfWeek?: readonly number[]): number[] {
  if (!Array.isArray(daysOfWeek)) return [...ALL_WEEKDAYS];
  const unique = new Set<number>();
  for (const d of daysOfWeek) {
    const n = Number(d);
    if (Number.isInteger(n) && n >= 0 && n <= 6) unique.add(n);
  }
  return unique.size > 0 ? Array.from(unique) : [...ALL_WEEKDAYS];
}

function addDays(day: StudyDay, delta: number): StudyDay {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function weekdayOf(day: StudyDay): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Ngày Thứ Hai ('YYYY-MM-DD') mở đầu tuần T2–CN chứa `day`. */
function mondayWeekKey(day: StudyDay): StudyDay {
  const mondayOffset = (weekdayOf(day) + 6) % 7;
  return addDays(day, -mondayOffset);
}

export function isRequiredDay(
  day: StudyDay,
  mode: StreakMode,
  daysOfWeek: readonly number[],
): boolean {
  if (mode === 'every_day') return true;
  return daysOfWeek.includes(weekdayOf(day));
}

export function computeStreak(
  studyDays: readonly StudyDay[],
  today: StudyDay | Date,
  mode: StreakMode = 'every_day',
  daysOfWeek: readonly number[] = ALL_WEEKDAYS,
  timezone?: string,
): StreakResult {
  const todayKey = resolveStudyDay(today, timezone);
  const reqDays = mode === 'every_day' ? [...ALL_WEEKDAYS] : sanitizeWeekdays(daysOfWeek);
  const isRequiredToday = isRequiredDay(todayKey, mode, reqDays);
  const isRestDayToday = mode === 'custom_weekly' && !isRequiredToday;

  const uniqueValidDays = Array.from(
    new Set(studyDays.filter((d) => VALID_DAY_REGEX.test(d) && d <= todayKey)),
  ).sort();

  const completedSet = new Set<StudyDay>(uniqueValidDays);
  const completedToday = completedSet.has(todayKey);

  if (uniqueValidDays.length === 0) {
    return {
      mode,
      currentStreak: 0,
      longestStreak: 0,
      totalCompletedDays: 0,
      completedToday: false,
      isRequiredToday,
      restDayUsedThisWeek: false,
      isRestDayToday,
    };
  }

  const minDate = uniqueValidDays[0];
  const currentWeekKey = mondayWeekKey(todayKey);

  // 1. Đi ngược từ `todayKey` để tính `currentStreak` và `restDayUsedThisWeek`
  let currentStreak = 0;
  let restDayUsedThisWeek = false;
  let pendingCurrentWeekRest = false;
  const missedByWeek = new Map<StudyDay, number>();

  for (let offset = 0; offset <= 3650; offset++) {
    const dKey = addDays(todayKey, -offset);
    if (dKey < minDate) break;

    const completed = completedSet.has(dKey);
    if (mode === 'every_day') {
      if (completed) {
        currentStreak += 1;
        if (pendingCurrentWeekRest) restDayUsedThisWeek = true;
      } else if (offset === 0) {
        // Ngày học hôm nay vẫn đang diễn ra, chưa tính là bỏ
        continue;
      } else {
        const wk = mondayWeekKey(dKey);
        const misses = (missedByWeek.get(wk) ?? 0) + 1;
        if (misses <= 1) {
          missedByWeek.set(wk, misses);
          if (wk === currentWeekKey) pendingCurrentWeekRest = true;
        } else {
          break;
        }
      }
    } else {
      const required = isRequiredDay(dKey, mode, reqDays);
      if (required) {
        if (completed) {
          currentStreak += 1;
        } else if (offset === 0) {
          continue;
        } else {
          break;
        }
      }
    }
  }

  // 2. Đi xuôi từ `minDate` đến `todayKey` để tính `longestStreak` theo đúng cùng quy tắc
  let longestStreak = 0;
  let running = 0;
  let activeMissWeek: StudyDay | null = null;
  let missesInActiveWeek = 0;
  let studiedSinceMiss = 0;
  let cursor = minDate;
  let safety = 0;

  while (cursor <= todayKey && safety < 4000) {
    safety += 1;
    const completed = completedSet.has(cursor);

    if (mode === 'every_day') {
      if (completed) {
        running += 1;
        studiedSinceMiss += 1;
        if (running > longestStreak) longestStreak = running;
      } else if (cursor < todayKey) {
        const wk = mondayWeekKey(cursor);
        if (wk !== activeMissWeek) {
          activeMissWeek = wk;
          missesInActiveWeek = 1;
          studiedSinceMiss = 0;
        } else if (missesInActiveWeek === 0) {
          missesInActiveWeek = 1;
          studiedSinceMiss = 0;
        } else {
          // Ngày bỏ thứ 2 trong cùng tuần T2–CN: cắt phần trước ngày bỏ đầu, giữ phần sau nó
          running = studiedSinceMiss;
          studiedSinceMiss = 0;
          missesInActiveWeek = 1;
        }
      }
    } else {
      const required = isRequiredDay(cursor, mode, reqDays);
      if (required) {
        if (completed) {
          running += 1;
          if (running > longestStreak) longestStreak = running;
        } else if (cursor < todayKey) {
          running = 0;
        }
      }
    }
    cursor = addDays(cursor, 1);
  }

  if (currentStreak > longestStreak) longestStreak = currentStreak;

  return {
    mode,
    currentStreak,
    longestStreak,
    totalCompletedDays: completedSet.size,
    completedToday,
    isRequiredToday,
    restDayUsedThisWeek,
    isRestDayToday,
  };
}
