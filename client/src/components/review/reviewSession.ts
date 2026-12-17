/**
 * Quy tắc của một phiên ôn: thứ tự thẻ, và khi nào một thẻ vừa chấm phải quay lại cuối phiên.
 * Hàm thuần, không đọc kho thẻ.
 */
import type { DailyQueue, Rating, SrsCardState } from '../../types/srs';

/** Thẻ học lại trong vòng khoảng này (bước học 1 và 10 phút) thì hiện lại ở cuối phiên. */
export const REQUEUE_WITHIN_MS = 20 * 60 * 1000;

/** Thứ tự học: học lại → quá hạn lâu nhất → đến hạn hôm nay → mới. */
export function flattenQueue(queue: DailyQueue): SrsCardState[] {
  return [...queue.relearn, ...queue.overdue, ...queue.dueToday, ...queue.fresh];
}

/**
 * Thẻ vừa chấm xong còn đang trong bước học ngắn (Quên, hoặc Tốt khi thẻ mới) thì ôn lại trước khi hết phiên.
 * Thẻ đã sang ngày khác (due xa) thì không.
 */
export function shouldRequeue(next: Pick<SrsCardState, 'state' | 'due'>, now: Date): boolean {
  if (next.state !== 'learning' && next.state !== 'relearning') return false;
  const due = Date.parse(next.due);
  return Number.isFinite(due) && due - now.getTime() <= REQUEUE_WITHIN_MS;
}

export const RATING_KEYS: Readonly<Record<string, Rating>> = { '1': 1, '2': 2, '3': 3, '4': 4 };

/**
 * Chỉ nhận phím tắt khi người dùng không đang gõ, không bấm tổ hợp phím, và không ở trong một hộp thoại
 * (hộp chọn trình độ, hộp tập viết…): phím trong hộp thoại thuộc về hộp thoại, không được chấm thẻ phía sau.
 */
export function isShortcutTarget(event: { target: EventTarget | null; ctrlKey: boolean; metaKey: boolean; altKey: boolean }) {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = event.target as { tagName?: string; isContentEditable?: boolean; closest?: (selector: string) => unknown } | null;
  const tag = target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return false;
  return !target?.closest?.('dialog');
}
