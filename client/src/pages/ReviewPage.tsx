import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, X } from 'lucide-react';
import { KanjiWriterDialog } from '../components/review/KanjiWriterDialog';
import { RatingBar } from '../components/review/RatingBar';
import { ReviewCardView } from '../components/review/ReviewCardView';
import { resolveReviewContent } from '../components/review/reviewContent';
import { RATING_KEYS, flattenQueue, isShortcutTarget, shouldRequeue } from '../components/review/reviewSession';
import { EmptyState, ErrorState, LoadingState, Notice, ProgressBar, buttonStyles } from '../components/ui';
import { useAuth } from '../context/auth-context';
import { useCurriculumSnapshot } from '../hooks/useCurriculumData';
import { getCurriculumSnapshotSync } from '../services/curriculumStore';
import { buildDailyQueue } from '../services/srs/dailyQueue';
import { srsEngine } from '../services/srs/srsEngine';
import { reconcileEnrollment } from '../services/srs/srsEnrollment';
import { loadSrsSettings, openSrsStore, reviewCard } from '../services/srs/srsLocalStore';
import type { Rating, SrsCardState, SrsStore } from '../types/srs';

type Phase = 'loading' | 'ready' | 'error';

const MAX_DURATION_MS = 600_000;

export function ReviewPage() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const snapshot = useCurriculumSnapshot();

  const [phase, setPhase] = useState<Phase>('loading');
  const [attempt, setAttempt] = useState(0);
  const [queue, setQueue] = useState<SrsCardState[]>([]);
  const [done, setDone] = useState(0);
  const [newPaused, setNewPaused] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [writerChar, setWriterChar] = useState<string | null>(null);

  const storeRef = useRef<SrsStore | null>(null);
  const savingRef = useRef(false);
  const shownAtRef = useRef(0);
  const cardRef = useRef<HTMLElement>(null);

  // Dựng phiên một lần khi vào trang. Dữ liệu bài đổi giữa chừng không làm đổi hàng đợi đang học.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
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
      if (cancelled) return;

      const daily = buildDailyQueue(cards, loadSrsSettings(userId), new Date());
      const curriculum = getCurriculumSnapshotSync();
      const session = flattenQueue(daily).filter((card) => resolveReviewContent(card.key, curriculum));
      storeRef.current = store;
      setQueue(session);
      setDone(0);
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
  }, [userId, attempt]);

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
      <div className="mb-3 flex items-center gap-3">
        <Link
          to="/"
          aria-label="Thoát ôn tập"
          className={buttonStyles({ variant: 'ghost', size: 'sm', className: 'size-8 shrink-0 px-0' })}
        >
          <X className="size-4" aria-hidden />
        </Link>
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
