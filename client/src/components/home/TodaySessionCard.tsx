import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Flame, Play } from 'lucide-react';
import type { CmsSnapshot } from '../../services/adminCmsService';
import { ensureJlptCurriculumLoaded } from '../../services/curriculumStore';
import { getLocalDateKey } from '../../services/notificationService';
import { buildDailyQueue } from '../../services/srs/dailyQueue';
import { reconcileEnrollment } from '../../services/srs/srsEnrollment';
import { loadSrsSettings, openSrsStore } from '../../services/srs/srsLocalStore';
import { SRS_PULLED_EVENT } from '../../services/srs/srsSyncService';
import {
  buildTodaySessionPlan,
  formatTodaySessionSummary,
  isTodaySessionDone,
  type TodayRoadmapInput,
} from '../../services/srs/todaySession';
import type { SrsCardState } from '../../types/srs';
import { resolveReviewContent } from '../review/reviewContent';
import { Badge, Card, Skeleton } from '../ui';
import { buttonStyles } from '../ui/styles';

export interface TodaySessionCardProps {
  userId: string;
  roadmap: TodayRoadmapInput | null;
  snapshot: CmsSnapshot;
  streakDays: number;
  completedStreakToday: boolean;
}

export const TodaySessionCard: React.FC<TodaySessionCardProps> = ({
  userId,
  roadmap,
  snapshot,
  streakDays,
  completedStreakToday,
}) => {
  const [cards, setCards] = useState<SrsCardState[] | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const store = await openSrsStore(userId);
        let stored = await store.listCards();
        if (cancelled) return;

        if (stored.length > 0) {
          setCards(stored);
        }

        const reconcile = reconcileEnrollment(store, userId)
          .then(() => store.listCards())
          .catch((error) => {
            console.warn('Không nạp được thẻ ôn cho Phiên hôm nay:', error);
            return stored;
          });

        if (stored.length === 0) {
          stored = await reconcile;
          if (!cancelled) setCards(stored);
        } else {
          void reconcile.then((updated) => {
            if (!cancelled && updated.length !== stored.length) {
              setCards(updated);
            }
          });
        }
      } catch (error) {
        console.warn('Không đọc được kho thẻ ôn trên Trang chủ:', error);
        if (!cancelled) setCards([]);
      }
    };

    void load();
    const reload = () => void load();
    window.addEventListener(SRS_PULLED_EVENT, reload);
    return () => {
      cancelled = true;
      window.removeEventListener(SRS_PULLED_EVENT, reload);
    };
  }, [userId]);

  const [jlptLoadFailed, setJlptLoadFailed] = useState(false);
  const hasJlptCards = useMemo(
    () => cards !== null && cards.some((card) => card.key.cardType === 'jlpt'),
    [cards],
  );
  const waitingForJlpt = hasJlptCards && snapshot.jlptLoaded === false && !jlptLoadFailed;

  useEffect(() => {
    if (!waitingForJlpt) return;
    let cancelled = false;
    void ensureJlptCurriculumLoaded().catch((error) => {
      console.warn('Không tải được dữ liệu JLPT cho Phiên hôm nay:', error);
      if (!cancelled) setJlptLoadFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [waitingForJlpt]);

  const { plan, newPaused } = useMemo(() => {
    if (cards === null || waitingForJlpt) return { plan: null, newPaused: false };
    const playable = cards.filter((card) => Boolean(resolveReviewContent(card.key, snapshot)));
    const settings = loadSrsSettings(userId);
    const queue = buildDailyQueue(playable, settings, new Date());
    return {
      plan: buildTodaySessionPlan(queue, roadmap ? { todayKey: getLocalDateKey(), ...roadmap } : null, settings),
      newPaused: queue.newPaused,
    };
  }, [cards, roadmap, snapshot, userId, waitingForJlpt]);

  if (!plan) {
    return (
      <Card
        as="section"
        aria-label="Đang tải Phiên hôm nay"
        aria-busy="true"
        padding="md"
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-5 w-56 max-w-full" />
        </div>
        <Skeleton className="h-10 w-full rounded-lg sm:w-28" />
      </Card>
    );
  }

  const done = isTodaySessionDone(plan);

  if (done) {
    return (
      <Card
        as="section"
        aria-labelledby="today-session-heading"
        padding="md"
        className="flex flex-wrap items-center justify-between gap-3 border-success-line bg-success-soft/80"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-success-fg"
          >
            <CheckCircle2 className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id="today-session-heading" className="text-base font-bold text-fg">
              Xong hôm nay ✓
            </h2>
            <p className="text-xs text-muted">
              Bạn đã hoàn thành toàn bộ thẻ ôn và bài hôm nay.
            </p>
          </div>
        </div>
        <Badge tone={completedStreakToday || streakDays > 0 ? 'success' : 'sakura'} className="px-2.5 py-1">
          <Flame className="size-3.5 shrink-0" aria-hidden />
          <span className="tabular-nums">Chuỗi {streakDays} ngày</span>
        </Badge>
      </Card>
    );
  }

  const summaryText = formatTodaySessionSummary(plan);

  return (
    <Card
      as="section"
      aria-labelledby="today-session-heading"
      padding="md"
      className="flex flex-col gap-3 border-primary/35 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-on-primary"
        >
          <Play className="size-4.5 fill-current" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-semibold tracking-wide text-primary-fg uppercase">
            {plan.session ? `Phiên ${plan.session.current}/${plan.session.total}` : 'Phiên hôm nay'}
          </p>
          <h2
            id="today-session-heading"
            className="text-base font-bold tracking-tight text-fg tabular-nums"
          >
            {summaryText}
          </h2>
          {plan.nextLesson ? (
            <p className="truncate text-xs text-muted">{plan.nextLesson.title}</p>
          ) : newPaused ? (
            <p className="text-xs text-muted">Tạm dừng thẻ mới để dọn thẻ quá hạn trước.</p>
          ) : null}
        </div>
      </div>

      <Link
        to="/review?session=today"
        className={buttonStyles({
          variant: 'primary',
          size: 'md',
          className: 'w-full shrink-0 sm:w-auto',
        })}
      >
        <span>Bắt đầu</span>
        <ArrowRight className="size-4 shrink-0" aria-hidden />
      </Link>
    </Card>
  );
};
