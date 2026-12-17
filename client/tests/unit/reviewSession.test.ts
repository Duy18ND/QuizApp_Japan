import { describe, expect, it } from 'vitest';
import { REQUEUE_WITHIN_MS, flattenQueue, isShortcutTarget, shouldRequeue } from '../../src/components/review/reviewSession';
import type { DailyQueue, SrsCardState } from '../../src/types/srs';

const NOW = new Date('2027-03-10T01:00:00Z');
const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();

describe('flattenQueue', () => {
  it('học lại → quá hạn → đến hạn hôm nay → mới', () => {
    const card = (itemId: string) => ({ key: { cardType: 'vocab', itemId } }) as SrsCardState;
    const queue: DailyQueue = {
      day: '2027-03-10',
      relearn: [card('a')],
      overdue: [card('b'), card('c')],
      dueToday: [card('d')],
      fresh: [card('e')],
      newPaused: false,
    };
    expect(flattenQueue(queue).map((c) => c.key.itemId)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});

describe('shouldRequeue', () => {
  it('thẻ đang học còn bước ngắn → quay lại cuối phiên', () => {
    expect(shouldRequeue({ state: 'learning', due: at(60_000) }, NOW)).toBe(true);
    expect(shouldRequeue({ state: 'relearning', due: at(10 * 60_000) }, NOW)).toBe(true);
  });

  it('đúng mốc 20 phút vẫn quay lại, quá mốc thì không', () => {
    expect(shouldRequeue({ state: 'learning', due: at(REQUEUE_WITHIN_MS) }, NOW)).toBe(true);
    expect(shouldRequeue({ state: 'learning', due: at(REQUEUE_WITHIN_MS + 1) }, NOW)).toBe(false);
  });

  it('thẻ đã sang ngày khác thì không', () => {
    expect(shouldRequeue({ state: 'review', due: at(60_000) }, NOW)).toBe(false);
    expect(shouldRequeue({ state: 'review', due: at(4 * 24 * 3600_000) }, NOW)).toBe(false);
    expect(shouldRequeue({ state: 'new', due: at(0) }, NOW)).toBe(false);
  });

  it('ngày hỏng thì không quay lại, tránh lặp vô hạn', () => {
    expect(shouldRequeue({ state: 'learning', due: 'không phải ngày' }, NOW)).toBe(false);
  });
});

describe('isShortcutTarget', () => {
  const press = (target: unknown, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {}) =>
    isShortcutTarget({ target: target as EventTarget, ctrlKey: false, metaKey: false, altKey: false, ...mods });

  it('không nhận phím khi đang gõ vào ô nhập', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) expect(press({ tagName })).toBe(false);
    expect(press({ tagName: 'DIV', isContentEditable: true })).toBe(false);
  });

  it('không nhận phím khi đang bấm tổ hợp (Ctrl+1 chuyển tab trình duyệt)', () => {
    expect(press({ tagName: 'BODY' }, { ctrlKey: true })).toBe(false);
    expect(press({ tagName: 'BODY' }, { metaKey: true })).toBe(false);
    expect(press({ tagName: 'BODY' }, { altKey: true })).toBe(false);
  });

  it('không nhận phím khi đang ở trong hộp thoại, kể cả hộp do trang khác mở', () => {
    const inDialog = { tagName: 'BUTTON', closest: (selector: string) => (selector === 'dialog' ? {} : null) };
    expect(press(inDialog)).toBe(false);
    expect(press({ tagName: 'BUTTON', closest: () => null })).toBe(true);
  });

  it('nhận phím ở nút và thân trang', () => {
    expect(press({ tagName: 'BODY' })).toBe(true);
    expect(press({ tagName: 'BUTTON' })).toBe(true);
    expect(press(null)).toBe(true);
  });
});
