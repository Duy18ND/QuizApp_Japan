import type { Dispatch, SetStateAction } from 'react';
import { useToast } from '../components/ui';
import { syncRoadmapConfigSlotToSchedule } from '../services/unifiedScheduleService';
import { resolveActiveVocabTextbook } from '../data/vocabTextbooks';
import {
  buildConfigFromCommunityEntry,
  type CommunityRoadmapEntry,
} from '../data/roadmapTemplates';
import { addDaysToDateKey, type StudyScheduleConfig } from '../services/notificationService';
import {
  cloneFixedRoadmapToCustom,
  completeStageAndUnlockNext,
  computeStartDateToAlignStageWithToday,
  formatShortDayMonth,
  getDailySessions,
  loadStageRoadmapState,
  type CustomRoadmapConfig,
  type RoadmapMode,
  type RoadmapStage,
} from '../services/stageRoadmapService';
import { stopSharingDeletedRoadmap } from '../services/sharedRoadmapService';
import { removeRoadmapMember } from '../services/roadmapReportService';
import {
  loadCustomStudioState,
  saveCustomStudioState,
  type CustomLesson,
} from '../services/customStudioService';
import type { AuthUser } from '../store/slices/authSlice';
import type { StudyLevel } from '../services/userLevelService';
import type { useStageRoadmapData } from './useStageRoadmapData';

type RoadmapData = ReturnType<typeof useStageRoadmapData>;

interface StageRoadmapActionsInput
  extends Pick<
    RoadmapData,
    | 'roadmapState'
    | 'todaySession'
    | 'todayAutoSkills'
    | 'todayOnlineSeconds'
    | 'guestPreferredLevel'
    | 'stages'
    | 'activeStage'
    | 'passedBossStages'
    | 'todayKey'
    | 'effectiveSettings'
    | 'updateState'
    | 'bumpSync'
  > {
  user: AuthUser | null;
  studyLevel: StudyLevel | null;
  studyTextbookId: string | null;
  setViewTab: Dispatch<SetStateAction<RoadmapMode>>;
  setUnifiedSchedule: Dispatch<SetStateAction<StudyScheduleConfig>>;
  setSelectedStageId: Dispatch<SetStateAction<string | null>>;
  setGalleryOpen: Dispatch<SetStateAction<boolean>>;
  setBuilderOpen: Dispatch<SetStateAction<boolean>>;
  setWizardEditingConfig: Dispatch<SetStateAction<CustomRoadmapConfig | null>>;
}

/** Handlers of the Stage Roadmap page that change the saved roadmap or studio lessons. */
export function useStageRoadmapActions({
  user,
  studyLevel,
  studyTextbookId,
  roadmapState,
  todaySession,
  todayAutoSkills,
  todayOnlineSeconds,
  guestPreferredLevel,
  stages,
  activeStage,
  passedBossStages,
  todayKey,
  effectiveSettings,
  updateState,
  bumpSync,
  setViewTab,
  setUnifiedSchedule,
  setSelectedStageId,
  setGalleryOpen,
  setBuilderOpen,
  setWizardEditingConfig,
}: StageRoadmapActionsInput) {
  const { toast } = useToast();

  const handleModeChange = (nextTab: RoadmapMode) => {
    if (nextTab === 'custom' && !roadmapState.customConfig) {
      setViewTab('custom');
      return;
    }
    setViewTab(nextTab);
    updateState({ ...roadmapState, activeMode: nextTab });
  };

  const handleCloneFixedToCustom = () => {
    const fixedLevel: StudyLevel = studyLevel ?? guestPreferredLevel ?? 'N5';
    const fixedBook = resolveActiveVocabTextbook(
      fixedLevel,
      user?.id,
      fixedLevel === studyLevel ? studyTextbookId : null,
    );
    const { config, nextCompletedStages, preservedCount } = cloneFixedRoadmapToCustom({
      state: roadmapState,
      level: fixedLevel,
      textbookId: fixedBook.id,
      bookShortTitle: fixedBook.shortTitle,
    });
    updateState({
      ...roadmapState,
      activeMode: 'custom',
      customConfig: config,
      customRoadmaps: [...roadmapState.customRoadmaps, config],
      activeCustomRoadmapId: config.id,
      completedStages: nextCompletedStages,
    });
    setViewTab('custom');
    toast({
      title:
        preservedCount > 0
          ? `Đã nhân bản "${config.name}" và giữ nguyên ${preservedCount} Màn đã học!`
          : `Đã nhân bản "${config.name}" sang Lộ trình riêng để bạn tùy chỉnh từng Màn!`,
      tone: 'success',
    });
  };

  const handleSaveCommunityRoadmap = (entry: CommunityRoadmapEntry) => {
    const config = buildConfigFromCommunityEntry(entry, todayKey);
    updateState({
      ...roadmapState,
      activeMode: 'custom',
      customConfig: config,
      customRoadmaps: [...roadmapState.customRoadmaps, config],
      activeCustomRoadmapId: config.id,
    });
    setViewTab('custom');
    setGalleryOpen(false);
    toast({
      title: `Đã lưu lộ trình "${entry.name}" (${entry.totalStages} buổi) vào Lộ trình riêng!`,
      tone: 'success',
    });
  };

  const handleSaveSingleStudioLesson = (lesson: CustomLesson) => {
    const currentStudio = loadCustomStudioState(user?.id);
    const mergedMap = new Map<string, CustomLesson>();
    mergedMap.set(lesson.id, lesson);
    for (const l of currentStudio.lessons) {
      if (!mergedMap.has(l.id)) mergedMap.set(l.id, l);
    }
    saveCustomStudioState(
      {
        ...currentStudio,
        lessons: Array.from(mergedMap.values()),
      },
      user?.id,
    );
    bumpSync();
  };

  const handleDeleteStudioLesson = (lessonId: string) => {
    const currentStudio = loadCustomStudioState(user?.id);
    saveCustomStudioState(
      { ...currentStudio, lessons: currentStudio.lessons.filter((l) => l.id !== lessonId) },
      user?.id,
    );
    bumpSync();
    toast({ title: 'Đã xóa bài.', tone: 'info' });
  };

  const handleCommitAiJsonRoadmap = ({
    config,
    lessons,
  }: {
    config: CustomRoadmapConfig;
    lessons: CustomLesson[];
  }) => {
    if (lessons.length > 0) {
      const currentStudio = loadCustomStudioState(user?.id);
      const mergedMap = new Map<string, CustomLesson>();
      for (const l of currentStudio.lessons) mergedMap.set(l.id, l);
      for (const l of lessons) mergedMap.set(l.id, l);
      saveCustomStudioState(
        {
          ...currentStudio,
          lessons: Array.from(mergedMap.values()),
        },
        user?.id,
      );
    }

    const existingList = roadmapState.customRoadmaps ?? [];
    const existsIdx = existingList.findIndex((item) => item.id === config.id);
    const nextRoadmaps =
      existsIdx >= 0
        ? existingList.map((item, idx) => (idx === existsIdx ? config : item))
        : [...existingList, config];

    updateState({
      ...roadmapState,
      activeMode: 'custom',
      customConfig: config,
      customRoadmaps: nextRoadmaps,
      activeCustomRoadmapId: config.id,
    });
    if (config.notificationsEnabled && config.reminderTime) {
      void syncRoadmapConfigSlotToSchedule(
        {
          time: config.reminderTime,
          label: config.name,
          weekdays: config.studyWeekdays,
          repeatMinutes: config.repeatIntervalMinutes,
          enabled: true,
        },
        user?.id,
      ).then((updated) => setUnifiedSchedule(updated));
    }
    setViewTab('custom');
    setWizardEditingConfig(null);
    toast({
      title:
        existsIdx >= 0
          ? `Đã cập nhật lộ trình "${config.name}" (${config.totalStages} buổi)!`
          : lessons.length > 0
            ? `Đã tạo "${config.name}" (${config.totalStages} buổi · ${lessons.length} bộ bài tự tạo)!`
            : `Đã tạo lộ trình "${config.name}" (${config.totalStages} buổi)!`,
      tone: 'success',
    });
  };

  const handleSaveCustomRoadmap = (cleanConfig: CustomRoadmapConfig) => {
    const existingList = roadmapState.customRoadmaps ?? [];
    const existsIdx = existingList.findIndex((item) => item.id === cleanConfig.id);
    const nextRoadmaps =
      existsIdx >= 0
        ? existingList.map((item, idx) => (idx === existsIdx ? cleanConfig : item))
        : [...existingList, cleanConfig];

    updateState({
      ...roadmapState,
      activeMode: 'custom',
      customConfig: cleanConfig,
      customRoadmaps: nextRoadmaps,
      activeCustomRoadmapId: cleanConfig.id,
    });
    if (cleanConfig.notificationsEnabled && cleanConfig.reminderTime) {
      void syncRoadmapConfigSlotToSchedule(
        {
          time: cleanConfig.reminderTime,
          label: cleanConfig.name,
          weekdays: cleanConfig.studyWeekdays,
          repeatMinutes: cleanConfig.repeatIntervalMinutes,
          enabled: true,
        },
        user?.id,
      ).then((updated) => setUnifiedSchedule(updated));
    }
    setViewTab('custom');
    setBuilderOpen(false);
    toast({
      title: `Đã lưu "${cleanConfig.name}" (${cleanConfig.totalStages} màn)`,
      tone: 'success',
    });
  };

  const handleSelectCustomRoadmap = (roadmapId: string) => {
    const found = roadmapState.customRoadmaps.find((item) => item.id === roadmapId);
    if (!found) return;
    updateState({
      ...roadmapState,
      activeMode: 'custom',
      customConfig: found,
      activeCustomRoadmapId: found.id,
    });
    setViewTab('custom');
  };

  const handleDeleteCustomRoadmap = (roadmapId: string) => {
    const removed = roadmapState.customRoadmaps.find((item) => item.id === roadmapId);
    if (user) {
      // its own code stops working; a joined roadmap stops receiving this learner's progress
      void stopSharingDeletedRoadmap(roadmapId, user.id);
      if (removed?.sharedCode) void removeRoadmapMember(removed.sharedCode, user.id);
    }
    const remaining = roadmapState.customRoadmaps.filter((item) => item.id !== roadmapId);
    const nextActive = remaining[0] ?? null;
    updateState({
      ...roadmapState,
      activeMode: nextActive ? 'custom' : 'fixed',
      customConfig: nextActive,
      customRoadmaps: remaining,
      activeCustomRoadmapId: nextActive?.id ?? null,
    });
    if (!nextActive) setViewTab('fixed');
    toast({ title: 'Đã xóa lộ trình tự tạo', tone: 'info' });
  };

  const updateActiveCustomConfig = (updater: (cfg: CustomRoadmapConfig) => CustomRoadmapConfig) => {
    if (!roadmapState.customConfig) return;
    const updatedCfg = updater(roadmapState.customConfig);
    const nextRoadmaps = roadmapState.customRoadmaps.map((item) =>
      item.id === updatedCfg.id ? updatedCfg : item,
    );
    updateState({
      ...roadmapState,
      customConfig: updatedCfg,
      customRoadmaps: nextRoadmaps.length > 0 ? nextRoadmaps : [updatedCfg],
      activeCustomRoadmapId: updatedCfg.id,
    });
  };

  const handleShiftScheduleOneDay = () => {
    if (roadmapState.activeMode === 'custom' && roadmapState.customConfig) {
      updateActiveCustomConfig((cfg) => ({
        ...cfg,
        startDate: addDaysToDateKey(cfg.startDate, 1),
      }));
    } else {
      updateState({
        ...roadmapState,
        fixedStartDate: addDaysToDateKey(roadmapState.fixedStartDate, 1),
      });
    }
    toast({ title: 'Đã dời lịch toàn bộ các màn thêm 1 ngày', tone: 'info' });
  };

  const handleSyncScheduleToToday = () => {
    const activeIdx = activeStage ? Math.max(0, stages.findIndex((s) => s.id === activeStage.id)) : 0;
    const alignedStartDate = computeStartDateToAlignStageWithToday(
      activeIdx,
      effectiveSettings.studyWeekdays,
      todayKey,
      getDailySessions(effectiveSettings.dailyMinutesTarget).count,
    );
    if (roadmapState.activeMode === 'custom' && roadmapState.customConfig) {
      updateActiveCustomConfig((cfg) => ({
        ...cfg,
        startDate: alignedStartDate,
      }));
    } else {
      updateState({
        ...roadmapState,
        fixedStartDate: alignedStartDate,
      });
    }
    toast({
      title: activeStage
        ? `Đã đồng bộ Timeline: Màn ${activeStage.stageNumber} đặt đúng vào Hôm nay (${formatShortDayMonth(todayKey)})!`
        : 'Đã đồng bộ Timeline học về Hôm nay!',
      tone: 'success',
    });
  };

  const handleToggleTask = (taskId: string) => {
    const latest = loadStageRoadmapState(user?.id);
    const exists = latest.completedTaskIds.includes(taskId);
    const nextTaskIds = exists
      ? latest.completedTaskIds.filter((id) => id !== taskId)
      : [...latest.completedTaskIds, taskId];
    updateState({ ...latest, completedTaskIds: nextTaskIds });
  };

  const handleCompleteStage = async (stage: RoadmapStage) => {
    const bossRecord = passedBossStages[stage.id] ?? null;
    const isActiveSelected = activeStage?.id === stage.id;
    const allTasksCompleted = stage.tasks.every(
      (t) =>
        roadmapState.completedTaskIds.includes(t.id) ||
        (isActiveSelected && todayAutoSkills.has(t.skill)),
    );
    await completeStageAndUnlockNext({
      state: roadmapState,
      stage,
      todayOnlineSeconds,
      userId: user?.id,
      allTasksCompleted,
      bossPassed: true,
      isJumpPass: Boolean(bossRecord?.isJumpPass),
    });
    bumpSync();
    setSelectedStageId(null);
    toast({
      title:
        todaySession.current < todaySession.total
          ? `Hoàn thành Màn ${stage.stageNumber}! Tiếp theo: phiên ${todaySession.current + 1}/${todaySession.total}.`
          : `Hoàn thành Màn ${stage.stageNumber}! Đã mở khóa Màn ${stage.stageNumber + 1} & tắt nhắc hôm nay.`,
      tone: 'success',
    });
  };

  return {
    handleModeChange,
    handleCloneFixedToCustom,
    handleSaveCommunityRoadmap,
    handleSaveSingleStudioLesson,
    handleDeleteStudioLesson,
    handleCommitAiJsonRoadmap,
    handleSaveCustomRoadmap,
    handleSelectCustomRoadmap,
    handleDeleteCustomRoadmap,
    updateActiveCustomConfig,
    handleShiftScheduleOneDay,
    handleSyncScheduleToToday,
    handleToggleTask,
    handleCompleteStage,
  };
}
