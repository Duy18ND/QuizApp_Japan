/** Tổng kết một tuần thứ Hai – Chủ nhật theo ngày học (đổi ngày lúc 4:00) của người dùng (FR-74). */
import { getStudyDay } from '../services/srs/studyDay';
import type { SrsReviewLog, StudyDay } from '../types/srs';
import { computeStreak, type StreakMode } from './streak';

export interface WeeklyStudyDays {
  /** Ngày đã đạt ngày học (dùng cho chuỗi). */
  completed: readonly StudyDay[];
  /** Số giây mở app để học của mỗi ngày học. */
  seconds: Readonly<Record<StudyDay, number>>;
  streakMode?: StreakMode;
  streakDaysOfWeek?: readonly number[];
}

export interface WeeklyRecap {
  weekStart: StudyDay;
  daysStudied: number;
  minutes: number;
  reviews: number;
  /** Số thẻ được ôn lần đầu tiên trong tuần. */
  newItems: number;
  /** Chuỗi tính tới `today`. */
  streak: number;
}

function addDays(day: StudyDay, delta: number): StudyDay {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

const mondayOf = (day: StudyDay) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

export function buildWeeklyRecap(
  logs: readonly SrsReviewLog[],
  studyDays: WeeklyStudyDays,
  today: Date,
  tz: string,
): WeeklyRecap {
  const todayKey = getStudyDay(today, tz);
  const weekStart = mondayOf(todayKey);
  const weekEnd = addDays(weekStart, 6);
  const inWeek = (day: StudyDay) => day >= weekStart && day <= weekEnd;

  const studied = new Set(studyDays.completed.filter(inWeek));
  const firstReview = new Map<string, StudyDay>();
  let reviews = 0;
  for (const log of logs) {
    const day = getStudyDay(new Date(log.reviewedAt), tz);
    const card = `${log.cardType}:${log.itemId}`;
    const first = firstReview.get(card);
    if (!first || day < first) firstReview.set(card, day);
    if (inWeek(day)) {
      reviews += 1;
      studied.add(day);
    }
  }

  const seconds = Object.entries(studyDays.seconds).reduce((sum, [day, secs]) => sum + (inWeek(day) ? secs : 0), 0);

  return {
    weekStart,
    daysStudied: studied.size,
    minutes: Math.round(seconds / 60),
    reviews,
    newItems: [...firstReview.values()].filter(inWeek).length,
    streak: computeStreak(studyDays.completed, todayKey, studyDays.streakMode, studyDays.streakDaysOfWeek)
      .currentStreak,
  };
}

/** Một dòng so số phút học với tuần trước. */
export function compareWithLastWeek(now: WeeklyRecap, before: WeeklyRecap): string {
  const diff = now.minutes - before.minutes;
  if (diff === 0) return `Bằng tuần trước: ${now.minutes} phút`;
  return `${diff > 0 ? 'Nhiều' : 'Ít'} hơn tuần trước ${Math.abs(diff)} phút`;
}
