import { isDeepStrictEqual } from 'node:util';
import { createEmptyCard, fsrs, type Card, type Grade } from 'ts-fsrs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cardKeyToString, createSrsEngine, parseCardKey } from '../../src/services/srs/srsEngine';
import type { CardKey, Rating, SrsCardState, SrsReviewLog, SrsSchedule } from '../../src/types/srs';

const MINUTE = 60_000;
const DAY = 86_400_000;
const RATINGS: Rating[] = [1, 2, 3, 4];
const START = new Date('2027-01-01T00:00:00.000Z');
const KEY: CardKey = { cardType: 'vocab', itemId: '42' };

const engine = createSrsEngine({ enableFuzz: false });
const fuzzy = createSrsEngine({ enableFuzz: true });

/** Số ngẫu nhiên có seed: lần nào chạy cũng ra cùng một dãy. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Step {
  rating: Rating;
  at: Date;
}

/** 1–30 lần ôn. Một nửa khoảng cách nằm trong 1 giờ để đi đủ các bước học trong ngày. */
function randomSteps(random: () => number): Step[] {
  let time = START.getTime() + Math.floor(random() * DAY);
  return Array.from({ length: 1 + Math.floor(random() * 30) }, () => {
    const step = { rating: RATINGS[Math.floor(random() * 4)], at: new Date(time) };
    time += MINUTE + Math.floor(random() * (random() < 0.5 ? 59 * MINUTE : 60 * DAY - MINUTE));
    return step;
  });
}

function shuffled<T>(items: T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

function scheduleOf({ key: _key, sources: _sources, addedAt: _addedAt, ...schedule }: SrsCardState): SrsSchedule {
  return schedule;
}

function study(target: typeof engine, key: CardKey, steps: Step[]) {
  let card = target.createCard(key, ['star'], steps[0].at);
  const logs: SrsReviewLog[] = [];
  for (const { rating, at } of steps) {
    const result = target.schedule(card, rating, at);
    card = result.card;
    logs.push(result.log);
  }
  return { card, logs };
}

/** Thẻ đã qua giai đoạn học, đang ở 'review'. */
function reviewCard(target = engine, key = KEY) {
  return study(target, key, [
    { rating: 3, at: START },
    { rating: 3, at: new Date(START.getTime() + 10 * MINUTE) },
    { rating: 3, at: new Date(START.getTime() + 3 * DAY) },
  ]);
}

describe('1.000 chuỗi ôn ngẫu nhiên', () => {
  it('khớp ts-fsrs ở từng lần ôn', () => {
    const random = mulberry32(49);
    const lib = fsrs({ request_retention: 0.9, enable_fuzz: false });
    const mismatches: unknown[] = [];
    const seenStates = new Set<string>();
    let reviews = 0;

    for (let i = 0; i < 1000; i++) {
      const steps = randomSteps(random);
      let ours = engine.createCard({ cardType: 'jlpt', itemId: `q:${i}` }, ['mistake'], steps[0].at);
      let theirs: Card = createEmptyCard(steps[0].at);

      for (const { rating, at } of steps) {
        // Qua JSON như khi lưu xuống kho rồi đọc lên.
        ours = JSON.parse(JSON.stringify(engine.schedule(ours, rating, at).card)) as SrsCardState;
        theirs = lib.next(theirs, at, rating as Grade).card;
        reviews++;
        seenStates.add(ours.state);

        const numbers = [ours.stability, ours.difficulty, ours.scheduledDays, ours.learningStep, ours.reps, ours.lapses];
        const ok =
          numbers.every(Number.isFinite) &&
          Math.abs(ours.stability - theirs.stability) < 1e-6 &&
          Math.abs(ours.difficulty - theirs.difficulty) < 1e-6 &&
          ours.scheduledDays === theirs.scheduled_days &&
          ours.due === theirs.due.toISOString() &&
          ours.reps === theirs.reps &&
          ours.lapses === theirs.lapses;
        if (!ok) mismatches.push({ i, rating, ours, theirs });
      }
    }

    expect(mismatches).toEqual([]);
    expect(reviews).toBeGreaterThan(10_000);
    expect([...seenStates].sort()).toEqual(['learning', 'relearning', 'review']);
  });

  it.each([
    ['tắt fuzz', engine],
    ['bật fuzz', fuzzy],
  ])('replay ra đúng lịch đang lưu dù log bị trùng, đảo thứ tự, lẫn thẻ khác (%s)', (_name, target) => {
    const random = mulberry32(50);
    const wrong: number[] = [];

    for (let i = 0; i < 1000; i++) {
      const itemId = String(i);
      const { card, logs } = study(target, { cardType: 'vocab', itemId }, randomSteps(random));
      const other = study(target, { cardType: 'kanji', itemId }, randomSteps(random));
      const messy = shuffled([...logs, ...logs, ...other.logs], random);

      const rebuilt = target.replay(card.key, messy);
      if (!isDeepStrictEqual(rebuilt, scheduleOf(card))) wrong.push(i);
    }

    expect(wrong).toEqual([]);
  });
});

describe('createCard', () => {
  it('tạo thẻ mới đến hạn ngay', () => {
    expect(engine.createCard(KEY, ['star', 'roadmap', 'star'], START)).toEqual({
      key: KEY,
      sources: ['star', 'roadmap'],
      addedAt: START.toISOString(),
      state: 'new',
      stability: 0,
      difficulty: 0,
      learningStep: 0,
      scheduledDays: 0,
      reps: 0,
      lapses: 0,
      due: START.toISOString(),
      firstReview: null,
      lastReview: null,
    });
  });
});

describe('schedule', () => {
  it('không sửa thẻ đầu vào, giữ nguồn và ngày thêm', () => {
    const card = engine.createCard(KEY, ['star'], START);
    const before = structuredClone(card);
    const next = engine.schedule(card, 3, new Date(START.getTime() + DAY)).card;

    expect(card).toEqual(before);
    expect(next).toMatchObject({ key: KEY, sources: ['star'], addedAt: before.addedAt, state: 'learning' });
  });

  it('firstReview là lần ôn đầu, không đổi về sau', () => {
    const { card } = reviewCard();
    expect(card.firstReview).toBe(START.toISOString());
    expect(card.lastReview).toBe(new Date(START.getTime() + 3 * DAY).toISOString());
  });

  it('ghi log chưa đồng bộ, mỗi log một id', () => {
    const { logs } = reviewCard();
    expect(new Set(logs.map((log) => log.id)).size).toBe(3);
    expect(logs[0]).toMatchObject({
      cardType: 'vocab',
      itemId: '42',
      rating: 3,
      reviewedAt: START.toISOString(),
      durationMs: null,
      syncedAt: null,
    });
  });

  it.each([
    [undefined, null],
    [null, null],
    [Number.NaN, null],
    [1234.6, 1235],
    [-5, 0],
    [9_000_000, 600_000],
  ])('durationMs %s → %s', (input, expected) => {
    const card = engine.createCard(KEY, ['star'], START);
    expect(engine.schedule(card, 3, START, input).log.durationMs).toBe(expected);
  });

  it.each([
    ['lùi 2 ngày', -2 * DAY],
    ['lùi 1 phút', -MINUTE],
    ['trùng mili-giây', 0],
  ])('đồng hồ máy %s: vẫn chấm được và replay ra đúng lịch', (_name, shift) => {
    const { card, logs } = reviewCard();
    const last = Date.parse(card.lastReview!);
    const result = engine.schedule(card, 1, new Date(last + shift));

    expect(Date.parse(result.log.reviewedAt)).toBe(last + 1);
    expect(result.card.lastReview).toBe(result.log.reviewedAt);
    expect(engine.replay(KEY, [result.log, ...logs])).toEqual(scheduleOf(result.card));
  });
});

describe('id của log khi trang không chạy https', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('vẫn là UUID v4', () => {
    const real = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) });
    const ids = reviewCard().logs.map((log) => log.id);

    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('previewIntervals', () => {
  it('thẻ mới', () => {
    const card = engine.createCard(KEY, ['star'], START);
    expect(engine.previewIntervals(card, START)).toEqual({ 1: '1p', 2: '6p', 3: '10p', 4: '8 ngày' });
  });

  it.each([
    [1, '1 ngày'],
    [29, '29 ngày'],
    [30, '1 tháng'],
    [50, '1,7 tháng'],
    [60, '2 tháng'],
    [359, '12 tháng'],
    [360, '1 năm'],
    [364, '1 năm'],
    [365, '1 năm'],
    [550, '1,5 năm'],
  ])('%i ngày → "%s"', (days, label) => {
    // Retention 0.9 nên khoảng cách bằng stability; ôn ngay trong ngày với nút Tốt không làm nó đổi.
    const card: SrsCardState = {
      ...reviewCard().card,
      state: 'learning',
      learningStep: 1,
      stability: days,
      lastReview: START.toISOString(),
    };
    const now = new Date(START.getTime() + MINUTE);
    const next = engine.schedule(card, 3, now).card;
    expect(next.scheduledDays).toBe(days);
    expect(engine.previewIntervals(card, now)[3]).toBe(label);
  });
});

describe('fuzz', () => {
  const longCard = (itemId: string) => {
    const { card } = reviewCard(fuzzy, { cardType: 'vocab', itemId });
    return { ...card, stability: 100 };
  };

  it('nhãn trên nút đúng bằng lịch nhận được, dù bấm muộn vài giây', () => {
    const shown = new Date(START.getTime() + 20 * DAY);
    for (let i = 0; i < 200; i++) {
      const card = { ...longCard(String(i)), stability: 12 };
      const labels = fuzzy.previewIntervals(card, shown);
      for (const rating of [2, 3, 4] as const) {
        const clicked = new Date(shown.getTime() + 1000 + i * 37);
        const next = fuzzy.schedule(card, rating, clicked).card;
        expect(fuzzy.previewIntervals(card, clicked)).toEqual(labels);
        if (next.scheduledDays < 30) expect(labels[rating]).toBe(`${next.scheduledDays} ngày`);
      }
    }
  });

  it('rải các thẻ học cùng lúc sang nhiều ngày', () => {
    const now = new Date(START.getTime() + 60 * DAY);
    const days = (target: typeof engine) =>
      new Set(Array.from({ length: 100 }, (_, i) => target.schedule(longCard(String(i)), 3, now).card.scheduledDays));

    expect(days(engine).size).toBe(1);
    expect(days(fuzzy).size).toBeGreaterThan(5);
  });
});

describe('khóa thẻ', () => {
  it('đổi qua lại đúng, kể cả khi itemId có dấu ":"', () => {
    const key: CardKey = { cardType: 'jlpt', itemId: 'n5:read:1' };
    expect(cardKeyToString(key)).toBe('jlpt:n5:read:1');
    expect(parseCardKey('jlpt:n5:read:1')).toEqual(key);
  });

  it.each(['', ':', 'vocab', 'vocab:', ':42', 'toString:1', 'word:42', `vocab:${'x'.repeat(129)}`])('"%s" → null', (value) => {
    expect(parseCardKey(value)).toBeNull();
  });
});

describe('replay', () => {
  it('hai máy ôn trùng mili-giây: không lỗi, máy nào cũng ra một kết quả', () => {
    const { card, logs } = reviewCard();
    const at = new Date(START.getTime() + 10 * DAY);
    const same = [1, 2, 3, 4].map((rating) => ({ ...engine.schedule(card, rating as Rating, at).log }));
    expect(new Set(same.map((log) => log.reviewedAt)).size).toBe(1);

    const all = [...logs, ...same];
    const expected = engine.replay(KEY, all)!;
    expect(expected.reps).toBe(7);
    expect(expected.lastReview).toBe(at.toISOString());
    expect(Number.isFinite(expected.stability)).toBe(true);

    const random = mulberry32(51);
    for (let i = 0; i < 50; i++) expect(engine.replay(KEY, shuffled(all, random))).toEqual(expected);

    // Ôn tiếp từ thẻ dựng lại vẫn khớp với nhật ký
    const next = engine.schedule({ ...card, ...expected }, 3, at);
    expect(engine.replay(KEY, [...all, next.log])).toEqual(scheduleOf(next.card));
  });

  it('trả null khi thẻ chưa có log', () => {
    expect(engine.replay(KEY, [])).toBeNull();
    expect(engine.replay({ cardType: 'kanji', itemId: '42' }, reviewCard().logs)).toBeNull();
  });
});

it('xếp lịch 5.000 thẻ', () => {
  const { card } = reviewCard();
  const now = new Date(START.getTime() + 10 * DAY);
  const run = () => {
    const begin = performance.now();
    for (let i = 0; i < 5000; i++) engine.schedule(card, RATINGS[i % 4], now);
    return performance.now() - begin;
  };
  // Lấy lần nhanh nhất: máy bận chỉ làm một lần đo chậm đi. Mục tiêu NFR-13 đo trên máy thật.
  const fastest = Math.min(...Array.from({ length: 5 }, run));
  expect(fastest).toBeLessThan(500);
});
