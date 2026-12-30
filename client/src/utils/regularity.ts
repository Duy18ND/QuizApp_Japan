/**
 * Tính chỉ số "học đều" của một học viên từ LearnerReport cho bảng gia sư (FR-75).
 * Hàm thuần, không phụ thuộc DOM hay múi giờ cục bộ khi truyền `today` ('YYYY-MM-DD').
 */
import type { LearnerReport } from '../services/roadmapReportService';

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface LearnerRegularity {
  /** Số ngày có học trong 7 ngày gần nhất (gồm `today`). */
  days7: number;
  /** Số ngày có học trong 14 ngày gần nhất (gồm `today`). */
  days14: number;
  /** Ngày học gần nhất ('YYYY-MM-DD'), hoặc null nếu chưa có dữ liệu. */
  lastStudyDay: string | null;
  /** Tổng số phút học trong 7 ngày gần nhất (gồm `today`). */
  minutes7: number;
  /** Phần trăm hoàn thành các màn chính của lộ trình (0–100). */
  completionPct: number;
}

function toUtcMs(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

function addDays(day: string, delta: number): string {
  const date = new Date(toUtcMs(day));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** Số ngày chênh từ `lastStudyDay` tới `today` (0 = hôm nay). Trả null nếu chưa có ngày học. */
export function daysSinceLastStudy(lastStudyDay: string | null, today: string): number | null {
  if (!lastStudyDay || !DATE_KEY_RE.test(lastStudyDay) || !DATE_KEY_RE.test(today)) return null;
  const diff = Math.floor((toUtcMs(today) - toUtcMs(lastStudyDay)) / MS_PER_DAY);
  return Math.max(0, diff);
}

/** True khi học viên chưa học hoặc lần học gần nhất cách `today` ít nhất `minDays` ngày. */
export function isInactiveAtLeastDays(
  regularity: Pick<LearnerRegularity, 'lastStudyDay'>,
  today: string,
  minDays = 3,
): boolean {
  const gap = daysSinceLastStudy(regularity.lastStudyDay, today);
  return gap === null || gap >= minDays;
}

/**
 * Gom map ngày học -> số phút từ `report.studyDays` (T68), có fallback sang `stages` & `lessons`
 * cho các báo cáo cũ chưa mang `studyDays`.
 */
function extractStudyDays(report: LearnerReport): Record<string, number> {
  const days: Record<string, number> = {};
  if (report.studyDays) {
    for (const [day, mins] of Object.entries(report.studyDays)) {
      if (DATE_KEY_RE.test(day) && Number.isFinite(mins) && mins >= 0) {
        days[day] = Math.round(mins);
      }
    }
  }
  for (const stage of Object.values(report.stages)) {
    if (!DATE_KEY_RE.test(stage.date)) continue;
    const mins = Number.isFinite(stage.minutes) && stage.minutes >= 0 ? Math.round(stage.minutes) : 0;
    days[stage.date] = Math.max(days[stage.date] ?? 0, mins);
  }
  if (Object.keys(days).length === 0) {
    for (const lesson of Object.values(report.lessons)) {
      if (!Number.isFinite(lesson.at) || lesson.at <= 0) continue;
      const day = new Date(lesson.at).toISOString().slice(0, 10);
      if (DATE_KEY_RE.test(day) && !(day in days)) days[day] = 0;
    }
  }
  return days;
}

export function computeRegularity(report: LearnerReport, today: string): LearnerRegularity {
  const safeToday = DATE_KEY_RE.test(today) ? today : new Date().toISOString().slice(0, 10);
  const start7 = addDays(safeToday, -6);
  const start14 = addDays(safeToday, -13);

  const studyDays = extractStudyDays(report);
  let days7 = 0;
  let days14 = 0;
  let minutes7 = 0;
  let lastStudyDay: string | null = null;

  for (const [day, minutes] of Object.entries(studyDays)) {
    if (day > safeToday) continue;
    if (lastStudyDay === null || day > lastStudyDay) lastStudyDay = day;
    if (day >= start14) days14 += 1;
    if (day >= start7) {
      days7 += 1;
      minutes7 += minutes;
    }
  }

  const doneStages = Object.keys(report.stages).filter((key) => !key.startsWith('kana-')).length;
  const completionPct =
    report.total > 0 ? Math.min(100, Math.round((doneStages / report.total) * 100)) : 0;

  return {
    days7,
    days14,
    lastStudyDay,
    minutes7,
    completionPct,
  };
}

/** Sắp danh sách học viên theo ngày học gần nhất (mới nhất lên đầu, chưa học xuống cuối). */
export function sortByLastStudyDay<T extends { name: string; regularity: LearnerRegularity }>(
  rows: readonly T[],
): T[] {
  return [...rows].sort((a, b) => {
    const da = a.regularity.lastStudyDay;
    const db = b.regularity.lastStudyDay;
    if (da && db && da !== db) return db.localeCompare(da);
    if (da && !db) return -1;
    if (!da && db) return 1;
    if (b.regularity.minutes7 !== a.regularity.minutes7) {
      return b.regularity.minutes7 - a.regularity.minutes7;
    }
    return a.name.localeCompare(b.name, 'vi');
  });
}
