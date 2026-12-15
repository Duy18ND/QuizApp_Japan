import { describe, expect, it } from 'vitest';
import { buildDailyQueue } from '../../src/services/srs/dailyQueue';
import type { CardPhase, SrsCardState, SrsSettings } from '../../src/types/srs';

const SETTINGS: SrsSettings = { newPerDay: 10, maxReviewsPerDay: 50, timezone: 'Asia/Ho_Chi_Minh', dayStartHour: 4 };
const vn = (time: string) => new Date(`2027-03-${time}:00+07:00`);
const NOW = vn('10T08:00');

let nextId = 0;
function card(state: CardPhase, patch: { due?: Date; first?: Date; last?: Date; added?: Date; id?: string } = {}): SrsCardState {
  const seen = state !== 'new';
  return {
    key: { cardType: 'vocab', itemId: patch.id ?? String(++nextId) },
    sources: ['roadmap'],
    addedAt: (patch.added ?? vn('01T08:00')).toISOString(),
    state,
    stability: seen ? 5 : 0,
    difficulty: seen ? 5 : 0,
    learningStep: 0,
    scheduledDays: state === 'review' ? 5 : 0,
    reps: seen ? 3 : 0,
    lapses: 0,
    due: (patch.due ?? NOW).toISOString(),
    firstReview: seen ? (patch.first ?? vn('01T08:00')).toISOString() : null,
    lastReview: seen ? (patch.last ?? vn('05T08:00')).toISOString() : null,
  };
}
const many = (n: number, make: (i: number) => SrsCardState) => Array.from({ length: n }, (_, i) => make(i));
const ids = (cards: SrsCardState[]) => cards.map((c) => c.key.itemId);

describe('thứ tự hàng đợi', () => {
  it('chia đúng nhóm, quá hạn lâu nhất đứng đầu, bỏ thẻ chưa đến hạn', () => {
    const queue = buildDailyQueue(
      [
        card('new', { id: 'mới' }),
        card('review', { id: 'mai', due: vn('11T04:00') }),
        card('review', { id: 'tối nay', due: vn('10T23:00') }),
        card('review', { id: 'sáng nay', due: vn('10T04:00') }),
        card('review', { id: 'trễ 1 ngày', due: vn('10T03:59') }),
        card('review', { id: 'trễ 5 ngày', due: vn('05T08:00') }),
        card('relearning', { id: 'học lại', due: vn('10T08:05') }),
        card('learning', { id: 'đang học', due: vn('10T08:01') }),
      ],
      SETTINGS,
      NOW,
    );
    expect(queue.day).toBe('2027-03-10');
    expect(ids(queue.relearn)).toEqual(['đang học', 'học lại']);
    expect(ids(queue.overdue)).toEqual(['trễ 5 ngày', 'trễ 1 ngày']);
    expect(ids(queue.dueToday)).toEqual(['sáng nay', 'tối nay']);
    expect(ids(queue.fresh)).toEqual(['mới']);
    expect(queue.newPaused).toBe(false);
  });

  it('thẻ mới theo thứ tự thêm vào; không sửa mảng đầu vào', () => {
    const cards = Object.freeze([
      card('new', { id: 'b', added: new Date(2) }),
      card('new', { id: 'a', added: new Date(1) }),
    ]) as SrsCardState[];
    expect(ids(buildDailyQueue(cards, SETTINGS, NOW).fresh)).toEqual(['a', 'b']);
  });

  it('thẻ đang học dở không biến mất khi qua mốc 4:00', () => {
    const learning = card('learning', { due: vn('10T04:05') });
    expect(buildDailyQueue([learning], SETTINGS, vn('10T03:56')).relearn).toHaveLength(1);
  });

  it('kho rỗng', () => {
    expect(buildDailyQueue([], SETTINGS, NOW)).toEqual({
      day: '2027-03-10', relearn: [], overdue: [], dueToday: [], fresh: [], newPaused: false,
    });
  });

  it('thẻ có hạn bị hỏng không làm sập hàng đợi', () => {
    const broken = { ...card('review'), due: 'rác' };
    expect(buildDailyQueue([broken, card('new')], SETTINGS, NOW).fresh).toHaveLength(1);
  });
});

describe('giới hạn thẻ mới', () => {
  const fresh = many(30, () => card('new'));
  const opened = (n: number, first: Date) => many(n, () => card('review', { first, last: first, due: vn('20T08:00') }));
  const freshCount = (cards: SrsCardState[], now: Date) => buildDailyQueue(cards, SETTINGS, now).fresh.length;

  it('trừ số thẻ đã mở trong ngày học', () => {
    expect(freshCount(fresh, NOW)).toBe(10);
    expect(freshCount([...fresh, ...opened(4, vn('10T07:00'))], NOW)).toBe(6);
    expect(freshCount([...fresh, ...opened(15, vn('10T07:00'))], NOW)).toBe(0);
  });

  it('mở lúc 1 giờ đêm tính cho ngày hôm trước', () => {
    const cards = [...fresh, ...opened(10, vn('10T01:00'))];
    expect(freshCount(cards, vn('10T03:59'))).toBe(0);
    expect(freshCount(cards, vn('10T04:00'))).toBe(10);
  });

  it('theo múi giờ trong cài đặt', () => {
    // 4:30 sáng ở Tokyo là 2:30 ở Việt Nam
    const cards = [...fresh, ...opened(10, vn('10T01:30'))];
    const now = vn('10T02:30');
    expect(freshCount(cards, now)).toBe(0);
    expect(buildDailyQueue(cards, { ...SETTINGS, timezone: 'Asia/Tokyo' }, now).fresh).toHaveLength(10);
  });
});

describe('trần thẻ ôn', () => {
  const overdue = (n: number) => many(n, (i) => card('review', { due: new Date(vn('02T08:00').getTime() + i * 60_000) }));

  it('lấy thẻ quá hạn trước, rồi mới tới thẻ hôm nay', () => {
    const queue = buildDailyQueue([...many(20, () => card('review', { due: NOW })), ...overdue(40)], SETTINGS, NOW);
    expect(queue.overdue).toHaveLength(40);
    expect(queue.dueToday).toHaveLength(10);
  });

  it('thẻ đã ôn hôm nay tính vào trần, nên ôn xong không bị nạp thêm', () => {
    const done = many(50, () => card('review', { last: vn('10T07:00'), due: vn('20T08:00') }));
    const queue = buildDailyQueue([...overdue(30), ...done], SETTINGS, NOW);
    expect(queue.overdue).toHaveLength(0);
  });

  it('thẻ quên hôm nay chỉ tính một lần', () => {
    const lapsed = many(5, () => card('relearning', { last: vn('10T07:59'), due: vn('10T08:09') }));
    const queue = buildDailyQueue([...overdue(50), ...lapsed], SETTINGS, NOW);
    expect(queue.relearn).toHaveLength(5);
    expect(queue.overdue).toHaveLength(45);
  });

  it('thẻ học dở từ hôm trước cũng chiếm chỗ trong trần', () => {
    const stale = many(5, () => card('relearning', { last: vn('08T08:00'), due: vn('08T08:10') }));
    const queue = buildDailyQueue([...overdue(50), ...stale], SETTINGS, NOW);
    expect(queue.relearn.length + queue.overdue.length + queue.dueToday.length).toBe(50);
  });

  it('thẻ mới mở hôm nay không ăn vào trần ôn', () => {
    const opened = many(10, () => card('learning', { first: vn('10T07:00'), last: vn('10T07:00'), due: vn('10T07:10') }));
    expect(buildDailyQueue([...overdue(50), ...opened], SETTINGS, NOW).overdue).toHaveLength(50);
  });

  it('ngừng thẻ mới khi số thẻ quá hạn vượt trần', () => {
    const fresh = many(5, () => card('new'));
    const atLimit = buildDailyQueue([...overdue(50), ...fresh], SETTINGS, NOW);
    expect([atLimit.newPaused, atLimit.fresh.length]).toEqual([false, 5]);
    const over = buildDailyQueue([...overdue(51), ...fresh], SETTINGS, NOW);
    expect([over.newPaused, over.fresh.length, over.overdue.length]).toEqual([true, 0, 50]);
  });
});

it('5.000 thẻ', () => {
  const cards = many(5000, (i) => card('review', { due: new Date(NOW.getTime() + (i - 2500) * 3_600_000), last: new Date(NOW.getTime() - i * 3_600_000) }));
  // Lấy lần nhanh nhất: chạy chung với các bài kiểm tra cơ sở dữ liệu nặng thì một lần đo có thể chậm gấp 10
  const run = () => {
    const begin = performance.now();
    buildDailyQueue(cards, SETTINGS, NOW);
    return performance.now() - begin;
  };
  const ms = Math.min(...Array.from({ length: 5 }, run));
  console.log(`buildDailyQueue 5.000 thẻ: ${ms.toFixed(1)}ms`);
  expect(ms).toBeLessThan(500);
});
