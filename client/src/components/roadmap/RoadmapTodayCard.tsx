import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Badge, Button, Card, Chip, ProgressBar, useToast } from '../ui';
import { cn } from '../../lib/cn';
import {
  formatMmSs,
  type RoadmapForecast,
  type RoadmapStage,
} from '../../services/stageRoadmapService';

interface RoadmapTodayCardProps {
  isCompletedToday: boolean;
  todaySession: { current: number; total: number };
  activeStage: RoadmapStage | null;
  gateMet: boolean;
  gateRemainingSeconds: number;
  dailyMinutesTarget: number;
  todayOnlineSeconds: number;
  targetSeconds: number;
  onlineMet: boolean;
  roadmapForecast: RoadmapForecast;
  completedCount: number;
  totalStages: number;
  /** N5 on the standard roadmap: learn Kana first (5 stages) or start at Lesson 1 */
  showKanaStarterSwitch: boolean;
  includeKanaStarter: boolean;
  onIncludeKanaStarterChange: (include: boolean) => void;
  onOpenStage: (stageId: string) => void;
}

/** Today's Gate & Enforcement Status Card */
export const RoadmapTodayCard: React.FC<RoadmapTodayCardProps> = ({
  isCompletedToday,
  todaySession,
  activeStage,
  gateMet,
  gateRemainingSeconds,
  dailyMinutesTarget,
  todayOnlineSeconds,
  targetSeconds,
  onlineMet,
  roadmapForecast,
  completedCount,
  totalStages,
  showKanaStarterSwitch,
  includeKanaStarter,
  onIncludeKanaStarterChange,
  onOpenStage,
}) => {
  const { toast } = useToast();

  return (
    <Card
      padding="md"
      className={cn(
        'space-y-3.5',
        isCompletedToday
          ? 'border-success-line bg-success-soft/35'
          : 'border-primary/40 bg-glass-soft',
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={isCompletedToday ? 'success' : 'primary'}>
              {isCompletedToday
                ? '✓ Xong mục tiêu hôm nay'
                : todaySession.total > 1
                  ? `Phiên ${todaySession.current}/${todaySession.total}`
                  : 'Hôm nay'}
            </Badge>
          </div>
          <h2 className="text-base font-bold text-fg">
            {activeStage
              ? `Màn ${activeStage.stageNumber}: ${activeStage.title}`
              : 'Bạn đã chinh phục toàn bộ bản đồ lộ trình!'}
          </h2>
          {!isCompletedToday && !gateMet && (
            <p className="text-xs text-muted">Học thêm {formatMmSs(gateRemainingSeconds)} để mở Màn tiếp theo.</p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {activeStage && (
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full sm:w-auto"
              rightIcon={<ArrowRight className="size-4" aria-hidden />}
              onClick={() => onOpenStage(activeStage.id)}
            >
              Học Màn {activeStage.stageNumber}
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Học hôm nay (mục tiêu {dailyMinutesTarget} phút)</span>
            <span className="tabular font-semibold text-fg">
              {Math.min(100, Math.round((todayOnlineSeconds / targetSeconds) * 100))}%
            </span>
          </div>
          <ProgressBar
            value={Math.min(todayOnlineSeconds, targetSeconds)}
            max={targetSeconds}
            tone={onlineMet ? 'success' : 'primary'}
            size="sm"
            label="Thời gian online tối thiểu hôm nay"
          />
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>
              Lộ trình ·{' '}
              <strong className="text-fg">
                {roadmapForecast.isCompleted
                  ? 'Đã hoàn thành!'
                  : `dự kiến xong ${roadmapForecast.estimatedCompletionLabel}`}
              </strong>
            </span>
            <span className="tabular font-semibold text-fg">
              {completedCount}/{totalStages} màn
            </span>
          </div>
          <ProgressBar
            value={completedCount}
            max={totalStages}
            tone={completedCount === totalStages ? 'success' : 'primary'}
            size="sm"
            label="Tiến độ các màn học"
          />
        </div>
      </div>

      {/* N5 Starting Point Switcher: Learn Kana First (5 Stages) vs Skip Straight to Lesson 1 */}
      {showKanaStarterSwitch && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <span className="text-xs font-semibold text-muted">Bắt đầu N5:</span>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <Chip
              selected={!includeKanaStarter}
              onClick={() => {
                onIncludeKanaStarterChange(false);
                toast({ title: 'Đã chuyển sang: Bỏ qua Kana → Vào thẳng Bài 1 N5', tone: 'info' });
              }}
            >
              Từ Bài 1
            </Chip>
            <Chip
              selected={includeKanaStarter}
              onClick={() => {
                onIncludeKanaStarterChange(true);
                toast({
                  title: 'Đã thêm Chặng 0: 5 Màn Bảng chữ cái Hiragana & Katakana lên đầu lộ trình!',
                  tone: 'success',
                });
              }}
            >
              Học Kana trước (+5 màn)
            </Chip>
          </div>
        </div>
      )}
    </Card>
  );
};
