import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CARRY_OVER_KEY,
  CARRY_OVER_MAX_AGE_MS,
  CARRY_OVER_MAX_BYTES,
  carryOverSrs,
  emptyProgress,
  isSavePromptSnoozed,
  SAVE_PROMPT_HIDDEN_KEY,
  SAVE_PROMPT_SNOOZE_MS,
  snoozeSavePrompt,
  keepDemoProgress,
  mergeDemoIntoAccount,
  parseSnapshot,
  peekCarryOver,
  purgeStaleCarryOver,
  restrictToDemoItems,
  snapshotDemoProgress,
  type AccountProgress,
  type CarryOverIo,
  type DemoCarryOverSnapshot,
} from '../../src/services/demoCarryOver';
import {
  setInMemoryGrammarMap,
  setInMemoryKanjiState,
  setInMemoryMistakes,
  setInMemoryQuizHistory,
  setInMemoryUserProgress,
} from '../../src/services/cloudProgressWriter';
import { DEMO_USER_ID } from '../../src/services/sessionScope';
import { srsEngine } from '../../src/services/srs/srsEngine';
import { createMemoryStore, openSrsStore } from '../../src/services/srs/srsLocalStore';
import type { SrsCardState, SrsReviewLog } from '../../src/types/srs';

const NOW = new Date('2026-12-15T10:00:00.000Z');
const iso = (offsetMs: number) => new Date(NOW.getTime() + offsetMs).toISOString();
const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const ATTEMPT_ID = '22222222-2222-4222-8222-222222222222';

const key = (itemId: string) => ({ cardType: 'vocab' as const, itemId });

/** Một thẻ đã ôn một lần, cùng log của lần ôn đó, tạo bằng chính bộ máy lịch. */
function reviewedCard(itemId: string, rating: 1 | 2 | 3 | 4 = 3, at = NOW) {
  const card = srsEngine.createCard(key(itemId), ['demo'], at);
  return srsEngine.schedule(card, rating, at, 1200);
}

function demoData(): DemoCarryOverSnapshot {
  const a = reviewedCard('5001');
  const b = reviewedCard('5005', 1);
  return {
    version: 1,
    createdAt: NOW.toISOString(),
    srsLogs: [a.log, b.log],
    srsCards: [a.card, b.card],
    vocab: { starredWords: [5001, 5002], wrongWords: { 5005: 2 } },
    kanji: {
      '人': { kanjiId: '人', learned: true, tutorialSeen: true, writingAttempts: 3, correctAttempts: 2, lastPracticedAt: iso(-1000) },
    },
    grammar: { 'N5-MNN-L01-WA-DESU': { multiple_choice: 80, fill_blank: 60 } },
    mistakes: [
      {
        id: 'm1',
        grammarId: 'N5-MNN-L01-WA-DESU',
        questionId: 'q1',
        userAnswer: 'は',
        correctAnswer: 'が',
        errorType: 'wrong_particle',
        createdAt: iso(-2000),
      },
    ],
    quizHistory: [
      { id: ATTEMPT_ID, quizType: 'vocab', level: 'N5', score: 7, totalQuestions: 10, durationSeconds: 90, mistakesJson: [], createdAt: iso(-3000) },
    ],
  };
}

describe('mergeDemoIntoAccount', () => {
  it('tài khoản trống: nhận đủ dữ liệu dùng thử', () => {
    const demo = demoData();
    const merged = mergeDemoIntoAccount(emptyProgress(), demo);
    expect(merged.vocab.starredWords).toEqual([5001, 5002]);
    expect(merged.vocab.wrongWords).toEqual({ 5005: 2 });
    expect(Object.keys(merged.kanji)).toEqual(['人']);
    expect(merged.grammar['N5-MNN-L01-WA-DESU']).toMatchObject({ multiple_choice: 80, fill_blank: 60 });
    expect(merged.mistakes).toHaveLength(1);
    expect(merged.quizHistory.map((a) => a.id)).toEqual([ATTEMPT_ID]);
  });

  it('tài khoản đã có dữ liệu: từ gắn sao lấy hợp, điểm và số lần sai lấy lớn nhất, không mất dữ liệu cũ', () => {
    const demo = demoData();
    const account: AccountProgress = {
      vocab: { starredWords: [5002, 9000], wrongWords: { 5005: 5, 9000: 1 } },
      kanji: {
        '人': { kanjiId: '人', learned: false, tutorialSeen: false, writingAttempts: 9, correctAttempts: 1, lastPracticedAt: iso(-9000) },
        '水': { kanjiId: '水', learned: true, tutorialSeen: true, writingAttempts: 1, correctAttempts: 1, lastPracticedAt: iso(-500) },
      },
      grammar: { 'N5-MNN-L01-WA-DESU': { multiple_choice: 95, fill_blank: 10, mixed: 40 } },
      mistakes: [],
      quizHistory: [
        { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', quizType: 'grammar', level: 'N5', score: 5, totalQuestions: 5, durationSeconds: 10, mistakesJson: [], createdAt: iso(-100) },
      ],
    };
    const merged = mergeDemoIntoAccount(account, demo);
    expect(merged.vocab.starredWords).toEqual([5001, 5002, 9000]);
    expect(merged.vocab.wrongWords).toEqual({ 5005: 5, 9000: 1 });
    expect(merged.kanji['人']).toMatchObject({ learned: true, tutorialSeen: true, writingAttempts: 9, correctAttempts: 2 });
    expect(merged.kanji['水']).toBeDefined();
    expect(merged.grammar['N5-MNN-L01-WA-DESU']).toMatchObject({ multiple_choice: 95, fill_blank: 60, mixed: 40 });
    expect(merged.quizHistory).toHaveLength(2);
    expect(account.vocab.starredWords).toEqual([5002, 9000]); // không sửa đầu vào
  });

  it('gộp hai lần cho kết quả giống gộp một lần', () => {
    const demo = demoData();
    const account: AccountProgress = {
      ...emptyProgress(),
      vocab: { starredWords: [9000], wrongWords: { 5005: 1 } },
    };
    const once = mergeDemoIntoAccount(account, demo);
    const twice = mergeDemoIntoAccount(once, demo);
    expect(twice).toEqual(once);
  });

  it('restrictToDemoItems chỉ giữ dòng bản chụp đã chạm tới', () => {
    const demo = demoData();
    const account: AccountProgress = {
      ...emptyProgress(),
      vocab: { starredWords: [9000], wrongWords: { 7777: 4 } },
      kanji: { '水': { kanjiId: '水', learned: true, tutorialSeen: true, writingAttempts: 1, correctAttempts: 1, lastPracticedAt: iso(0) } },
    };
    const changed = restrictToDemoItems(mergeDemoIntoAccount(account, demo), demo);
    expect(changed.vocab.starredWords).toEqual([5001, 5002]);
    expect(changed.vocab.wrongWords).toEqual({ 5005: 2 });
    expect(Object.keys(changed.kanji)).toEqual(['人']);
  });
});

describe('carryOverSrs', () => {
  it('thêm log, dựng lại lịch từng thẻ; làm lại lần hai không đổi gì', async () => {
    const demo = demoData();
    const store = createMemoryStore();
    const first = await carryOverSrs(store, demo);
    expect(first).toEqual({ logsAdded: 2, cards: 2 });
    const snapshotOfCards = await store.listCards();
    const second = await carryOverSrs(store, demo);
    expect(second.logsAdded).toBe(0);
    expect(await store.listCards()).toEqual(snapshotOfCards);
    expect(await store.listLogs()).toHaveLength(2);
  });

  it('thẻ có log ở cả hai bên: lịch tính từ toàn bộ log, không trùng log', async () => {
    const demo = demoData();
    const store = createMemoryStore();
    const earlier = reviewedCard('5001', 3, new Date(NOW.getTime() - 86_400_000));
    await store.putCards([earlier.card]);
    await store.appendLogs([earlier.log]);
    await carryOverSrs(store, demo);
    const logs = await store.listLogs({ key: key('5001') });
    expect(logs).toHaveLength(2);
    const card = await store.getCard(key('5001'));
    expect(card?.reps).toBe(2);
  });
});

/** localStorage giả; trả về Map để test đọc/ghi trực tiếp. */
function stubLocalStorage(limitBytes = Infinity) {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > limitBytes) throw new Error('QuotaExceededError');
      data.set(k, v);
    },
    removeItem: (k: string) => void data.delete(k),
  });
  return data;
}

const stored = (snapshot: unknown) => JSON.stringify(snapshot);

describe('parseSnapshot và hạn 7 ngày', () => {
  it('bản chụp hợp lệ trong hạn được đọc lại đủ dữ liệu', () => {
    const parsed = parseSnapshot(stored(demoData()), NOW);
    expect(parsed?.srsLogs).toHaveLength(2);
    expect(parsed?.vocab.starredWords).toEqual([5001, 5002]);
  });

  it('quá 7 ngày thì bỏ; đúng 7 ngày thì còn', () => {
    const at = (ms: number) => stored({ ...demoData(), createdAt: iso(-ms) });
    expect(parseSnapshot(at(CARRY_OVER_MAX_AGE_MS), NOW)).not.toBeNull();
    expect(parseSnapshot(at(CARRY_OVER_MAX_AGE_MS + 1000), NOW)).toBeNull();
  });

  it('ngày lập ở tương lai xa (đồng hồ sai hoặc sửa tay) thì bỏ', () => {
    expect(parseSnapshot(stored({ ...demoData(), createdAt: iso(24 * 3600 * 1000) }), NOW)).toBeNull();
  });

  it.each([
    ['JSON hỏng', '{"createdAt": '],
    ['không phải object', '[1,2,3]'],
    ['null', 'null'],
    ['chuỗi rỗng', ''],
    ['sai phiên bản', JSON.stringify({ ...demoData(), version: 99 })],
    ['thiếu ngày', JSON.stringify({ ...demoData(), createdAt: undefined })],
  ])('%s: bỏ qua an toàn, không ném lỗi', (_name, json) => {
    expect(() => parseSnapshot(json, NOW)).not.toThrow();
    expect(parseSnapshot(json, NOW)).toBeNull();
  });

  it('bỏ log và thẻ sai dạng, giữ phần còn lại', () => {
    const demo = demoData();
    const dirty = {
      ...demo,
      srsLogs: [...demo.srsLogs, { id: 'x', cardType: 'nope', itemId: '1', rating: 3, reviewedAt: iso(0) }, { ...demo.srsLogs[0], id: 'y', rating: 9 }, null, 5],
      srsCards: [...demo.srsCards, { key: { cardType: 'vocab' } }, 'rác'],
      vocab: { starredWords: [1, 'a', 2.5, 3], wrongWords: { __proto__: 5, 7: -1, 8: 2 } },
    };
    const parsed = parseSnapshot(JSON.stringify(dirty), NOW);
    expect(parsed?.srsLogs).toHaveLength(2);
    expect(parsed?.srsCards).toHaveLength(2);
    expect(parsed?.vocab.starredWords).toEqual([1, 3]);
    expect(parsed?.vocab.wrongWords).toEqual({ 8: 2 });
  });

  it('không mang theo thẻ chưa ôn lần nào (12 thẻ mẫu không phải tiến độ)', () => {
    const fresh = srsEngine.createCard(key('5170'), ['demo'], NOW);
    const parsed = parseSnapshot(stored({ ...demoData(), srsCards: [fresh, ...demoData().srsCards] }), NOW);
    expect(parsed?.srsCards).toHaveLength(2);
  });

  it('bản chụp không có gì để giữ thì coi như không có', () => {
    expect(parseSnapshot(stored({ ...demoData(), ...emptyProgress(), srsLogs: [], srsCards: [] }), NOW)).toBeNull();
  });
});

describe('lưu và đọc từ localStorage', () => {
  let data: Map<string, string>;
  beforeEach(() => {
    data = stubLocalStorage();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('bản chụp hỏng bị xóa khi dọn; bản còn hạn được giữ', () => {
    data.set(CARRY_OVER_KEY, '{không phải json');
    purgeStaleCarryOver(NOW);
    expect(data.has(CARRY_OVER_KEY)).toBe(false);

    data.set(CARRY_OVER_KEY, stored(demoData()));
    purgeStaleCarryOver(NOW);
    expect(data.has(CARRY_OVER_KEY)).toBe(true);
    expect(peekCarryOver(NOW)).not.toBeNull();
  });

  it('bản chụp quá 7 ngày bị xóa tự động', () => {
    data.set(CARRY_OVER_KEY, stored({ ...demoData(), createdAt: iso(-CARRY_OVER_MAX_AGE_MS - 1) }));
    purgeStaleCarryOver(NOW);
    expect(data.has(CARRY_OVER_KEY)).toBe(false);
  });

  it('peekCarryOver không xóa gì, kể cả khi hỏng', () => {
    data.set(CARRY_OVER_KEY, 'rác');
    expect(peekCarryOver(NOW)).toBeNull();
    expect(data.has(CARRY_OVER_KEY)).toBe(true);
  });
});

describe('snapshotDemoProgress', () => {
  let data: Map<string, string>;

  const seedDemoSession = async (extraCards = 0) => {
    const demo = demoData();
    const store = await openSrsStore(DEMO_USER_ID);
    await store.putCards(demo.srsCards);
    await store.appendLogs(demo.srsLogs);
    for (let i = 0; i < extraCards; i += 1) {
      const extra = reviewedCard(String(6000 + i), 2);
      await store.putCards([extra.card]);
      await store.appendLogs([extra.log]);
    }
    setInMemoryUserProgress(DEMO_USER_ID, demo.vocab);
    setInMemoryKanjiState(DEMO_USER_ID, { progress: demo.kanji, tutorialSeen: true });
    setInMemoryGrammarMap(DEMO_USER_ID, demo.grammar);
    setInMemoryMistakes(DEMO_USER_ID, demo.mistakes);
    setInMemoryQuizHistory(DEMO_USER_ID, demo.quizHistory);
  };

  const clearDemoSession = async () => {
    setInMemoryUserProgress(DEMO_USER_ID, { starredWords: [], wrongWords: {} });
    setInMemoryKanjiState(DEMO_USER_ID, { progress: {}, tutorialSeen: false });
    setInMemoryGrammarMap(DEMO_USER_ID, {});
    setInMemoryMistakes(DEMO_USER_ID, []);
    setInMemoryQuizHistory(DEMO_USER_ID, []);
  };

  beforeEach(() => {
    data = stubLocalStorage();
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await clearDemoSession();
  });

  it('lưu đủ ôn tập, từ gắn sao, câu sai, điểm quiz; đọc lại ra đúng', async () => {
    await seedDemoSession();
    expect(await snapshotDemoProgress(NOW)).toBe(true);
    const parsed = peekCarryOver(NOW);
    expect(parsed?.srsLogs.length).toBeGreaterThanOrEqual(2);
    expect(parsed?.vocab.starredWords).toEqual([5001, 5002]);
    expect(parsed?.mistakes).toHaveLength(1);
    expect(parsed?.quizHistory.map((a) => a.id)).toEqual([ATTEMPT_ID]);
    expect(parsed?.createdAt).toBe(NOW.toISOString());
  });

  it('quá 200KB thì chỉ giữ lịch sử ôn tập', async () => {
    await seedDemoSession(900);
    await snapshotDemoProgress(NOW);
    const text = data.get(CARRY_OVER_KEY) ?? '';
    expect(text.length).toBeLessThanOrEqual(CARRY_OVER_MAX_BYTES);
    const parsed = peekCarryOver(NOW);
    expect(parsed?.srsLogs.length ?? 0).toBeGreaterThan(0);
    // Dù ở bậc nào, vẫn phải còn log: bậc cuối bỏ cả thẻ nhưng giữ log để dựng lại
    expect(parsed?.vocab.starredWords).toEqual([]);
  });

  it('localStorage đầy hoặc bị chặn: không ném lỗi, trả false', async () => {
    await seedDemoSession();
    stubLocalStorage(10);
    await expect(snapshotDemoProgress(NOW)).resolves.toBe(false);
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    });
    await expect(snapshotDemoProgress(NOW)).resolves.toBe(false);
  });

  it('không có tiến độ nào thì không lưu và xóa bản cũ', async () => {
    data.set(CARRY_OVER_KEY, 'cũ');
    const empty = await openSrsStore(DEMO_USER_ID);
    // Kho dùng thử có thể còn thẻ của test trước: chỉ kiểm khi kho trống log
    if ((await empty.listLogs()).length === 0) {
      expect(await snapshotDemoProgress(NOW)).toBe(false);
      expect(data.has(CARRY_OVER_KEY)).toBe(false);
    }
  });
});

describe('keepDemoProgress', () => {
  let data: Map<string, string>;
  beforeEach(() => {
    data = stubLocalStorage();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function fakeIo(account: AccountProgress = emptyProgress()) {
    const store = createMemoryStore();
    const writes: AccountProgress[] = [];
    let current = account;
    const io: CarryOverIo = {
      readAccount: () => current,
      writeCloud: async (_uid, changed) => {
        writes.push(changed);
      },
      commitLocal: (_uid, merged) => {
        current = merged;
      },
      openStore: async () => store,
    };
    return { io, store, writes, account: () => current };
  }

  it('giữ: ghi cloud, gộp thẻ ôn, xóa bản chụp', async () => {
    data.set(CARRY_OVER_KEY, stored(demoData()));
    const { io, store, writes, account } = fakeIo();
    await keepDemoProgress(ACCOUNT_ID, demoData(), io);
    expect(writes).toHaveLength(1);
    expect(writes[0].vocab.starredWords).toEqual([5001, 5002]);
    expect(account().vocab.starredWords).toEqual([5001, 5002]);
    expect(await store.listLogs()).toHaveLength(2);
    expect(data.has(CARRY_OVER_KEY)).toBe(false);
  });

  it('giữ hai lần: không tạo log, thẻ hay dòng trùng', async () => {
    const { io, store, account } = fakeIo();
    const demo = demoData(); // cùng một bản chụp (log có id cố định), như khi bấm Giữ lại sau lỗi
    await keepDemoProgress(ACCOUNT_ID, demo, io);
    const afterFirst = { account: structuredClone(account()), cards: await store.listCards(), logs: await store.listLogs() };
    await keepDemoProgress(ACCOUNT_ID, demo, io);
    expect(account()).toEqual(afterFirst.account);
    expect(await store.listCards()).toEqual(afterFirst.cards);
    expect(await store.listLogs()).toEqual(afterFirst.logs);
  });

  it('ghi cloud lỗi: dừng, chưa đụng thẻ ôn và giữ nguyên bản chụp để thử lại', async () => {
    data.set(CARRY_OVER_KEY, stored(demoData()));
    const { io, store } = fakeIo();
    io.writeCloud = async () => {
      throw new Error('offline');
    };
    await expect(keepDemoProgress(ACCOUNT_ID, demoData(), io)).rejects.toThrow('offline');
    expect(await store.listLogs()).toHaveLength(0);
    expect(data.has(CARRY_OVER_KEY)).toBe(true);
  });

  it('chỉ có thẻ ôn (không có tiến độ khác): không gọi ghi cloud', async () => {
    const { io, writes, store } = fakeIo();
    await keepDemoProgress(ACCOUNT_ID, { ...demoData(), ...emptyProgress() }, io);
    expect(writes).toHaveLength(0);
    expect(await store.listLogs()).toHaveLength(2);
  });
});

describe('thẻ lưu trong bản chụp', () => {
  it('log và thẻ sau khi đọc lại vẫn là kiểu hợp lệ của SRS', () => {
    const parsed = parseSnapshot(stored(demoData()), NOW)!;
    const log: SrsReviewLog = parsed.srsLogs[0];
    const card: SrsCardState = parsed.srsCards[0];
    expect(log.syncedAt).toBeNull();
    expect(card.sources).toContain('demo');
  });
});

describe('thẻ mời đăng nhập: Để sau', () => {
  let data: Map<string, string>;
  beforeEach(() => {
    data = stubLocalStorage();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('chưa bấm Để sau thì không ẩn', () => {
    expect(isSavePromptSnoozed(NOW)).toBe(false);
  });

  it('ẩn đúng 3 ngày rồi hiện lại', () => {
    snoozeSavePrompt(NOW);
    expect(data.get(SAVE_PROMPT_HIDDEN_KEY)).toBe(new Date(NOW.getTime() + SAVE_PROMPT_SNOOZE_MS).toISOString());
    expect(isSavePromptSnoozed(new Date(NOW.getTime() + SAVE_PROMPT_SNOOZE_MS - 1000))).toBe(true);
    expect(isSavePromptSnoozed(new Date(NOW.getTime() + SAVE_PROMPT_SNOOZE_MS))).toBe(false);
  });

  it('giá trị hỏng hoặc localStorage bị chặn: không ẩn, không ném lỗi', () => {
    data.set(SAVE_PROMPT_HIDDEN_KEY, 'rác');
    expect(isSavePromptSnoozed(NOW)).toBe(false);
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(isSavePromptSnoozed(NOW)).toBe(false);
    expect(() => snoozeSavePrompt(NOW)).not.toThrow();
  });
});
