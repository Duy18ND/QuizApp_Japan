import type { DailyQueue, IsoDateTime, SrsCardState, SrsSettings, StudyDay } from '../../types/srs';
import { getStudyDay } from './studyDay';

const byDue = (a: SrsCardState, b: SrsCardState) => Date.parse(a.due) - Date.parse(b.due);
const byAdded = (a: SrsCardState, b: SrsCardState) => Date.parse(a.addedAt) - Date.parse(b.addedAt);

/**
 * Hàng đợi của ngày học hiện tại.
 *
 * - Trần ôn là số THẺ trong một ngày, gồm cả thẻ đã ôn xong hôm nay; ôn xong không bị nạp thêm.
 * - Thẻ mới mở hôm nay không tính vào trần ôn (đã có newPerDay), kể cả khi đang học dở.
 * - Thẻ đang học dở luôn được giữ, không bị trần cắt: bỏ giữa chừng thì mất công học.
 */
export function buildDailyQueue(cards: readonly SrsCardState[], settings: SrsSettings, now: Date): DailyQueue {
  // Thẻ học trong cùng một phiên hay trùng mốc giờ, và tính ngày bằng Intl khá chậm
  const cache = new Map<IsoDateTime, StudyDay | null>();
  const dayOf = (iso: IsoDateTime | null): StudyDay | null => {
    if (!iso) return null;
    let day = cache.get(iso);
    if (day === undefined) {
      const date = new Date(iso);
      day = Number.isNaN(date.getTime()) ? null : getStudyDay(date, settings.timezone, settings.dayStartHour);
      cache.set(iso, day);
    }
    return day;
  };

  const today = getStudyDay(now, settings.timezone, settings.dayStartHour);
  const relearn: SrsCardState[] = [];
  const overdue: SrsCardState[] = [];
  const dueToday: SrsCardState[] = [];
  const fresh: SrsCardState[] = [];
  let openedToday = 0;
  let reviewsUsed = 0;

  for (const card of cards) {
    if (card.state === 'new') {
      fresh.push(card);
      continue;
    }

    const isOpenedToday = dayOf(card.firstReview) === today;
    const isReviewedToday = dayOf(card.lastReview) === today;
    const isInProgress = card.state !== 'review';
    if (isOpenedToday) openedToday++;
    else if (isReviewedToday || isInProgress) reviewsUsed++;

    if (isInProgress) {
      relearn.push(card);
      continue;
    }
    const dueDay = dayOf(card.due);
    if (dueDay === null || dueDay > today) continue;
    (dueDay < today ? overdue : dueToday).push(card);
  }

  const reviewsLeft = Math.max(0, settings.maxReviewsPerDay - reviewsUsed);
  const newPaused = overdue.length > settings.maxReviewsPerDay;
  const overduePicked = overdue.sort(byDue).slice(0, reviewsLeft);

  return {
    day: today,
    relearn: relearn.sort(byDue),
    overdue: overduePicked,
    dueToday: dueToday.sort(byDue).slice(0, reviewsLeft - overduePicked.length),
    fresh: newPaused ? [] : fresh.sort(byAdded).slice(0, Math.max(0, settings.newPerDay - openedToday)),
    newPaused,
  };
}
