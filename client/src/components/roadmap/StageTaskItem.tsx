import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Circle, Lock } from 'lucide-react';
import { Badge, Button, useToast } from '../ui';
import { buttonStyles } from '../ui/styles';
import { cn } from '../../lib/cn';
import {
  getPaceWorkload,
  STAGE_SKILL_META,
  type RoadmapMode,
  type RoadmapStage,
  type StageTask,
} from '../../services/stageRoadmapService';
import type { CustomLesson } from '../../services/customStudioService';
import { describeStageTask, type StageSessionModeTarget } from './roadmapPageHelpers';

interface StageTaskItemProps {
  task: StageTask;
  stepNumber: number;
  locked: boolean;
  phase: 'study' | 'practice';
  stage: RoadmapStage;
  activeMode: RoadmapMode;
  manualDone: boolean;
  autoDone: boolean;
  firstPendingTaskId: string | undefined;
  isGateSkipped: boolean;
  studioLessons: CustomLesson[];
  onToggleTask: (taskId: string) => void;
  onStartSession: (modeTarget: StageSessionModeTarget) => void;
  onPlayLesson: (lesson: CustomLesson, taskId: string) => void;
  onLeave: () => void;
}

export const StageTaskItem: React.FC<StageTaskItemProps> = ({
  task,
  stepNumber,
  locked,
  phase,
  stage,
  activeMode,
  manualDone,
  autoDone,
  firstPendingTaskId,
  isGateSkipped,
  studioLessons,
  onToggleTask,
  onStartSession,
  onPlayLesson,
  onLeave,
}) => {
  const { toast } = useToast();
  const done = manualDone || autoDone;
  const isNextStep = !done && !locked && firstPendingTaskId === task.id;
  const skillMeta = STAGE_SKILL_META[task.skill];
  const { sessionModeTarget, compactTitle, compactSub } = describeStageTask(
    task,
    phase,
    activeMode,
    getPaceWorkload(stage.minOnlineMinutes),
  );

  return (
    <li
      className={cn(
        'flex flex-col gap-2 rounded-xl border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between',
        done
          ? 'border-success-line bg-success-soft/45'
          : locked
            ? 'border-line bg-surface-2/35 opacity-75'
            : isNextStep
              ? 'border-primary/60 bg-primary-soft/25 ring-1 ring-primary/20'
              : 'border-line bg-surface-2/50',
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {locked ? (
          <span
            title="Hoàn thành Chặng 1–2 để mở khóa"
            className="shrink-0 text-muted"
          >
            <Lock className="size-4" aria-hidden />
          </span>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (
                phase === 'practice' &&
                task.skill === 'quiz' &&
                !done &&
                !isGateSkipped &&
                activeMode !== 'custom'
              ) {
                toast({
                  title: 'Hãy hoàn thành Quiz 100% để tự động tích xanh!',
                  tone: 'info',
                });
                return;
              }
              onToggleTask(task.id);
            }}
            aria-pressed={done}
            aria-label={
              done
                ? `Bỏ đánh dấu ${compactTitle}`
                : `Đánh dấu hoàn thành ${compactTitle}`
            }
            className={cn(
              'shrink-0 cursor-pointer rounded-full transition-colors',
              done ? 'text-success-fg' : 'text-muted hover:text-primary-fg',
            )}
          >
            {done ? (
              <CheckCircle2 className="size-5" />
            ) : (
              <Circle className="size-5" />
            )}
          </button>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              tone={
                done
                  ? 'success'
                  : locked
                    ? 'neutral'
                    : isNextStep
                      ? 'primary'
                      : 'neutral'
              }
            >
              Bước {stepNumber}
            </Badge>
            <span
              className={cn(
                'text-sm font-semibold',
                done ? 'text-muted line-through' : 'text-fg',
              )}
            >
              {compactTitle}
            </span>
            <Badge tone={skillMeta.tone}>{skillMeta.label}</Badge>
            {isNextStep && <Badge tone="sakura">Tiếp theo</Badge>}
            <span className="text-xs text-muted">~{task.minutes}p</span>
          </div>
          <p className="mt-0.5 text-xs text-muted">{compactSub}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
        {locked ? (
          <Button type="button" variant="secondary" size="sm" disabled>
            <Lock className="size-3.5" aria-hidden />
            Mở sau Chặng 2
          </Button>
        ) : sessionModeTarget ? (
          (() => {
            const modeTarget = sessionModeTarget;
            const ctaLabel = done
              ? 'Ôn lại'
              : modeTarget === 'vocab' || modeTarget === 'kanji'
                ? 'Lật thẻ'
                : modeTarget === 'listening'
                  ? 'Nghe ngay'
                  : 'Học ngay';
            return (
              <Button
                type="button"
                variant={done ? 'secondary' : isNextStep ? 'primary' : 'soft'}
                size="sm"
                rightIcon={<ArrowRight className="size-3.5" aria-hidden />}
                onClick={() => onStartSession(modeTarget)}
              >
                {ctaLabel}
              </Button>
            );
          })()
        ) : (() => {
            const studioMatch = task.to.match(/^\/studio\?lesson=([^&]+)/);
            const inlineLesson = studioMatch
              ? studioLessons.find(
                  (l) => l.id === decodeURIComponent(studioMatch[1]),
                ) ?? null
              : null;
            if (inlineLesson) {
              return (
                <Button
                  type="button"
                  variant={done ? 'secondary' : isNextStep ? 'primary' : 'soft'}
                  size="sm"
                  rightIcon={<ArrowRight className="size-3.5" aria-hidden />}
                  onClick={() => onPlayLesson(inlineLesson, task.id)}
                >
                  {done
                    ? 'Ôn lại'
                    : inlineLesson.kind === 'quiz'
                      ? 'Làm Quiz'
                      : 'Học ngay'}
                </Button>
              );
            }
            return (
              <Link
                to={
                  task.to.startsWith('/vocabulary/quiz')
                    ? `${task.to}${task.to.includes('?') ? '&' : '?'}mastery=1&stage=${encodeURIComponent(stage.id)}`
                    : task.to
                }
                onClick={onLeave}
                className={buttonStyles({
                  variant: done ? 'secondary' : isNextStep ? 'primary' : 'soft',
                  size: 'sm',
                })}
              >
                {done ? 'Ôn lại' : phase === 'practice' ? 'Làm bài' : 'Học ngay'}
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            );
          })()}
      </div>
    </li>
  );
};
