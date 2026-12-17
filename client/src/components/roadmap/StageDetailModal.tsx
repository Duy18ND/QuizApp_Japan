import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { Badge, Button, Modal, ProgressBar } from '../ui';
import {
  persistActiveStageSession,
  type StageBossRecord,
  type StageBriefingData,
} from '../../utils/stageBriefingBuilder';
import { formatVietnameseDateWithWeekday } from '../../services/notificationService';
import {
  formatMmSs,
  type DailyStageMetrics,
  type RoadmapStage,
  type StageSkill,
  type UserStageRoadmapState,
} from '../../services/stageRoadmapService';
import type { CustomLesson } from '../../services/customStudioService';
import type { StudyLevel } from '../../services/userLevelService';
import { resolveStageStars } from './roadmapPageHelpers';
import { StagePhasePlan } from './StagePhasePlan';

interface StageDetailModalProps {
  stage: RoadmapStage | null;
  briefing: StageBriefingData | null;
  roadmapState: UserStageRoadmapState;
  activeStageId: string | undefined;
  todayAutoSkills: Set<StageSkill>;
  passedBossStages: Record<string, StageBossRecord>;
  understoodStageIds: string[];
  skippedGateStageIds: string[];
  dailyMetrics: DailyStageMetrics;
  studioLessons: CustomLesson[];
  requiredMinutes: number;
  todayOnlineSeconds: number;
  gateSeconds: number;
  gateMet: boolean;
  gateRemainingSeconds: number;
  totalStages: number;
  level: StudyLevel;
  textbookId: string;
  userId: string | undefined;
  onClose: () => void;
  onComplete: (stage: RoadmapStage) => void;
  onToggleTask: (taskId: string) => void;
  onPlayLesson: (lesson: CustomLesson, taskId: string) => void;
  onGateSkipped: () => void;
}

/** Stage Detail & Unlock Modal */
export const StageDetailModal: React.FC<StageDetailModalProps> = ({
  stage: selectedStage,
  briefing: selectedStageBriefing,
  roadmapState,
  activeStageId,
  todayAutoSkills,
  passedBossStages,
  understoodStageIds,
  skippedGateStageIds,
  dailyMetrics,
  studioLessons,
  requiredMinutes,
  todayOnlineSeconds,
  gateSeconds,
  gateMet,
  gateRemainingSeconds,
  totalStages,
  level,
  textbookId,
  userId,
  onClose,
  onComplete,
  onToggleTask,
  onPlayLesson,
  onGateSkipped,
}) => {
  const navigate = useNavigate();

  const startSession = (stage: RoadmapStage, path: string) => {
    persistActiveStageSession({
      stage,
      level,
      textbookId,
    });
    onClose();
    navigate(`/roadmap/stage/${encodeURIComponent(stage.id)}/${path}`, {
      state: {
        stage,
        level,
        textbookId,
      },
    });
  };

  return (
    <Modal
      open={Boolean(selectedStage)}
      onClose={onClose}
      size="lg"
      title={
        selectedStage
          ? `Màn ${selectedStage.stageNumber} · ${selectedStage.title}`
          : ''
      }
      description={
        selectedStage
          ? `${formatVietnameseDateWithWeekday(selectedStage.scheduledDate)} · ${selectedStage.theme}`
          : undefined
      }
      footer={
        selectedStage && (
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
            >
              Đóng
            </Button>
            {roadmapState.completedStages[selectedStage.id] ? (
              <Badge tone="success" className="px-3 py-1.5 text-xs">
                <CheckCircle2 className="size-4" aria-hidden />
                Đã hoàn thành ({resolveStageStars(selectedStage, roadmapState, passedBossStages)}★)
              </Badge>
            ) : (
              (() => {
                const isActiveSelected = activeStageId === selectedStage.id;
                const doneTaskCount = selectedStage.tasks.filter(
                  (t) =>
                    roadmapState.completedTaskIds.includes(t.id) ||
                    (isActiveSelected && todayAutoSkills.has(t.skill)),
                ).length;
                const allTasksChecked = doneTaskCount === selectedStage.tasks.length;
                const isCustomAuthoredStage = Boolean(
                  roadmapState.activeMode === 'custom' &&
                    roadmapState.customConfig?.stageOverrides?.[selectedStage.stageNumber]
                      ?.replaceBaseTasks,
                );
                const bossRecord = passedBossStages[selectedStage.id] ?? null;
                const hasMasteryQuiz = Boolean(
                  !isCustomAuthoredStage &&
                    selectedStageBriefing &&
                    selectedStageBriefing.masteryQuestions.length > 0,
                );
                const bossSatisfied = !hasMasteryQuiz || Boolean(bossRecord);
                const canComplete =
                  Boolean(bossRecord?.isJumpPass) ||
                  (isCustomAuthoredStage
                    ? allTasksChecked
                    : gateMet && allTasksChecked && bossSatisfied);
                const hasNextStage = selectedStage.stageNumber < totalStages;
                return (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!canComplete}
                    leftIcon={<Sparkles className="size-4" aria-hidden />}
                    onClick={() => onComplete(selectedStage)}
                  >
                    {canComplete
                      ? hasNextStage
                        ? `Hoàn thành & Mở khóa Màn ${selectedStage.stageNumber + 1}`
                        : 'Hoàn thành Màn cuối cùng'
                      : !allTasksChecked
                        ? isCustomAuthoredStage
                          ? `Hoàn thành ${doneTaskCount}/${selectedStage.tasks.length} bài trước`
                          : 'Hoàn thành Chặng 1 → 3 trước'
                        : !bossSatisfied
                          ? 'Vượt Chốt Màn Chặng 4 (100%)'
                          : `Còn thiếu ${formatMmSs(gateRemainingSeconds)} online`}
                  </Button>
                );
              })()
            )}
          </>
        )
      }
    >
      {selectedStage && (
        <div className="space-y-4">
          {/* Condition 1: Daily Online Time Gate */}
          <div className="rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="flex items-center gap-1.5 font-semibold text-fg">
                <Clock className="size-4 text-primary-fg" aria-hidden />
                Online hôm nay ({requiredMinutes}p)
              </span>
              <Badge tone={gateMet ? 'success' : 'warning'} className="tabular">
                {gateMet
                  ? `Đạt (${formatMmSs(todayOnlineSeconds)})`
                  : `${formatMmSs(todayOnlineSeconds)} / ${requiredMinutes}:00`}
              </Badge>
            </div>
            <ProgressBar
              value={Math.min(todayOnlineSeconds, gateSeconds)}
              max={gateSeconds}
              tone={gateMet ? 'success' : 'primary'}
              size="sm"
              label="Thời gian online để mở khóa màn"
            />
          </div>

          <StagePhasePlan
            stage={selectedStage}
            briefing={selectedStageBriefing}
            roadmapState={roadmapState}
            isActiveStage={activeStageId === selectedStage.id}
            todayAutoSkills={todayAutoSkills}
            understoodStageIds={understoodStageIds}
            skippedGateStageIds={skippedGateStageIds}
            passedBossStages={passedBossStages}
            dailyMetrics={dailyMetrics}
            studioLessons={studioLessons}
            userId={userId}
            onToggleTask={onToggleTask}
            onPlayLesson={onPlayLesson}
            onStartSession={(path) => startSession(selectedStage, path)}
            onLeave={onClose}
            onGateSkipped={onGateSkipped}
          />
        </div>
      )}
    </Modal>
  );
};
