import React from 'react';
import { Check, Lock, Star } from 'lucide-react';
import { Badge, Card } from '../ui';
import { cn } from '../../lib/cn';
import {
  formatShortDayMonth,
  isStageUnlocked,
  type RoadmapStage,
  type StageCompletionRecord,
} from '../../services/stageRoadmapService';
import type { StudyLevel } from '../../services/userLevelService';

export type StageLayout = 'map' | 'days';

interface StageMapSectionProps {
  stages: RoadmapStage[];
  stageChunks: RoadmapStage[][];
  layout: StageLayout;
  onLayoutChange: (layout: StageLayout) => void;
  completedStages: Record<string, StageCompletionRecord>;
  activeStageId: string | undefined;
  todayKey: string;
  level: StudyLevel;
  getStars: (stage: RoadmapStage) => 0 | 1 | 2 | 3;
  onSelectStage: (stageId: string) => void;
}

/** Stage Map (Fixed / Custom): game map or 2-column day cards */
export const StageMapSection: React.FC<StageMapSectionProps> = ({
  stages,
  stageChunks,
  layout,
  onLayoutChange,
  completedStages,
  activeStageId,
  todayKey,
  level,
  getStars,
  onSelectStage,
}) => {
  return (
    <div className="space-y-4">
      {/* View Switcher: Game Map vs Clean 2-Column Day Cards (Mokumoku Style) */}
      <div className="flex justify-end">
        <div className="inline-flex rounded-xl border border-line bg-surface/85 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => onLayoutChange('map')}
            className={cn(
              'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
              layout === 'map'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-muted hover:text-fg',
            )}
          >
            Bản đồ
          </button>
          <button
            type="button"
            onClick={() => onLayoutChange('days')}
            className={cn(
              'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
              layout === 'days'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-muted hover:text-fg',
            )}
          >
            Danh sách
          </button>
        </div>
      </div>

      {layout === 'days' ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {stages.map((stage) => {
            const completion = completedStages[stage.id];
            const unlocked = isStageUnlocked(stage, stages, completedStages);
            const isCurrent = activeStageId === stage.id && !completion;
            return (
              <button
                key={stage.id}
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && onSelectStage(stage.id)}
                className={cn(
                  'flex flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition-all',
                  completion
                    ? 'cursor-pointer border-success-line bg-success-soft/25 hover:border-success-fg/60'
                    : isCurrent
                      ? 'cursor-pointer border-primary bg-surface/95 ring-2 ring-primary/25 hover:border-primary'
                      : unlocked
                        ? 'cursor-pointer border-line bg-surface/90 hover:border-primary/50 hover:bg-surface'
                        : 'cursor-not-allowed border-line bg-surface/55 opacity-60',
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={completion ? 'success' : isCurrent ? 'sakura' : 'neutral'}>
                        📅 Ngày {stage.stageNumber}
                      </Badge>
                      <Badge tone="primary">{level}</Badge>
                      {isCurrent && <Badge tone="sakura">Hôm nay</Badge>}
                    </div>
                    <span className="text-[11px] font-medium text-muted tabular">
                      {formatShortDayMonth(stage.scheduledDate)}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-fg sm:text-base">{stage.title}</h3>
                  <p className="line-clamp-2 text-xs text-muted">{stage.theme}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-xs text-muted">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>📖 {stage.tasks.length} nhiệm vụ + Chốt Màn</span>
                    <span>⏱ ~{stage.minOnlineMinutes}p</span>
                  </div>
                  {completion ? (
                    <span className="font-bold text-success-fg">✓ Đã xong ({getStars(stage)}★)</span>
                  ) : unlocked ? (
                    <span className="font-semibold text-primary-fg">Mở Task hôm nay →</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-muted">
                      <Lock className="size-3" aria-hidden />
                      Đang khóa
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
      <div className="space-y-5">
      {stageChunks.map((chunk, chunkIdx) => {
        const rawChunkNum = chunk[0]?.chunkNumber ?? chunkIdx + 1;
        const chunkNum = rawChunkNum;
        const firstNum = chunk[0]?.stageNumber ?? 1;
        const lastNum = chunk[chunk.length - 1]?.stageNumber ?? chunk.length;
        const doneInChunk = chunk.filter((s) =>
          Boolean(completedStages[s.id]),
        ).length;
        const row1 = chunk.slice(0, 5);
        const row2 = chunk.slice(5, 10);

        const renderNode = (stage: RoadmapStage) => {
          const completion = completedStages[stage.id];
          const unlocked = isStageUnlocked(stage, stages, completedStages);
          const isCurrent = activeStageId === stage.id && !completion;
          const isTodayScheduled = stage.scheduledDate === todayKey;
          const isOverdue = !completion && stage.scheduledDate < todayKey;
          const stars = getStars(stage);

          return (
            <div
              key={stage.id}
              className="relative z-10 flex flex-col items-center text-center"
            >
              {/* Floating Mascot / Today marker above current active node */}
              <div className="mb-1.5 flex h-6 items-center justify-center">
                {isCurrent ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary-soft px-2 py-0.5 text-[10px] font-bold text-primary-fg shadow-card">
                    <span lang="ja">問</span>
                    <span>{isTodayScheduled ? 'Hôm nay' : 'Đang học'}</span>
                  </span>
                ) : isOverdue && unlocked ? (
                  <Badge tone="warning" className="px-1.5 py-0 text-[10px]">
                    Trễ lịch
                  </Badge>
                ) : null}
              </div>

              {/* Circular Stage Medallion */}
              <button
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && onSelectStage(stage.id)}
                aria-label={
                  completion
                    ? `Màn ${stage.stageNumber} đã hoàn thành (${stars} sao) — Bấm để ôn lại`
                    : unlocked
                      ? `Mở Màn ${stage.stageNumber}: ${stage.title}`
                      : `Màn ${stage.stageNumber} đang khóa — Hoàn thành Màn ${stage.stageNumber - 1} để mở`
                }
                className={cn(
                  'group relative grid size-14 place-items-center rounded-full border-2 text-base font-bold transition-transform duration-150 sm:size-16 sm:text-lg',
                  completion
                    ? 'cursor-pointer border-success-line bg-success-soft text-success-fg hover:scale-105'
                    : isCurrent
                      ? 'cursor-pointer border-primary bg-primary text-on-primary ring-4 ring-primary/25 shadow-card hover:scale-105'
                      : unlocked
                        ? 'cursor-pointer border-primary/60 bg-surface text-primary-fg hover:scale-105 hover:bg-primary-soft'
                        : 'cursor-not-allowed border-line bg-surface-2 text-muted opacity-75',
                )}
              >
                {completion ? (
                  <Check className="size-6 stroke-[2.5]" aria-hidden />
                ) : unlocked ? (
                  <span className="tabular">{stage.stageNumber}</span>
                ) : (
                  <Lock className="size-5" aria-hidden />
                )}
              </button>

              {/* 3-Star Row */}
              <div className="mt-1.5 flex items-center gap-0.5" aria-hidden>
                {[1, 2, 3].map((idx) => (
                  <Star
                    key={idx}
                    className={cn(
                      'size-3.5',
                      idx <= stars
                        ? 'fill-current text-warning-fg'
                        : 'text-line-strong',
                    )}
                  />
                ))}
              </div>

              {/* Scheduled Date & Short Label */}
              <span
                className={cn(
                  'tabular mt-0.5 text-[11px] font-medium',
                  isCurrent
                    ? 'text-primary-fg font-semibold'
                    : completion
                      ? 'text-success-fg'
                      : 'text-muted',
                )}
              >
                {formatShortDayMonth(stage.scheduledDate)}
              </span>
            </div>
          );
        };

        return (
          <Card key={chunkNum} padding="lg" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <h3 className="text-base font-bold text-fg">
                {chunkNum === 0 ? 'Khởi động' : `Chặng ${chunkNum}`} · Màn {firstNum}–{lastNum}
              </h3>
              <Badge
                tone={doneInChunk === chunk.length ? 'success' : 'neutral'}
                className="tabular"
              >
                {doneInChunk}/{chunk.length} màn
              </Badge>
            </div>

            {/* Row 1: 5 Nodes */}
            <div className="relative">
              <div
                aria-hidden
                className="pointer-events-none absolute top-14 right-[10%] left-[10%] hidden border-t-2 border-dashed border-line-strong md:block"
              />
              <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-5">
                {row1.map(renderNode)}
              </div>
            </div>

            {/* Row 2: Next 5 Nodes */}
            {row2.length > 0 && (
              <div className="relative pt-2">
                <div
                  aria-hidden
                  className="pointer-events-none absolute top-16 right-[10%] left-[10%] hidden border-t-2 border-dashed border-line-strong md:block"
                />
                <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-5">
                  {row2.map(renderNode)}
                </div>
              </div>
            )}
          </Card>
        );
      })}
      </div>
      )}
    </div>
  );
};
