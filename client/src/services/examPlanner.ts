/**
 * Lộ trình tính ngược từ ngày thi (T66 · FR-72): với số phút hiện tại có học xong trước kỳ thi không,
 * nếu không thì cần bao nhiêu phút mỗi ngày.
 */
import type { StudyDay } from '../types/srs';
import type { CmsSnapshot } from './adminCmsService';
import { addDaysToDateKey, getLocalDateKey } from './notificationService';
import { getStudyDay, getUserTimezone } from './srs/studyDay';
import { loadTodayRoadmapInput } from './srs/todaySession';
import {
  DAILY_PACE_PRESETS,
  getEffectiveReminderSettings,
  getStageCountForDailyMinutes,
  hasCompletedStageToday,
  type DailyMinutesTarget,
  type UserStageRoadmapState,
} from './stageRoadmapService';
import type { StudyLevel } from './userLevelService';

/** Số ngày trọn vẹn chừa lại để ôn ngay trước ngày thi. */
export const FINAL_REVIEW_DAYS = 7;

const DAY_MS = 86_400_000;

export interface ExamPlan {
  feasible: boolean;
  /** Số phút mỗi ngày học để vừa kịp; null khi không còn ngày nào để học bài mới. */
  requiredMinutesPerDay: number | null;
  /** Ngày học xong nếu giữ số phút hiện tại. */
  finishDate: StudyDay;
  /** Số ngày trống giữa ngày học xong và ngày thi (gồm cả 7 ngày ôn); âm khi học xong sau ngày thi. */
  bufferDays: number;
}

export interface ExamPlanInput {
  remainingItems: ReadonlyArray<{ minutes: number }>;
  /** YYYY-MM-DD */
  examDate: string;
  today: StudyDay | Date;
  minutesPerDay: number;
  studyDaysPerWeek: number;
  /** Chỉ dùng khi `today` là Date. */
  tz?: string;
}

/** Số thứ tự ngày, hoặc null nếu ngày không có thật (ví dụ 31/02). */
function toDayNumber(dateKey: string): number | null {
  const ms = Date.parse(`${dateKey}T00:00:00Z`);
  if (!Number.isFinite(ms) || toDateKey(ms / DAY_MS) !== dateKey) return null;
  return ms / DAY_MS;
}

function toDateKey(dayNumber: number): StudyDay {
  return new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
}

/** Trả null khi chưa đặt ngày thi, ngày thi không hợp lệ hoặc đã qua. */
export function planByExamDate(input: ExamPlanInput): ExamPlan | null {
  const { remainingItems, examDate, today, tz = getUserTimezone() } = input;
  const exam = toDayNumber(examDate);
  const start = toDayNumber(typeof today === 'string' ? today : getStudyDay(today, tz));
  if (exam === null || start === null || exam < start) return null;

  const daysPerWeek = Math.min(7, Math.max(1, Math.floor(input.studyDaysPerWeek) || 7));
  const totalMinutes = remainingItems.reduce((sum, item) => sum + Math.max(0, item.minutes), 0);

  const calendarDays = Math.max(0, exam - start - FINAL_REVIEW_DAYS);
  const studyDays = Math.floor((calendarDays * daysPerWeek) / 7);
  const neededStudyDays = Math.ceil(totalMinutes / Math.max(1, input.minutesPerDay));
  // Chỉ biết số ngày học mỗi tuần, không biết là thứ mấy, nên rải đều trong tuần
  const neededCalendarDays = Math.ceil((neededStudyDays * 7) / daysPerWeek);
  const finish = start + Math.max(0, neededCalendarDays - 1);

  return {
    feasible: neededStudyDays <= studyDays,
    requiredMinutesPerDay:
      totalMinutes === 0 ? 0 : studyDays === 0 ? null : Math.ceil(totalMinutes / studyDays),
    finishDate: toDateKey(finish),
    bufferDays: exam - finish - 1,
  };
}

/** Đổi số phút mỗi ngày của lộ trình đang học, như ô chọn số phút ở trang Lộ trình (số Màn đổi theo). */
export function withDailyMinutes(
  state: UserStageRoadmapState,
  minutes: DailyMinutesTarget,
): UserStageRoadmapState {
  const plan = state.activeMode === 'custom' ? state.customConfig : null;
  if (!plan) return { ...state, fixedDailyMinutesTarget: minutes };

  // Lộ trình tự soạn từng buổi: giữ nguyên số buổi
  const isHandBuilt = Object.values(plan.stageOverrides ?? {}).some((o) => o?.replaceBaseTasks);
  const next = {
    ...plan,
    dailyMinutesTarget: minutes,
    totalStages: isHandBuilt ? plan.totalStages : getStageCountForDailyMinutes(minutes),
  };
  return {
    ...state,
    customConfig: next,
    customRoadmaps: state.customRoadmaps.map((item) => (item.id === next.id ? next : item)),
  };
}

export interface RoadmapExamPlan extends ExamPlan {
  /** Mức phút nhỏ nhất đủ kịp; null khi đã kịp hoặc mức cao nhất vẫn không đủ. */
  suggestedMinutes: DailyMinutesTarget | null;
}

export interface RoadmapExamInput {
  state: UserStageRoadmapState;
  examDate: string;
  examLevel: string;
  studyLevel: StudyLevel | null;
  studyTextbookId?: string | null;
  userId?: string | null;
  snapshot: CmsSnapshot;
  now?: Date;
  tz?: string;
}

/** Trả null khi không có gì để nói: chưa đặt hoặc đã qua ngày thi, học xong rồi, hay lộ trình khác cấp độ thi. */
export function planRoadmapForExam(input: RoadmapExamInput): RoadmapExamPlan | null {
  const { state, examDate, studyLevel, now = new Date(), tz = getUserTimezone() } = input;
  const customPlan = state.activeMode === 'custom' ? state.customConfig : null;
  if (!examDate || (customPlan?.level ?? studyLevel) !== input.examLevel) return null;

  const { studyWeekdays, dailyMinutesTarget } = getEffectiveReminderSettings(state);
  const studyDay = getStudyDay(now, tz);
  // Đã xong Màn hôm nay thì phần còn lại bắt đầu từ ngày mai
  const today = hasCompletedStageToday(state, getLocalDateKey(now, tz))
    ? addDaysToDateKey(studyDay, 1)
    : studyDay;

  const planOf = (roadmapState: UserStageRoadmapState, minutesPerDay: number): ExamPlan | null => {
    const roadmap = loadTodayRoadmapInput({ ...input, state: roadmapState });
    if (!roadmap) return null;
    const doneTasks = new Set(roadmap.completedTaskIds);
    const remainingItems = roadmap.stages
      .filter((stage) => !roadmap.completedStages[stage.id])
      .flatMap((stage) => stage.tasks.filter((task) => !doneTasks.has(task.id)));
    if (remainingItems.length === 0) return null;
    return planByExamDate({
      remainingItems,
      examDate,
      today,
      minutesPerDay,
      studyDaysPerWeek: studyWeekdays.length,
    });
  };

  const current = planOf(state, dailyMinutesTarget);
  if (!current) return null;
  if (current.feasible) return { ...current, suggestedMinutes: null };

  // Đổi số phút thì số Màn cũng đổi: một mức chỉ đủ khi cả phần đang còn lẫn lộ trình của mức đó đều kịp
  const requiredNow = current.requiredMinutesPerDay;
  if (requiredNow === null) return { ...current, suggestedMinutes: null };
  let required = requiredNow;
  for (const { minutes } of DAILY_PACE_PRESETS) {
    if (minutes <= dailyMinutesTarget) continue;
    const plan = planOf(withDailyMinutes(state, minutes), minutes);
    if (!plan) continue;
    if (plan.feasible && minutes >= requiredNow) {
      return { ...current, requiredMinutesPerDay: minutes, suggestedMinutes: minutes };
    }
    required = Math.max(requiredNow, plan.requiredMinutesPerDay ?? 0);
  }
  return { ...current, requiredMinutesPerDay: required, suggestedMinutes: null };
}
