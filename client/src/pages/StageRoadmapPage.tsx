import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  PageContainer,
  useToast,
} from '../components/ui';
import { StudyScheduleModal } from '../components/settings/StudyScheduleCard';
import {
  AiRoadmapJsonModal,
  type AiJsonModalTab,
} from '../components/roadmap/AiRoadmapJsonModal';
import {
  CreateRoadmapWizardModal,
  type WizardInitialMode,
} from '../components/roadmap/CreateRoadmapWizardModal';
import { CreateQuizModal } from '../components/roadmap/CreateQuizModal';
import { CustomLessonPlayerModal } from '../components/studio/CustomLessonPlayerModal';
import { useAuth } from '../context/auth-context';
import { useCurriculumSnapshot } from '../hooks/useCurriculumData';
import { ensureJlptCurriculumLoaded } from '../services/curriculumStore';
import { useQuizHistory } from '../services/quizHistoryService';
import { useAppSelector } from '../store/hooks';
import {
  getLocalDateKey,
  loadStudySchedule,
  type StudyScheduleConfig,
} from '../services/notificationService';
import {
  getBrowserNotificationPermission,
  type BrowserNotificationState,
} from '../services/pwaReminderService';
import {
  loadStageRoadmapState,
  type CustomRoadmapConfig,
  type RoadmapMode,
  type RoadmapStage,
} from '../services/stageRoadmapService';
import { useRoadmapImport } from '../hooks/useRoadmapImport';
import { useRoadmapShare } from '../hooks/useRoadmapShare';
import { useSharedRoadmapLatestAt } from '../hooks/useSharedRoadmapLatestAt';
import { ImportRoadmapModal } from '../components/roadmap/ImportRoadmapModal';
import { ShareRoadmapModal } from '../components/roadmap/ShareRoadmapModal';
import { RoadmapMembersModal } from '../components/roadmap/RoadmapMembersModal';
import { isDemoUserId } from '../services/sessionScope';
import type { CustomLesson } from '../services/customStudioService';
import { resolveStageStars as computeStageStars } from '../components/roadmap/roadmapPageHelpers';
import { StageDetailModal } from '../components/roadmap/StageDetailModal';
import { CustomRoadmapBuilderModal } from '../components/roadmap/CustomRoadmapBuilderModal';
import { CommunityRoadmapGalleryModal } from '../components/roadmap/CommunityRoadmapGalleryModal';
import { StageMapSection, type StageLayout } from '../components/roadmap/StageMapSection';
import { RoadmapTodayCard } from '../components/roadmap/RoadmapTodayCard';
import { RoadmapModeBar } from '../components/roadmap/RoadmapModeBar';
import { RoadmapSettingsModal } from '../components/roadmap/RoadmapSettingsModal';
import { DeleteRoadmapConfirmModal } from '../components/roadmap/DeleteRoadmapConfirmModal';
import { useStageRoadmapData } from '../hooks/useStageRoadmapData';
import { useStageRoadmapActions } from '../hooks/useStageRoadmapActions';
import { useUnifiedScheduleSync } from '../hooks/useUnifiedScheduleSync';
import { useSharedRoadmapActions } from '../hooks/useSharedRoadmapActions';
import { RoadmapPageHeader } from '../components/roadmap/RoadmapPageHeader';
import { CustomRoadmapEmptyState } from '../components/roadmap/CustomRoadmapEmptyState';

export const StageRoadmapPage: React.FC = () => {
  const { user, studyLevel, studyTextbookId } = useAuth();
  const isDemo = isDemoUserId(user?.id);
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const cmsSnapshot = useCurriculumSnapshot();
  const quizHistory = useQuizHistory();
  const kanjiProgress = useAppSelector((state) => state.kanji.progress);

  const [viewTab, setViewTab] = useState<RoadmapMode>(() =>
    loadStageRoadmapState(user?.id).activeMode,
  );
  const [stageLayout, setStageLayout] = useState<StageLayout>('map');
  const [notifPermission, setNotifPermission] = useState<BrowserNotificationState>(() =>
    getBrowserNotificationPermission(),
  );
  const [unifiedSchedule, setUnifiedSchedule] = useState<StudyScheduleConfig>(() =>
    loadStudySchedule(getLocalDateKey(), user?.id),
  );
  const [selectedStageId, setSelectedStageId] = useState<string | null>(
    () => searchParams.get('stage') || null,
  );
  const [builderOpen, setBuilderOpen] = useState(() => searchParams.get('create') === '1');
  const [builderIsNew] = useState(() => searchParams.get('create') === '1');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [updatingShared, setUpdatingShared] = useState(false);
  const [membersPlan, setMembersPlan] = useState<CustomRoadmapConfig | null>(null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  // `?new=wizard` / `?new=quiz` (links from the Studio page) open the creators directly
  const [wizardOpen, setWizardOpen] = useState(() => searchParams.get('new') === 'wizard');
  const [wizardInitialMode, setWizardInitialMode] = useState<WizardInitialMode>('choose');
  const [wizardEditingConfig, setWizardEditingConfig] = useState<CustomRoadmapConfig | null>(null);
  const [createQuizOpen, setCreateQuizOpen] = useState(() => searchParams.get('new') === 'quiz');
  const [deleteConfirmRoadmap, setDeleteConfirmRoadmap] = useState<CustomRoadmapConfig | null>(null);
  const [aiJsonModalOpen, setAiJsonModalOpen] = useState(false);
  const [aiJsonModalTab, setAiJsonModalTab] = useState<AiJsonModalTab>('prompt');
  const [inlinePlayingLesson, setInlinePlayingLesson] = useState<{
    lesson: CustomLesson;
    taskId: string;
  } | null>(null);

  useEffect(() => {
    void ensureJlptCurriculumLoaded();
  }, []);

  useEffect(() => {
    if (['create', 'import', 'code', 'stage'].some((key) => searchParams.has(key))) {
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      next.delete('import');
      next.delete('code');
      next.delete('stage');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const roadmapData = useStageRoadmapData({
    userId: user?.id,
    studyLevel,
    studyTextbookId,
    cmsSnapshot,
    quizHistory,
    kanjiProgress,
    selectedStageId,
  });
  const {
    roadmapState, studioState, todayOnlineSeconds, todaySession, todayAutoSkills,
    activeLevel, activeBook, stages, stageChunks, activeStage,
    selectedStage, understoodStageIds, skippedGateStageIds, passedBossStages, dailyMetrics,
    selectedStageBriefing, completedCount, todayKey, effectiveSettings, enforcement,
    targetSeconds, onlineMet, gateSeconds, gateRemainingSeconds, gateMet,
    roadmapForecast, curriculumCatalog, updateState, bumpSync,
  } = roadmapData;

  const activeSharedPlan = viewTab === 'custom' ? roadmapState.customConfig : null;
  const {
    handleModeChange, handleCloneFixedToCustom, handleSaveCommunityRoadmap,
    handleSaveSingleStudioLesson, handleDeleteStudioLesson, handleCommitAiJsonRoadmap,
    handleSaveCustomRoadmap, handleSelectCustomRoadmap, handleDeleteCustomRoadmap,
    updateActiveCustomConfig, handleShiftScheduleOneDay, handleSyncScheduleToToday,
    handleToggleTask, handleCompleteStage,
  } = useStageRoadmapActions({
    ...roadmapData,
    user, studyLevel, studyTextbookId,
    setViewTab, setUnifiedSchedule, setSelectedStageId, setGalleryOpen,
    setBuilderOpen, setWizardEditingConfig,
  });
  const { importSharedRoadmap, handleUpdateSharedRoadmap } = useSharedRoadmapActions({
    user, todayKey, activeSharedPlan, updateState, setViewTab, setUpdatingShared,
  });

  const handleOpenWizard = (initial: WizardInitialMode = 'composer') => {
    setWizardEditingConfig(null);
    setWizardInitialMode(initial);
    setWizardOpen(true);
  };

  const handleSaveQuizFromModal = (lesson: CustomLesson, openRoadmapAfter: boolean) => {
    handleSaveSingleStudioLesson(lesson);
    const count = lesson.quizItems?.length ?? 0;
    toast({
      title: openRoadmapAfter
        ? `Đã lưu bộ Quiz "${lesson.title}" (${count} câu) — hãy bấm + Thêm vào Buổi học!`
        : `Đã lưu bộ Quiz "${lesson.title}" (${count} câu) vào Kho bài của tôi!`,
      tone: 'success',
    });
    if (openRoadmapAfter) {
      handleOpenWizard('composer');
    }
  };

  const handleEditActiveCustomRoadmap = () => {
    if (!roadmapState.customConfig) return;
    setWizardEditingConfig(roadmapState.customConfig);
    setWizardInitialMode('composer');
    setWizardOpen(true);
  };

  const handleOpenAiJsonModal = (initial: AiJsonModalTab = 'prompt') => {
    setAiJsonModalTab(initial);
    setAiJsonModalOpen(true);
  };

  const share = useRoadmapShare(isDemo);
  const importer = useRoadmapImport({
    linkCode: searchParams.get('code') ?? searchParams.get('import') ?? '',
    roadmapState,
    todayKey,
    isDemo,
  });

  const handleClickShareRoadmap = () => {
    if (!roadmapState.customConfig) return;
    share.start(roadmapState.customConfig, user?.displayName, studioState.lessons);
  };

  const sharedLatestAt = useSharedRoadmapLatestAt(isDemo ? undefined : activeSharedPlan?.sharedCode);
  const sharedUpdateAvailable = sharedLatestAt > (activeSharedPlan?.sharedAt ?? 0);

  useUnifiedScheduleSync(user?.id, setUnifiedSchedule, setNotifPermission);

  const resolveStageStars = (stage: RoadmapStage): 0 | 1 | 2 | 3 =>
    computeStageStars(stage, roadmapState, passedBossStages);

  return (
    <PageContainer size="lg" className="max-w-5xl space-y-5 py-2">
      <RoadmapPageHeader
        isSignedIn={Boolean(user)}
        level={activeLevel}
        bookShortTitle={activeBook.shortTitle}
        unifiedSchedule={unifiedSchedule}
        notifPermission={notifPermission}
        onOpenSchedule={() => setScheduleModalOpen(true)}
      />

      <RoadmapTodayCard
        isCompletedToday={enforcement.isCompletedToday}
        todaySession={todaySession}
        activeStage={activeStage}
        gateMet={gateMet}
        gateRemainingSeconds={gateRemainingSeconds}
        dailyMinutesTarget={effectiveSettings.dailyMinutesTarget}
        todayOnlineSeconds={todayOnlineSeconds}
        targetSeconds={targetSeconds}
        onlineMet={onlineMet}
        roadmapForecast={roadmapForecast}
        completedCount={completedCount}
        totalStages={stages.length}
        showKanaStarterSwitch={activeLevel === 'N5' && viewTab === 'fixed'}
        includeKanaStarter={
          roadmapState.activeMode === 'custom' && roadmapState.customConfig
            ? Boolean(roadmapState.customConfig.includeKanaStarter)
            : Boolean(roadmapState.fixedIncludeKanaStarter)
        }
        onIncludeKanaStarterChange={(include) => {
          if (roadmapState.activeMode === 'custom' && roadmapState.customConfig) {
            updateActiveCustomConfig((cfg) => ({ ...cfg, includeKanaStarter: include }));
          } else {
            updateState({ ...roadmapState, fixedIncludeKanaStarter: include });
          }
        }}
        onOpenStage={setSelectedStageId}
      />

      <RoadmapModeBar
        viewTab={viewTab}
        onModeChange={handleModeChange}
        customRoadmaps={roadmapState.customRoadmaps}
        customConfig={roadmapState.customConfig}
        activeCustomRoadmapId={roadmapState.activeCustomRoadmapId}
        showSyncToday={Boolean(activeStage && activeStage.scheduledDate !== todayKey)}
        isDemo={isDemo}
        signedInUserId={user ? user.id : null}
        activeSharedPlan={activeSharedPlan}
        sharedUpdateAvailable={sharedUpdateAvailable}
        updatingShared={updatingShared}
        onCreate={() => handleOpenWizard('choose')}
        onOpenSettings={() => setSettingsModalOpen(true)}
        onClone={handleCloneFixedToCustom}
        onSyncToday={handleSyncScheduleToToday}
        onShift={handleShiftScheduleOneDay}
        onShare={handleClickShareRoadmap}
        onMembers={() => setMembersPlan(roadmapState.customConfig)}
        onExportJson={() => handleOpenAiJsonModal('export')}
        onEdit={handleEditActiveCustomRoadmap}
        onDelete={() => setDeleteConfirmRoadmap(roadmapState.customConfig)}
        onImport={() => importer.setOpen(true)}
        onSelectRoadmap={handleSelectCustomRoadmap}
        onUpdateShared={() => void handleUpdateSharedRoadmap()}
      />

      {/* Empty State when user opens "Lộ trình riêng (0)" */}
      {viewTab === 'custom' && !roadmapState.customConfig && (
        <CustomRoadmapEmptyState
          onCreate={() => handleOpenWizard('choose')}
          onClone={handleCloneFixedToCustom}
        />
      )}

      {/* Stage Map (Fixed / Custom) */}
      {viewTab === 'custom' && !roadmapState.customConfig ? null : (
        <StageMapSection
          stages={stages}
          stageChunks={stageChunks}
          layout={stageLayout}
          onLayoutChange={setStageLayout}
          completedStages={roadmapState.completedStages}
          activeStageId={activeStage?.id}
          todayKey={todayKey}
          level={activeLevel}
          getStars={resolveStageStars}
          onSelectStage={setSelectedStageId}
        />
      )}

      <RoadmapSettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        viewTab={viewTab}
        roadmapState={roadmapState}
        level={activeLevel}
        textbookId={activeBook.id}
        weekdays={effectiveSettings.studyWeekdays}
        stageCount={stages.length}
        completionLabel={roadmapForecast.estimatedCompletionLabel}
        updateState={updateState}
        updateActiveCustomConfig={updateActiveCustomConfig}
      />
      <StudyScheduleModal open={scheduleModalOpen} onClose={() => setScheduleModalOpen(false)} />

      <StageDetailModal
        stage={selectedStage}
        briefing={selectedStageBriefing}
        roadmapState={roadmapState}
        activeStageId={activeStage?.id}
        todayAutoSkills={todayAutoSkills}
        passedBossStages={passedBossStages}
        understoodStageIds={understoodStageIds}
        skippedGateStageIds={skippedGateStageIds}
        dailyMetrics={dailyMetrics}
        studioLessons={studioState.lessons}
        requiredMinutes={todaySession.requiredMinutes}
        todayOnlineSeconds={todayOnlineSeconds}
        gateSeconds={gateSeconds}
        gateMet={gateMet}
        gateRemainingSeconds={gateRemainingSeconds}
        totalStages={stages.length}
        level={activeLevel}
        textbookId={activeBook.id}
        userId={user?.id}
        onClose={() => setSelectedStageId(null)}
        onComplete={(stage) => void handleCompleteStage(stage)}
        onToggleTask={handleToggleTask}
        onPlayLesson={(lesson, taskId) => setInlinePlayingLesson({ lesson, taskId })}
        onGateSkipped={bumpSync}
      />

      <CustomRoadmapBuilderModal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        isNew={builderIsNew}
        defaultLevel={studyLevel ?? 'N3'}
        defaultTextbookId={studyTextbookId}
        userId={user?.id}
        todayKey={todayKey}
        onSave={handleSaveCustomRoadmap}
      />

      <CommunityRoadmapGalleryModal
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        onOpenImport={() => {
          setGalleryOpen(false);
          importer.setOpen(true);
        }}
        onSave={handleSaveCommunityRoadmap}
      />

      <ImportRoadmapModal importer={importer} onImport={importSharedRoadmap} />

      {membersPlan && user && (
        <RoadmapMembersModal
          planId={membersPlan.id}
          planName={membersPlan.name}
          userId={user.id}
          onClose={() => setMembersPlan(null)}
        />
      )}

      <ShareRoadmapModal share={share} plan={roadmapState.customConfig} />

      {/* Modal 1: Standalone Create Quiz with Skill Role (Từ vựng, Chữ Hán, Ngữ pháp...) */}
      <CreateQuizModal
        open={createQuizOpen}
        onClose={() => setCreateQuizOpen(false)}
        defaultLevel={activeLevel}
        onSaveQuiz={handleSaveQuizFromModal}
      />

      {/* Modal 2: Unified Visual Create / Edit Roadmap Builder */}
      <CreateRoadmapWizardModal
        open={wizardOpen}
        initialMode={wizardInitialMode}
        editingConfig={wizardEditingConfig}
        editingStages={wizardEditingConfig ? stages : []}
        onClose={() => {
          setWizardOpen(false);
          setWizardEditingConfig(null);
        }}
        defaultLevel={activeLevel}
        defaultTextbookId={activeBook.id}
        userId={user?.id}
        todayKey={todayKey}
        cmsSnapshot={cmsSnapshot}
        studioLessons={studioState.lessons}
        onSaveStudioLesson={handleSaveSingleStudioLesson}
        onDeleteStudioLesson={handleDeleteStudioLesson}
        onCommitRoadmap={handleCommitAiJsonRoadmap}
      />

      <DeleteRoadmapConfirmModal
        roadmap={deleteConfirmRoadmap}
        onCancel={() => setDeleteConfirmRoadmap(null)}
        onConfirm={(targetId) => {
          setDeleteConfirmRoadmap(null);
          handleDeleteCustomRoadmap(targetId);
        }}
      />

      {/* AI Prompt → JSON Input/Output Roadmap Modal (also handles Export Backup) */}
      <AiRoadmapJsonModal
        open={aiJsonModalOpen}
        initialTab={aiJsonModalTab}
        onClose={() => setAiJsonModalOpen(false)}
        defaultLevel={activeLevel}
        defaultTextbookId={activeBook.id}
        todayKey={todayKey}
        catalog={curriculumCatalog}
        customRoadmaps={roadmapState.customRoadmaps}
        activeCustomRoadmapId={roadmapState.activeCustomRoadmapId}
        studioLessons={studioState.lessons}
        onImportCommit={handleCommitAiJsonRoadmap}
      />

      {/* Inline Custom Lesson / Custom Quiz Player right inside Roadmap */}
      <CustomLessonPlayerModal
        lesson={inlinePlayingLesson?.lesson ?? null}
        onClose={() => setInlinePlayingLesson(null)}
        onMarkStudied={
          inlinePlayingLesson
            ? () => {
                if (!roadmapState.completedTaskIds.includes(inlinePlayingLesson.taskId)) {
                  handleToggleTask(inlinePlayingLesson.taskId);
                }
                toast({
                  title: `Đã hoàn thành "${inlinePlayingLesson.lesson.title}"!`,
                  tone: 'success',
                });
              }
            : undefined
        }
      />

    </PageContainer>
  );
};
