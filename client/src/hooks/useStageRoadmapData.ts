import { useEffect, useMemo, useState } from 'react';
import {
  buildStageBriefing,
  loadPassedBossStages,
  loadSkippedGateStageIds,
  loadUnderstoodStageIds,
} from '../utils/stageBriefingBuilder';
import {
  getPreferredVocabLevel,
  resolveActiveVocabTextbook,
  VOCAB_TEXTBOOK_SYNC_EVENT,
} from '../data/vocabTextbooks';
import {
  getLocalDateKey,
  getTodayOnlineSeconds,
  ONLINE_TIME_SYNC_EVENT,
} from '../services/notificationService';
import {
  buildCurriculumTaskCatalog,
  calculateRoadmapForecast,
  DAILY_STAGE_ACTIVITY_SYNC_EVENT,
  deriveAutoCompletedSkillsToday,
  generateStageMap,
  getActiveStageForMap,
  getDailySessions,
  getEffectiveReminderSettings,
  getFixedStageCount,
  getTodaySessionStatus,
  isDailyEnforcementPending,
  loadDailyStageMetrics,
  loadStageRoadmapState,
  saveStageRoadmapState,
  STAGE_ROADMAP_SYNC_EVENT,
  type StageSkill,
  type UserStageRoadmapState,
} from '../services/stageRoadmapService';
import { CUSTOM_STUDIO_SYNC_EVENT, loadCustomStudioState } from '../services/customStudioService';
import type { StudyLevel } from '../services/userLevelService';
import type { CmsSnapshot } from '../services/adminCmsService';
import { chunkStages } from '../components/roadmap/roadmapPageHelpers';

type AutoSkillsInput = Parameters<typeof deriveAutoCompletedSkillsToday>[0];

interface StageRoadmapDataInput {
  userId: string | undefined;
  studyLevel: StudyLevel | null;
  studyTextbookId: string | null;
  cmsSnapshot: CmsSnapshot;
  quizHistory: AutoSkillsInput['quizHistory'];
  kanjiProgress: AutoSkillsInput['kanjiProgress'];
  selectedStageId: string | null;
}

/**
 * Roadmap data for the Stage Roadmap page: re-reads local storage whenever a sync event
 * fires (or `updateState` / `bumpSync` is called) and derives the stage map from it.
 */
export function useStageRoadmapData({
  userId,
  studyLevel,
  studyTextbookId,
  cmsSnapshot,
  quizHistory,
  kanjiProgress,
  selectedStageId,
}: StageRoadmapDataInput) {
  const [syncVersion, setSyncVersion] = useState(0);

  useEffect(() => {
    const bump = () => setSyncVersion((v) => v + 1);
    window.addEventListener(STAGE_ROADMAP_SYNC_EVENT, bump);
    window.addEventListener(DAILY_STAGE_ACTIVITY_SYNC_EVENT, bump);
    window.addEventListener(ONLINE_TIME_SYNC_EVENT, bump);
    window.addEventListener(CUSTOM_STUDIO_SYNC_EVENT, bump);
    window.addEventListener(VOCAB_TEXTBOOK_SYNC_EVENT, bump);
    return () => {
      window.removeEventListener(STAGE_ROADMAP_SYNC_EVENT, bump);
      window.removeEventListener(DAILY_STAGE_ACTIVITY_SYNC_EVENT, bump);
      window.removeEventListener(ONLINE_TIME_SYNC_EVENT, bump);
      window.removeEventListener(CUSTOM_STUDIO_SYNC_EVENT, bump);
      window.removeEventListener(VOCAB_TEXTBOOK_SYNC_EVENT, bump);
    };
  }, []);

  const roadmapState = useMemo(
    () => (syncVersion >= 0 ? loadStageRoadmapState(userId) : loadStageRoadmapState(userId)),
    [syncVersion, userId],
  );
  const studioState = useMemo(
    () => (syncVersion >= 0 ? loadCustomStudioState(userId) : loadCustomStudioState(userId)),
    [syncVersion, userId],
  );
  const todayOnlineSeconds = useMemo(
    () =>
      syncVersion >= 0
        ? getTodayOnlineSeconds(undefined, userId)
        : getTodayOnlineSeconds(undefined, userId),
    [syncVersion, userId],
  );
  const todaySession = getTodaySessionStatus(roadmapState);
  const todayAutoSkills = useMemo(
    () =>
      syncVersion >= 0
        ? deriveAutoCompletedSkillsToday({
            userId,
            quizHistory,
            kanjiProgress,
            since: todaySession.startedAfter,
          })
        : new Set<StageSkill>(),
    [kanjiProgress, quizHistory, syncVersion, todaySession.startedAfter, userId],
  );

  const guestPreferredLevel = useMemo(
    () => (syncVersion >= 0 ? getPreferredVocabLevel(userId) : null),
    [syncVersion, userId],
  );

  const activeLevel: StudyLevel =
    roadmapState.activeMode === 'custom' && roadmapState.customConfig
      ? roadmapState.customConfig.level
      : (studyLevel ?? guestPreferredLevel ?? 'N5');

  const activeBook = useMemo(
    () =>
      resolveActiveVocabTextbook(
        activeLevel,
        userId,
        roadmapState.activeMode === 'custom' && roadmapState.customConfig
          ? roadmapState.customConfig.textbookId
          : activeLevel === studyLevel
            ? studyTextbookId
            : null,
      ),
    [activeLevel, roadmapState.activeMode, roadmapState.customConfig, studyLevel, studyTextbookId, userId],
  );

  const stages = useMemo(() => {
    if (roadmapState.activeMode === 'custom' && roadmapState.customConfig) {
      const cfg = roadmapState.customConfig;
      return generateStageMap({
        mode: 'custom',
        customRoadmapId: cfg.id,
        level: cfg.level,
        textbookId: cfg.textbookId,
        userId: userId,
        snapshot: cmsSnapshot,
        startDate: cfg.startDate,
        dailyMinutesTarget: cfg.dailyMinutesTarget,
        totalStages: cfg.totalStages,
        studyWeekdays: cfg.studyWeekdays,
        skills: cfg.skills,
        stageOverrides: cfg.stageOverrides,
        chunkTitles: cfg.chunkTitles,
        includeKanaStarter: cfg.includeKanaStarter,
      });
    }
    return generateStageMap({
      mode: 'fixed',
      level: activeLevel,
      textbookId: activeBook.id,
      userId: userId,
      snapshot: cmsSnapshot,
      startDate: roadmapState.fixedStartDate,
      dailyMinutesTarget: roadmapState.fixedDailyMinutesTarget,
      totalStages: getFixedStageCount(activeLevel, activeBook.id, roadmapState),
      studyWeekdays: roadmapState.fixedStudyWeekdays,
      includeKanaStarter: roadmapState.fixedIncludeKanaStarter,
    });
  }, [activeBook.id, activeLevel, cmsSnapshot, roadmapState, userId]);

  const stageChunks = useMemo(() => chunkStages(stages, 10), [stages]);
  const activeStage = useMemo(
    () => getActiveStageForMap(stages, roadmapState.completedStages),
    [stages, roadmapState.completedStages],
  );
  const selectedStage = useMemo(
    () => stages.find((s) => s.id === selectedStageId) ?? null,
    [stages, selectedStageId],
  );
  const understoodStageIds = useMemo(
    () => (syncVersion >= 0 ? loadUnderstoodStageIds(userId) : []),
    [syncVersion, userId],
  );
  const skippedGateStageIds = useMemo(
    () => (syncVersion >= 0 ? loadSkippedGateStageIds(userId) : []),
    [syncVersion, userId],
  );
  const passedBossStages = useMemo(
    () => (syncVersion >= 0 ? loadPassedBossStages(userId) : {}),
    [syncVersion, userId],
  );
  const dailyMetrics = useMemo(
    () => (syncVersion >= 0 ? loadDailyStageMetrics(userId) : { vocabIds: [], kanjiIds: [], grammarIds: [] }),
    [syncVersion, userId],
  );
  const selectedStageBriefing = useMemo(
    () =>
      selectedStage
        ? buildStageBriefing(selectedStage, cmsSnapshot, activeLevel, activeBook.id)
        : null,
    [activeBook.id, activeLevel, cmsSnapshot, selectedStage],
  );

  const completedCount = useMemo(
    () => stages.filter((s) => Boolean(roadmapState.completedStages[s.id])).length,
    [stages, roadmapState.completedStages],
  );

  const todayKey = getLocalDateKey();
  const effectiveSettings = getEffectiveReminderSettings(roadmapState);
  const enforcement = isDailyEnforcementPending(roadmapState, todayOnlineSeconds);
  const targetSeconds = effectiveSettings.dailyMinutesTarget * 60;
  const remainingSeconds = Math.max(0, targetSeconds - todayOnlineSeconds);
  const onlineMet = remainingSeconds === 0;
  // Mở Màn kế chỉ cần đủ phút của phiên đang học, không phải cả ngày
  const gateSeconds = todaySession.requiredMinutes * 60;
  const gateRemainingSeconds = Math.max(0, gateSeconds - todayOnlineSeconds);
  const gateMet = gateRemainingSeconds === 0;

  const roadmapForecast = useMemo(
    () =>
      calculateRoadmapForecast({
        totalStages: stages.length,
        completedCount,
        startDate:
          roadmapState.activeMode === 'custom' && roadmapState.customConfig
            ? roadmapState.customConfig.startDate
            : roadmapState.fixedStartDate,
        studyWeekdays: effectiveSettings.studyWeekdays,
        completedToday: enforcement.isCompletedToday,
        todayKey,
        sessionsPerDay: getDailySessions(effectiveSettings.dailyMinutesTarget).count,
      }),
    [
      completedCount,
      effectiveSettings.dailyMinutesTarget,
      effectiveSettings.studyWeekdays,
      enforcement.isCompletedToday,
      roadmapState.activeMode,
      roadmapState.customConfig,
      roadmapState.fixedStartDate,
      stages.length,
      todayKey,
    ],
  );

  const updateState = (next: UserStageRoadmapState) => {
    saveStageRoadmapState(next, userId);
    setSyncVersion((v) => v + 1);
  };

  const bumpSync = () => setSyncVersion((v) => v + 1);

  const curriculumCatalog = useMemo(
    () =>
      buildCurriculumTaskCatalog({
        snapshot: cmsSnapshot,
        level: activeLevel,
        textbookId: activeBook.id,
        userId: userId,
      }),
    [activeBook.id, activeLevel, cmsSnapshot, userId],
  );

  return {
    roadmapState,
    studioState,
    todayOnlineSeconds,
    todaySession,
    todayAutoSkills,
    guestPreferredLevel,
    activeLevel,
    activeBook,
    stages,
    stageChunks,
    activeStage,
    selectedStage,
    understoodStageIds,
    skippedGateStageIds,
    passedBossStages,
    dailyMetrics,
    selectedStageBriefing,
    completedCount,
    todayKey,
    effectiveSettings,
    enforcement,
    targetSeconds,
    onlineMet,
    gateSeconds,
    gateRemainingSeconds,
    gateMet,
    roadmapForecast,
    curriculumCatalog,
    updateState,
    bumpSync,
  };
}
