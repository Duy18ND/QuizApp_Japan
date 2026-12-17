import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Flame, X } from 'lucide-react';
import { SaveProgressPrompt } from '../components/auth/SaveProgressPrompt';
import { KanjiWriterDialog } from '../components/review/KanjiWriterDialog';
import { RatingBar } from '../components/review/RatingBar';
import { ReviewCardView } from '../components/review/ReviewCardView';
import { resolveReviewContent } from '../components/review/reviewContent';
import { RATING_KEYS, flattenQueue, isShortcutTarget, shouldRequeue } from '../components/review/reviewSession';
import { Badge, Card, EmptyState, ErrorState, LoadingState, Notice, ProgressBar, buttonStyles } from '../components/ui';
import { useAuth } from '../context/auth-context';
import { useCurriculumSnapshot } from '../hooks/useCurriculumData';
import { ensureJlptCurriculumLoaded, getCurriculumSnapshotSync } from '../services/curriculumStore';
import { isJlptDatasetLoaded } from '../services/jlptDatasetLoader';
import {
  loadStudySchedule,
  recordStudyCompletion,
} from '../services/notificationService';
import { getStudyDay, getUserTimezone } from '../services/srs/studyDay';
import { computeStreak } from '../utils/streak';
import { buildDailyQueue } from '../services/srs/dailyQueue';
import { srsEngine } from '../services/srs/srsEngine';
import { reconcileEnrollment } from '../services/srs/srsEnrollment';
import { loadSrsSettings, openSrsStore, reviewCard } from '../services/srs/srsLocalStore';
import { requestSrsSync } from '../services/srs/srsSyncService';
import {
  buildTodaySessionPlan,
  formatSessionDurationLabel,
  loadTodayRoadmapInput,
} from '../services/srs/todaySession';
import type { NextLesson, Rating, SrsCardState, SrsStore } from '../types/srs';

type Phase = 'loading' | 'ready' | 'error';

const MAX_DURATION_MS = 600_000;

export function ReviewPage() {
  const { user, studyLevel, studyTextbookId } = useAuth();
  const userId = user?.id ?? null;
  const snapshot = useCurriculumSnapshot();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isTodaySession = searchParams.get('session') === 'today';

  const [phase, setPhase] = useState<Phase>('loading');
  const [attempt, setAttempt] = useState(0);
  const [queue, setQueue] = useState<SrsCardState[]>([]);
  const [done, setDone] = useState(0);
  const [sessionDurationMs, setSessionDurationMs] = useState(0);
  const [nextLesson, setNextLesson] = useState<NextLesson | null>(null);
  const [summaryStreak, setSummaryStreak] = useState(0);
  const [newPaused, setNewPaused] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [writerChar, setWriterChar] = useState<string | null>(null);

  const storeRef = useRef<SrsStore | null>(null);
  const savingRef = useRef(false);
  const shownAtRef = useRef(0);
  const completedRecordedRef = useRef(false);
  // Đổi trình độ giữa phiên không được dựng lại hàng đợi đang ôn: effect dựng phiên đọc giá trị mới nhất qua ref
  const studyContextRef = useRef({ studyLevel, studyTextbookId });
  useEffect(() => {
    studyContextRef.current = { studyLevel, studyTextbookId };
  }, [studyLevel, studyTextbookId]);
  const cardRef = useRef<HTMLElement>(null);

  // Dựng phiên một lần khi vào trang. Dữ liệu bài đổi giữa chừng không làm đổi hàng đợi đang học.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    completedRecordedRef.current = false;
    (async () => {
      const store = await openSrsStore(userId);
      let cards = await store.listCards();
      const reconcile = reconcileEnrollment(store, userId).catch((error) => {
        console.warn('Không nạp được thẻ ôn từ dữ liệu học:', error);
      });
      // Người dùng mới có kho trống: chờ nạp xong để có thẻ ngay lần đầu. Người dùng cũ học bằng thẻ có sẵn.
      if (cards.length === 0) {
        await reconcile;
        cards = await store.listCards();
      }
      if (cards.some((card) => card.key.cardType === 'jlpt') && !isJlptDatasetLoaded()) {
        await ensureJlptCurriculumLoaded().catch((error) => {
          console.warn('Không tải được dữ liệu JLPT cho phiên ôn tập:', error);
        });
      }
      if (cancelled) return;

      const settings = loadSrsSettings(userId);
      const daily = buildDailyQueue(cards, settings, new Date());
      const curriculum = getCurriculumSnapshotSync();
      const session = flattenQueue(daily).filter((card) => resolveReviewContent(card.key, curriculum));
      const roadmapInput = isTodaySession
        ? loadTodayRoadmapInput({
            userId,
            studyLevel: studyContextRef.current.studyLevel,
            studyTextbookId: studyContextRef.current.studyTextbookId,
            snapshot: curriculum,
          })
        : null;
      const plan = isTodaySession ? buildTodaySessionPlan(daily, roadmapInput, settings) : null;

      storeRef.current = store;
      setQueue(session);
      setDone(0);
      setSessionDurationMs(0);
      setNextLesson(plan?.nextLesson ?? null);
      setNewPaused(daily.newPaused);
      setFlipped(false);
      setSaveError(false);
      setPhase('ready');
    })().catch((error) => {
      console.error('Không mở được phiên ôn tập:', error);
      if (!cancelled) setPhase('error');
    });
    return () => {
      cancelled = true;
    };
  }, [userId, attempt, isTodaySession]);

  // Nội dung bị gỡ giữa phiên (Admin xóa bài): bỏ thẻ đó, không để trang trắng
  const playable = useMemo(
    () =>
      queue.flatMap((item) => {
        const resolved = resolveReviewContent(item.key, snapshot);
        return resolved ? [{ card: item, content: resolved }] : [];
      }),
    [queue, snapshot],
  );
  const card = playable[0]?.card ?? null;
  const content = playable[0]?.content ?? null;
  // Thẻ học lại quay về cuối phiên nên tổng tăng thêm 1
  const total = done + playable.length;

  const intervals = useMemo(
    () => (flipped && card ? srsEngine.previewIntervals(card, new Date()) : null),
    [flipped, card],
  );

  // Mỗi lần hiện thẻ (kể cả thẻ học lại cùng khóa) bắt đầu đo thời gian trả lời
  useEffect(() => {
    shownAtRef.current = Date.now();
  }, [card, done]);

  // Sau khi lật hoặc chấm, nút vừa bấm biến mất: đưa focus về thẻ để phím và trình đọc màn hình tiếp tục đúng chỗ
  useEffect(() => {
    if (phase === 'ready' && card) cardRef.current?.focus({ preventScroll: true });
  }, [phase, card, flipped]);

  const flip = useCallback(() => {
    if (card && content) setFlipped(true);
  }, [card, content]);

  const rate = useCallback(
    async (rating: Rating) => {
      const store = storeRef.current;
      if (!card || !store || !flipped || savingRef.current) return;
      savingRef.current = true;
      setSaving(true);
      setSaveError(false);
      const now = new Date();
      try {
        const duration = Math.min(MAX_DURATION_MS, Math.max(0, now.getTime() - shownAtRef.current));
        const { card: next } = await reviewCard(store, card, rating, now, duration);
        const again = shouldRequeue(next, now);
        setQueue((current) => (again ? [...current.slice(1), next] : current.slice(1)));
        setDone((count) => count + 1);
        setSessionDurationMs((totalMs) => totalMs + duration);
        setFlipped(false);
      } catch (error) {
        console.error('Không lưu được lần ôn:', error);
        setSaveError(true);
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [card, flipped],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || writerChar !== null || phase !== 'ready' || !isShortcutTarget(event)) return;
      // Hộp thoại nào đang mở (VD hộp chọn trình độ của khung ứng dụng) thì phím thuộc về hộp đó
      if (document.querySelector('dialog[open]')) return;
      if (event.key === ' ') {
        if (!flipped && card) {
          event.preventDefault();
          flip();
        }
        return;
      }
      const rating = RATING_KEYS[event.key];
      if (rating && flipped) {
        event.preventDefault();
        void rate(rating);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [writerChar, phase, flipped, card, flip, rate]);

  // Phiên hôm nay không còn thẻ nào ngay từ đầu → chuyển thẳng sang bài mới của lộ trình
  useEffect(() => {
    if (phase === 'ready' && isTodaySession && done === 0 && playable.length === 0 && nextLesson) {
      navigate(nextLesson.path, { replace: true });
    }
  }, [phase, isTodaySession, done, playable.length, nextLesson, navigate]);

  // Hoàn tất ít nhất 1 thẻ → ghi nhận ngày học để tính chuỗi cho màn tổng kết
  useEffect(() => {
    if (phase !== 'ready' || playable.length > 0 || done === 0 || !userId || completedRecordedRef.current) {
      return;
    }
    completedRecordedRef.current = true;
    void requestSrsSync();
    const todayKey = getStudyDay(new Date(), getUserTimezone());
    const localSchedule = loadStudySchedule(todayKey, userId);
    const optimisticDates = localSchedule.completedDates.includes(todayKey)
      ? localSchedule.completedDates
      : [...localSchedule.completedDates, todayKey];
    // Dùng cùng một hàm computeStreak (mốc 4:00 sáng) trên toàn ứng dụng
    setSummaryStreak(
      computeStreak(
        optimisticDates,
        todayKey,
        localSchedule.streakMode,
        localSchedule.streakDaysOfWeek,
      ).currentStreak,
    );
    void recordStudyCompletion(todayKey, userId)
      .then((schedule) => {
        const stats = computeStreak(
          schedule.completedDates,
          todayKey,
          schedule.streakMode,
          schedule.streakDaysOfWeek,
        );
        setSummaryStreak(stats.currentStreak);
      })
      .catch(() => {
        // Đã giữ giá trị chuỗi tính cục bộ ở trên
      });
  }, [phase, playable.length, done, userId]);

  if (phase === 'loading') {
    return <LoadingState label="Đang chuẩn bị thẻ..." />;
  }

  if (phase === 'error') {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <ErrorState
          title="Không mở được phiên ôn tập"
          onRetry={() => {
            setPhase('loading');
            setAttempt((count) => count + 1);
          }}
        />
      </div>
    );
  }

  if (!card || !content) {
    if (isTodaySession && done === 0 && nextLesson) {
      return <LoadingState label="Đang mở bài mới hôm nay..." />;
    }

    if (done > 0) {
      const durationLabel = formatSessionDurationLabel(sessionDurationMs);
      return (
        <div className="mx-auto w-full max-w-2xl">
          <Card as="section" aria-labelledby="review-summary-heading" padding="lg" className="space-y-5 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-success-soft text-success-fg">
              <CheckCircle2 className="size-6" aria-hidden />
            </div>

            <div className="space-y-1">
              <h1 id="review-summary-heading" className="text-xl font-bold tracking-tight text-fg sm:text-2xl">
                {isTodaySession && nextLesson ? 'Xong phần ôn thẻ!' : 'Xong hôm nay ✓'}
              </h1>
              {newPaused && (
                <p className="text-xs text-muted">Tạm dừng thẻ mới vì còn nhiều thẻ quá hạn.</p>
              )}
            </div>

            <dl className="grid grid-cols-3 divide-x divide-line rounded-xl border border-line bg-glass-soft py-3">
              <div className="px-2">
                <dt className="text-xs text-muted">Đã ôn</dt>
                <dd className="mt-0.5 text-lg font-bold text-fg tabular-nums sm:text-xl">
                  {done} thẻ
                </dd>
              </div>
              <div className="px-2">
                <dt className="text-xs text-muted">Thời gian</dt>
                <dd className="mt-0.5 text-lg font-bold text-fg tabular-nums sm:text-xl">
                  {durationLabel}
                </dd>
              </div>
              <div className="px-2">
                <dt className="flex items-center justify-center gap-1 text-xs text-muted">
                  <Flame className="size-3.5 text-sakura" aria-hidden />
                  <span>Chuỗi</span>
                </dt>
                <dd className="mt-0.5 text-lg font-bold text-fg tabular-nums sm:text-xl">
                  {summaryStreak} ngày
                </dd>
              </div>
            </dl>

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              {isTodaySession && nextLesson ? (
                <>
                  <Link
                    to={nextLesson.path}
                    className={buttonStyles({
                      variant: 'primary',
                      size: 'md',
                      className: 'w-full min-w-0 sm:w-auto',
                    })}
                  >
                    <span className="truncate">Học bài mới · {nextLesson.title}</span>
                    <ArrowRight className="size-4 shrink-0" aria-hidden />
                  </Link>
                  <Link
                    to="/"
                    className={buttonStyles({ variant: 'secondary', size: 'md', className: 'w-full sm:w-auto' })}
                  >
                    Về Trang chủ
                  </Link>
                </>
              ) : (
                <Link to="/" className={buttonStyles({ variant: 'primary', size: 'md' })}>
                  Về Trang chủ
                </Link>
              )}
            </div>
          </Card>
          <SaveProgressPrompt />
        </div>
      );
    }

    return (
      <div className="mx-auto w-full max-w-2xl">
        <EmptyState
          icon={<CheckCircle2 className="size-6" aria-hidden />}
          title="Hết thẻ hôm nay"
          description={newPaused ? 'Tạm dừng thẻ mới vì còn nhiều thẻ quá hạn.' : undefined}
          action={
            <Link to="/" className={buttonStyles()}>
              Về Trang chủ
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <div className="mb-3 flex items-center gap-2.5 sm:gap-3">
        <Link
          to="/"
          aria-label="Thoát ôn tập"
          className={buttonStyles({ variant: 'ghost', size: 'sm', className: 'size-8 shrink-0 px-0' })}
        >
          <X className="size-4" aria-hidden />
        </Link>
        {isTodaySession && (
          <Badge tone="primary" className="hidden shrink-0 sm:inline-flex">
            Phiên hôm nay
          </Badge>
        )}
        <ProgressBar value={done} max={total} size="sm" label="Tiến độ phiên ôn" className="flex-1" />
        <span className="shrink-0 text-sm text-muted tabular-nums">
          {done} / {total}
        </span>
      </div>

      <ReviewCardView ref={cardRef} card={card} content={content} flipped={flipped} onOpenWriter={setWriterChar} />

      {saveError && (
        <Notice tone="danger" className="mt-3">
          Không lưu được lần ôn này. Bấm chấm lại để thử lần nữa.
        </Notice>
      )}

      <div className="flex-1" />
      <RatingBar flipped={flipped} intervals={intervals} disabled={saving} onFlip={flip} onRate={(rating) => void rate(rating)} />

      <KanjiWriterDialog char={writerChar} onClose={() => setWriterChar(null)} />
    </div>
  );
}
