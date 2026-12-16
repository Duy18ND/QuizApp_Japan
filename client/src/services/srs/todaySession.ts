/**
 * Lập kế hoạch "Phiên hôm nay" (T53 · FR-67): ghép hàng đợi thẻ SRS với bài mới kế tiếp của lộ trình.
 * Hàm `buildTodaySessionPlan` thuần, không đụng localStorage hay IndexedDB.
 */
import {
  getPreferredVocabLevel,
  resolveActiveVocabTextbook,
} from '../../data/vocabTextbooks';
import type {
  DailyQueue,
  NextLesson,
  SrsSettings,
  TodaySessionPlan,
} from '../../types/srs';
import type { CmsSnapshot } from '../adminCmsService';
import { getLocalDateKey } from '../notificationService';
import {
  countStagesDoneOn,
  generateStageMap,
  getDailySessions,
  getEffectiveReminderSettings,
  getRecommendedFixedStageCount,
  loadStageRoadmapState,
  type RoadmapStage,
  type StageCompletionRecord,
  type UserStageRoadmapState,
} from '../stageRoadmapService';
import type { StudyLevel } from '../userLevelService';

/** Ước lượng thời gian trả lời mỗi thẻ ôn lại (~10 giây) và thẻ mới (~30 giây). */
export const SECONDS_PER_REVIEW_CARD = 10;
export const SECONDS_PER_NEW_CARD = 30;

export interface TodayRoadmapInput {
  stages: readonly RoadmapStage[];
  completedStages: Readonly<Record<string, StageCompletionRecord>>;
  completedTaskIds?: readonly string[];
  /**
   * Ngày theo lịch (YYYY-MM-DD) dùng để so với ngày hoàn thành chặng. Mặc định lấy `queue.day`, nhưng ngày học
   * của SRS đổi lúc 4:00 còn ngày hoàn thành chặng đổi lúc 0:00, nên nơi gọi thật phải truyền ngày theo lịch.
   */
  todayKey?: string;
  /** Ghi đè trạng thái đã hoàn thành chặng hôm nay; mặc định suy ra từ `completedStages` khớp `queue.day`. */
  completedToday?: boolean;
  /** Số Màn mỗi ngày; mặc định 1. */
  sessionsPerDay?: number;
}

function resolveNextLesson(
  roadmap: TodayRoadmapInput | null | undefined,
  todayKey: string,
): NextLesson | null {
  if (!roadmap || roadmap.stages.length === 0) return null;

  const doneToday =
    roadmap.completedToday ??
    countStagesDoneOn(roadmap.completedStages, todayKey) >= (roadmap.sessionsPerDay ?? 1);
  if (doneToday) return null;

  const nextStage = roadmap.stages.find((stage) => !roadmap.completedStages[stage.id]);
  if (!nextStage) return null;

  const completedTasks = new Set(roadmap.completedTaskIds ?? []);
  const remainingTaskMinutes = nextStage.tasks
    .filter((task) => !completedTasks.has(task.id))
    .reduce((sum, task) => sum + Math.max(0, task.minutes), 0);

  const rawMinutes =
    remainingTaskMinutes > 0 ? remainingTaskMinutes : nextStage.minOnlineMinutes;
  const minutes = Math.max(1, Math.round(rawMinutes));

  return {
    title: `Màn ${nextStage.stageNumber}: ${nextStage.title}`,
    path: `/roadmap/stage/${encodeURIComponent(nextStage.id)}/briefing`,
    minutes,
  };
}

function resolveSession(roadmap: TodayRoadmapInput, todayKey: string): TodaySessionPlan['session'] {
  const doneToday = countStagesDoneOn(roadmap.completedStages, todayKey);
  const remaining = roadmap.stages.filter((stage) => !roadmap.completedStages[stage.id]).length;
  const total = Math.min(roadmap.sessionsPerDay ?? 1, doneToday + remaining);
  return total > 1 ? { current: doneToday + 1, total } : null;
}

/**
 * Tính kế hoạch "Phiên hôm nay" từ hàng đợi thẻ và lộ trình hiện có.
 * - Thẻ ôn (relearn + overdue + dueToday): ~10 giây/thẻ.
 * - Thẻ mới (fresh): ~30 giây/thẻ.
 * - Bài mới của lộ trình: cộng nguyên số phút của chặng kế tiếp chưa hoàn thành.
 */
export function buildTodaySessionPlan(
  queue: DailyQueue,
  roadmap: TodayRoadmapInput | null,
  _settings?: SrsSettings,
): TodaySessionPlan {
  const reviewCount = queue.relearn.length + queue.overdue.length + queue.dueToday.length;
  const newCount = queue.fresh.length;
  const todayKey = roadmap?.todayKey ?? queue.day;
  const nextLesson = resolveNextLesson(roadmap, todayKey);

  const totalSeconds =
    reviewCount * SECONDS_PER_REVIEW_CARD +
    newCount * SECONDS_PER_NEW_CARD +
    (nextLesson ? nextLesson.minutes * 60 : 0);

  const estimatedMinutes = totalSeconds <= 0 ? 0 : Math.max(1, Math.round(totalSeconds / 60));

  return {
    reviewCount,
    newCount,
    nextLesson,
    estimatedMinutes,
    session: roadmap && nextLesson ? resolveSession(roadmap, todayKey) : null,
  };
}

/** True khi hôm nay không còn thẻ ôn, không còn thẻ mới và cũng không còn bài lộ trình cần học. */
export function isTodaySessionDone(plan: TodaySessionPlan): boolean {
  return plan.reviewCount === 0 && plan.newCount === 0 && plan.nextLesson === null;
}

/** Chuỗi tóm tắt gọn cho widget Trang chủ, VD: "8 thẻ ôn · 1 bài mới · ~10 phút". */
export function formatTodaySessionSummary(plan: TodaySessionPlan): string {
  const parts: string[] = [];
  if (plan.reviewCount > 0) parts.push(`${plan.reviewCount} thẻ ôn`);
  if (plan.newCount > 0) parts.push(`${plan.newCount} thẻ mới`);
  if (plan.nextLesson) parts.push('1 bài mới');
  if (plan.estimatedMinutes > 0) parts.push(`~${plan.estimatedMinutes} phút`);
  return parts.join(' · ');
}

/** Nhãn thời lượng gọn cho màn tổng kết phiên. */
export function formatSessionDurationLabel(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return '< 1 phút';
  const minutes = Math.round(durationMs / 60_000);
  if (minutes < 1) return '< 1 phút';
  return `${minutes} phút`;
}

export interface LoadTodayRoadmapOptions {
  userId?: string | null;
  studyLevel: StudyLevel | null;
  studyTextbookId?: string | null;
  snapshot: CmsSnapshot;
  /** Dựng từ trạng thái này thay vì trạng thái đã lưu (để thử trước một thay đổi). */
  state?: UserStageRoadmapState;
}

/**
 * Đọc dữ liệu lộ trình hiện có của người dùng mà không đụng tới `StageRoadmapPage.tsx`.
 * Trả null nếu người dùng chưa chọn trình độ học.
 */
export function loadTodayRoadmapInput(
  options: LoadTodayRoadmapOptions,
): TodayRoadmapInput | null {
  const { userId, studyLevel, studyTextbookId, snapshot } = options;
  const roadmapState = options.state ?? loadStageRoadmapState(userId);
  const isCustom = roadmapState.activeMode === 'custom' && Boolean(roadmapState.customConfig);
  const cfg = roadmapState.customConfig;

  const activeLevel: StudyLevel | null =
    isCustom && cfg ? cfg.level : (studyLevel ?? getPreferredVocabLevel(userId));
  if (!activeLevel) return null;

  const activeTextbook = resolveActiveVocabTextbook(
    activeLevel,
    userId,
    isCustom && cfg ? cfg.textbookId : activeLevel === studyLevel ? studyTextbookId : null,
  );
  const targetBookId = activeTextbook?.id ?? studyTextbookId ?? undefined;

  const stages =
    isCustom && cfg
      ? generateStageMap({
          mode: 'custom',
          customRoadmapId: cfg.id,
          level: cfg.level,
          textbookId: cfg.textbookId,
          userId,
          snapshot,
          startDate: cfg.startDate,
          dailyMinutesTarget: cfg.dailyMinutesTarget,
          totalStages: cfg.totalStages,
          studyWeekdays: cfg.studyWeekdays,
          skills: cfg.skills,
          stageOverrides: cfg.stageOverrides,
          chunkTitles: cfg.chunkTitles,
          includeKanaStarter: cfg.includeKanaStarter,
        })
      : generateStageMap({
          mode: 'fixed',
          level: activeLevel,
          textbookId: targetBookId,
          userId,
          snapshot,
          startDate: roadmapState.fixedStartDate,
          dailyMinutesTarget: roadmapState.fixedDailyMinutesTarget,
          totalStages: getRecommendedFixedStageCount(
            activeLevel,
            targetBookId,
            roadmapState.fixedDailyMinutesTarget,
          ),
          studyWeekdays: roadmapState.fixedStudyWeekdays,
          includeKanaStarter: roadmapState.fixedIncludeKanaStarter,
        });

  return {
    stages,
    completedStages: roadmapState.completedStages,
    completedTaskIds: roadmapState.completedTaskIds,
    todayKey: getLocalDateKey(),
    sessionsPerDay: getDailySessions(getEffectiveReminderSettings(roadmapState).dailyMinutesTarget).count,
  };
}
