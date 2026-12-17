import React from 'react';
import {
  ArrowRight, Award, BookOpen, CheckCircle2, FastForward, Lock, Trophy, Unlock,
} from 'lucide-react';
import { Badge, Button, useToast } from '../ui';
import { cn } from '../../lib/cn';
import {
  getStageTaskPhase,
  markStageGateSkipped,
  type StageBossRecord,
  type StageBriefingData,
} from '../../utils/stageBriefingBuilder';
import {
  getPaceWorkload,
  type DailyStageMetrics,
  type RoadmapStage,
  type StageSkill,
  type StageTask,
  type UserStageRoadmapState,
} from '../../services/stageRoadmapService';
import type { CustomLesson } from '../../services/customStudioService';
import { StageTaskItem } from './StageTaskItem';

interface StagePhasePlanProps {
  stage: RoadmapStage;
  briefing: StageBriefingData | null;
  roadmapState: UserStageRoadmapState;
  isActiveStage: boolean;
  todayAutoSkills: Set<StageSkill>;
  understoodStageIds: string[];
  skippedGateStageIds: string[];
  passedBossStages: Record<string, StageBossRecord>;
  dailyMetrics: DailyStageMetrics;
  studioLessons: CustomLesson[];
  userId: string | undefined;
  onToggleTask: (taskId: string) => void;
  onPlayLesson: (lesson: CustomLesson, taskId: string) => void;
  /** Opens `/roadmap/stage/:id/<path>` for the stage */
  onStartSession: (path: string) => void;
  onLeave: () => void;
  onGateSkipped: () => void;
}

/** 4-Phase 20–30 Min Daily Study Blueprint Strip */
export const StagePhasePlan: React.FC<StagePhasePlanProps> = ({
  stage: selectedStage,
  briefing: selectedStageBriefing,
  roadmapState,
  isActiveStage,
  todayAutoSkills,
  understoodStageIds,
  skippedGateStageIds,
  passedBossStages,
  dailyMetrics,
  studioLessons,
  userId,
  onToggleTask,
  onPlayLesson,
  onStartSession,
  onLeave,
  onGateSkipped,
}) => {
  const { toast } = useToast();
  const stageCompleted = Boolean(roadmapState.completedStages[selectedStage.id]);
  const isTaskDone = (t: StageTask) =>
    roadmapState.completedTaskIds.includes(t.id) ||
    (isActiveStage && todayAutoSkills.has(t.skill));

  const studyTasks = selectedStage.tasks.filter(
    (t) => getStageTaskPhase(t) === 'study',
  );
  const practiceTasks = selectedStage.tasks.filter(
    (t) => getStageTaskPhase(t) === 'practice',
  );
  const isCustomAuthoredStage = Boolean(
    roadmapState.activeMode === 'custom' &&
      roadmapState.customConfig?.stageOverrides?.[selectedStage.stageNumber]
        ?.replaceBaseTasks,
  );
  const orderedTasks = isCustomAuthoredStage
    ? selectedStage.tasks
    : [...studyTasks, ...practiceTasks];

  const isBriefingUnderstood =
    stageCompleted || understoodStageIds.includes(selectedStage.id);
  const isGateSkipped =
    stageCompleted || skippedGateStageIds.includes(selectedStage.id);
  const allStudyTasksDone = studyTasks.every(isTaskDone);
  const allPracticeTasksDone = practiceTasks.every(isTaskDone);
  const bossRecord = passedBossStages[selectedStage.id] ?? null;

  const isPracticeUnlocked =
    stageCompleted ||
    isCustomAuthoredStage ||
    isGateSkipped ||
    (isBriefingUnderstood && (studyTasks.length === 0 || allStudyTasksDone));

  const isBossUnlocked =
    stageCompleted ||
    Boolean(bossRecord) ||
    (isPracticeUnlocked && allPracticeTasksDone);

  const firstPendingTask = orderedTasks.find((t) => !isTaskDone(t));

  const renderTaskItem = (
    task: StageTask,
    stepNumber: number,
    locked: boolean,
    phase: 'study' | 'practice',
  ) => (
    <StageTaskItem
      key={task.id}
      task={task}
      stepNumber={stepNumber}
      locked={locked}
      phase={phase}
      stage={selectedStage}
      activeMode={roadmapState.activeMode}
      manualDone={roadmapState.completedTaskIds.includes(task.id)}
      autoDone={isActiveStage && todayAutoSkills.has(task.skill)}
      firstPendingTaskId={firstPendingTask?.id}
      isGateSkipped={isGateSkipped}
      studioLessons={studioLessons}
      onToggleTask={onToggleTask}
      onStartSession={onStartSession}
      onPlayLesson={onPlayLesson}
      onLeave={onLeave}
    />
  );

  if (isCustomAuthoredStage) {
    const doneCustomCount = selectedStage.tasks.filter(isTaskDone).length;
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-primary-fg">
            📘 Bài học trong Buổi này ({doneCustomCount}/{selectedStage.tasks.length})
          </span>
          <Badge
            tone={
              doneCustomCount === selectedStage.tasks.length &&
              selectedStage.tasks.length > 0
                ? 'success'
                : 'neutral'
            }
            className="tabular"
          >
            {doneCustomCount === selectedStage.tasks.length &&
            selectedStage.tasks.length > 0
              ? '✓ Đã xong toàn bộ bài'
              : 'Bấm Học ngay hoặc tích tròn sau khi học xong'}
          </Badge>
        </div>
        <ul className="space-y-2">
          {selectedStage.tasks.map((task, idx) =>
            renderTaskItem(
              task,
              idx + 1,
              false,
              getStageTaskPhase(task),
            ),
          )}
        </ul>
      </div>
    );
  }

  const stageWorkload = getPaceWorkload(selectedStage.minOnlineMinutes);
  const [phase1Min, phase2Min, phase3Min, phase4Min] = stageWorkload.phaseMinutes;
  const masteryOpts = selectedStageBriefing
    ? stageWorkload.masteryOptions.filter(
        (n) => n <= selectedStageBriefing.masteryQuestions.length,
      )
    : [];
  const masteryMinOpt =
    masteryOpts[0] ??
    Math.min(
      stageWorkload.masteryDefault,
      selectedStageBriefing?.masteryQuestions.length ?? 0,
    );
  const masteryMaxOpt =
    masteryOpts[masteryOpts.length - 1] ??
    Math.min(
      stageWorkload.masteryOptions[stageWorkload.masteryOptions.length - 1] ?? 10,
      selectedStageBriefing?.masteryQuestions.length ?? 0,
    );

  return (
    <div className="space-y-4">
      {/* Visual 4-Phase Stepper Strip scaled to the selected daily pace */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          {
            label: '1. Nạp Từ/Kanji',
            sub: `~${phase1Min}p`,
            done: studyTasks.length === 0 || allStudyTasksDone,
          },
          {
            label: '2. Tips & Dấu hiệu',
            sub: `~${phase2Min}p`,
            done: isBriefingUnderstood,
          },
          {
            label: '3. Thực chiến',
            sub: `~${phase3Min}p`,
            done: practiceTasks.length === 0 || allPracticeTasksDone,
          },
          {
            label: '4. Chốt Màn 100%',
            sub: `~${phase4Min}p`,
            done: stageCompleted || Boolean(bossRecord),
          },
        ].map((ph) => (
          <div
            key={ph.label}
            className={cn(
              'flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold',
              ph.done
                ? 'border-success-line bg-success-soft/35 text-success-fg'
                : 'border-line bg-surface-2/60 text-muted',
            )}
          >
            <span className="truncate">{ph.label}</span>
            <span className="shrink-0 opacity-80">{ph.done ? '✓' : ph.sub}</span>
          </div>
        ))}
      </div>

      {/* CHẶNG 1: Từ vựng & Kanji */}
      {studyTasks.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-primary-fg">
              📘 Chặng 1 · Từ vựng &amp; Kanji ({studyTasks.filter(isTaskDone).length}/{studyTasks.length})
            </span>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <Badge
                tone={dailyMetrics.vocabIds.length >= stageWorkload.vocabCount ? 'success' : 'neutral'}
                className="tabular"
              >
                Từ: {Math.min(dailyMetrics.vocabIds.length, stageWorkload.vocabCount)}/{stageWorkload.vocabCount}
              </Badge>
              <Badge
                tone={dailyMetrics.kanjiIds.length >= stageWorkload.kanjiCount ? 'success' : 'neutral'}
                className="tabular"
              >
                Kanji: {Math.min(dailyMetrics.kanjiIds.length, stageWorkload.kanjiCount)}/{stageWorkload.kanjiCount}
              </Badge>
            </div>
          </div>
          <ul className="space-y-1.5">
            {studyTasks.map((task, idx) =>
              renderTaskItem(task, idx + 1, false, 'study'),
            )}
          </ul>
        </div>
      )}

      {/* CHẶNG 2: Tips & Dấu hiệu */}
      {!isCustomAuthoredStage && selectedStageBriefing && (
        <div className="space-y-1.5">
          <span className="text-xs font-bold text-primary-fg">
            📖 Chặng 2 · Tips &amp; Dấu hiệu ({isBriefingUnderstood ? '1/1' : '0/1'})
          </span>
          <div
            className={cn(
              'flex flex-col gap-2 rounded-xl border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between',
              isBriefingUnderstood
                ? 'border-success-line bg-success-soft/45'
                : 'border-primary/45 bg-primary-soft/20',
            )}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-lg',
                  isBriefingUnderstood
                    ? 'bg-success-soft text-success-fg'
                    : 'bg-primary-soft text-primary-fg',
                )}
              >
                {isBriefingUnderstood ? (
                  <CheckCircle2 className="size-4" aria-hidden />
                ) : (
                  <BookOpen className="size-4" aria-hidden />
                )}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      'text-sm font-semibold',
                      isBriefingUnderstood ? 'text-muted line-through' : 'text-fg',
                    )}
                  >
                    Tips, Dấu hiệu &amp; Bẫy ○/×
                  </span>
                  <Badge tone={isBriefingUnderstood ? 'success' : 'primary'}>
                    {isBriefingUnderstood ? '✓ 100%' : '100%'}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  Đọc từng mẫu → {selectedStageBriefing.quickChecks.length} câu chốt hiểu
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant={isBriefingUnderstood ? 'secondary' : 'primary'}
              size="sm"
              className="shrink-0 self-end sm:self-center"
              rightIcon={<ArrowRight className="size-3.5" aria-hidden />}
              onClick={() => onStartSession('briefing')}
            >
              {isBriefingUnderstood ? 'Xem lại' : 'Đọc & Làm'}
            </Button>
          </div>
        </div>
      )}

      {/* CHẶNG 3: Thực chiến */}
      {practiceTasks.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-fg">
              {isPracticeUnlocked ? (
                <Unlock className="size-3.5 text-success-fg" aria-hidden />
              ) : (
                <Lock className="size-3.5 text-warning-fg" aria-hidden />
              )}
              ⚔️ Chặng 3 · Thực chiến ({practiceTasks.filter(isTaskDone).length}/{practiceTasks.length})
            </span>
            {!isPracticeUnlocked && (
              <button
                type="button"
                onClick={() => {
                  markStageGateSkipped(selectedStage.id, userId);
                  onGateSkipped();
                  toast({
                    title: 'Đã mở khóa Chặng 3!',
                    tone: 'info',
                  });
                }}
                className="cursor-pointer text-[11px] font-medium text-primary-fg underline decoration-primary/40 underline-offset-2 hover:opacity-80"
              >
                Mở nhanh Chặng 3
              </button>
            )}
          </div>

          <ul className="space-y-1.5">
            {practiceTasks.map((task, idx) =>
              renderTaskItem(
                task,
                studyTasks.length + idx + 1,
                !isPracticeUnlocked,
                'practice',
              ),
            )}
          </ul>
        </div>
      )}

      {/* CHẶNG 4: Chốt Màn 100% */}
      {!isCustomAuthoredStage &&
        selectedStageBriefing &&
        selectedStageBriefing.masteryQuestions.length > 0 && (
        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 text-xs font-bold text-fg">
            {bossRecord ? (
              <Trophy className="size-3.5 text-success-fg" aria-hidden />
            ) : isBossUnlocked ? (
              <Award className="size-3.5 text-sakura" aria-hidden />
            ) : (
              <Lock className="size-3.5 text-muted" aria-hidden />
            )}
            🏆 Chặng 4 · Chốt Màn (
            {masteryMinOpt === masteryMaxOpt
              ? `${masteryMaxOpt} câu`
              : `chọn ${masteryMinOpt}–${masteryMaxOpt} câu`}
            )
          </span>
          <div
            className={cn(
              'flex flex-col gap-2 rounded-xl border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between',
              bossRecord
                ? 'border-success-line bg-success-soft/45'
                : isBossUnlocked
                  ? 'border-sakura/50 bg-sakura-soft/20'
                  : 'border-line bg-surface-2/40',
            )}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    'text-sm font-semibold',
                    bossRecord ? 'text-muted line-through' : 'text-fg',
                  )}
                >
                  Mini-Test tổng hợp
                </span>
                {bossRecord ? (
                  <Badge tone="success">
                    ✓ {bossRecord.accuracyPct}%{bossRecord.isJumpPass ? ' · Nhảy cóc' : ''}
                  </Badge>
                ) : (
                  <Badge tone="sakura">Đúng 100%</Badge>
                )}
              </div>
              <p className="text-xs text-muted">
                Từ vựng · Kanji · Ngữ pháp — sai làm lại tới đúng
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
              {isBossUnlocked || bossRecord ? (
                <Button
                  type="button"
                  variant={bossRecord ? 'secondary' : 'primary'}
                  size="sm"
                  rightIcon={<ArrowRight className="size-3.5" aria-hidden />}
                  onClick={() => onStartSession('mastery')}
                >
                  {bossRecord ? 'Làm lại' : 'Chốt Màn'}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  leftIcon={<FastForward className="size-3.5" aria-hidden />}
                  onClick={() => onStartSession('mastery?mode=jump')}
                >
                  Nhảy cóc
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
