import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setInMemoryMistakes, setInMemoryUserProgress } from '../../src/services/cloudProgressWriter';
import {
  ensureJlptCurriculumLoaded,
  getCurriculumSnapshotSync,
  getLiveGrammarBooks,
  getLiveJlptReadingPassages,
  getLiveVocabForUnit,
} from '../../src/services/curriculumStore';
import { DEMO_USER_ID, setActiveAuthenticatedUserId } from '../../src/services/sessionScope';
import { cardKeyToString, srsEngine } from '../../src/services/srs/srsEngine';
import {
  collectEnrollment,
  completedLessonLinks,
  itemsOfLessonLink,
  mergeEnrollment,
  reconcileEnrollment,
  type EnrollmentCandidate,
} from '../../src/services/srs/srsEnrollment';
import {
  createMemoryStore,
  loadSrsSettings,
  openSrsStore,
  reviewCard,
  saveSrsSettings,
} from '../../src/services/srs/srsLocalStore';
import {
  createDefaultStageRoadmapState,
  generateStageMap,
  saveStageRoadmapState,
  type UserStageRoadmapState,
} from '../../src/services/stageRoadmapService';
import type { GrammarMistake } from '../../src/types/grammar';
import type { CardKey, SrsCardState, SrsReviewLog } from '../../src/types/srs';

const USER = 'tester';
const NOW = new Date('2027-03-10T01:00:00.000Z');
const snapshot = getCurriculumSnapshotSync();
const WORD: CardKey = { cardType: 'vocab', itemId: '5001' };

const ids = (keys: CardKey[]) => keys.map(cardKeyToString);
const scheduleOf = ({ key: _k, sources: _s, addedAt: _a, ...schedule }: SrsCardState) => schedule;
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

function mistake(grammarId: string, questionId: string): GrammarMistake {
  return {
    id: `${grammarId}_${questionId}`, grammarId, questionId, userAnswer: 'a', correctAnswer: 'b',
    errorType: 'wrong_grammar', createdAt: NOW.toISOString(),
  } as GrammarMistake;
}

function fixedStages(level: 'N5' | 'N3', textbookId: string) {
  const state = createDefaultStageRoadmapState('2027-03-01');
  return generateStageMap({
    mode: 'fixed', level, textbookId, userId: USER, snapshot,
    startDate: state.fixedStartDate, dailyMinutesTarget: state.fixedDailyMinutesTarget, totalStages: 20,
  });
}

beforeEach(() => {
  const data = new Map<string, string>();
  const localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
  };
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage }));
  setInMemoryMistakes(USER, []);
  setInMemoryUserProgress(USER, { starredWords: [], wrongWords: {} });
});
afterEach(() => {
  setActiveAuthenticatedUserId(null);
  vi.unstubAllGlobals();
});

describe('itemsOfLessonLink', () => {
  const unit1 = getLiveVocabForUnit(snapshot, 'N5', 'N5-U1').map((w) => `vocab:${w.id}`);

  it.each([
    '/vocabulary/n5/book/minna-n5/N5-U1',
    '/flashcard/n5/book/minna-n5/N5-U1',
    '/vocabulary/n5/1',
    '/vocabulary/quiz?level=N5&book=minna-n5&unit=1&unitDbId=N5-U1&autoStart=1',
  ])('%s → đủ từ của Bài 1', (to) => {
    expect(unit1.length).toBeGreaterThan(10);
    expect(ids(itemsOfLessonLink(to, snapshot))).toEqual(unit1);
  });

  it('Kanji: đúng nhóm, hết danh sách thì quay vòng', () => {
    const n5 = snapshot.kanjis.filter((k) => k.jlptLevel === 'N5').map((k) => `kanji:${k.id}`);
    expect(ids(itemsOfLessonLink('/kanji?level=N5&group=2&size=3', snapshot))).toEqual(n5.slice(3, 6));
    const last = Math.ceil(n5.length / 7);
    expect(itemsOfLessonLink(`/kanji?level=N5&group=${last}&size=7`, snapshot)).toHaveLength(7);
  });

  it('ngữ pháp: mọi mẫu của chương', () => {
    const book = getLiveGrammarBooks(snapshot)[0];
    const chapter = book.chapters[0];
    expect(chapter.grammars.length).toBeGreaterThan(0);
    expect(ids(itemsOfLessonLink(`/grammar/${book.id}/${chapter.id}`, snapshot)).sort()).toEqual(
      chapter.grammars.map((g) => `grammar:${g.id}`).sort(),
    );
  });

  it.each([
    '/grammar', '/grammar/mistakes', '/kanji?level=N5', '/vocabulary/n5', '/vocabulary/unmastered?level=N5',
    '/games?game=slash&level=N5&unit=1', '/jlpt/kanji?level=N5&lesson=1', '/vocabulary/n5/book/minna-n5',
    '/vocabulary/n5/book/minna-n5/%E0%A4', '', 'https://example.com/x',
  ])('"%s" không phải bài cụ thể → rỗng', (to) => {
    expect(itemsOfLessonLink(to, snapshot)).toEqual([]);
  });
});

describe('completedLessonLinks', () => {
  const stages = fixedStages('N5', 'minna-n5');
  const base = createDefaultStageRoadmapState('2027-03-01');
  const links = (patch: Partial<UserStageRoadmapState>) => completedLessonLinks({ ...base, ...patch }, snapshot, USER);

  it('chưa học gì → rỗng', () => {
    expect(links({})).toEqual([]);
  });

  it('chỉ lấy việc đã xong; màn đã xong thì lấy hết', () => {
    expect(links({ completedTaskIds: [stages[0].tasks[0].id] })).toEqual([stages[0].tasks[0].to]);
    const record = { stageId: stages[0].id, completedAt: '', completedDate: '', stars: 3 as const, onlineMinutesSpent: 1 };
    expect(links({ completedStages: { [stages[0].id]: record } })).toEqual(stages[0].tasks.map((t) => t.to));
  });

  it('giữ bài của giáo trình cũ sau khi người dùng đổi cấp độ', () => {
    const n3 = fixedStages('N3', 'mimi-n3')[0].tasks[0];
    const done = links({ completedTaskIds: [stages[0].tasks[0].id, n3.id] });
    expect(done).toEqual(expect.arrayContaining([stages[0].tasks[0].to, n3.to]));
  });

  it('lộ trình riêng, và bỏ qua chặng bảng chữ cái', () => {
    const plan = {
      id: 'p1', name: 'x', level: 'N5' as const, textbookId: 'minna-n5', startDate: '2027-03-01', dailyMinutesTarget: 15 as const,
      totalStages: 10, studyWeekdays: [1, 2, 3], skills: ['vocab' as const], reminderTime: '20:00', repeatIntervalMinutes: 5 as const,
      includeKanaStarter: true,
    };
    const custom = generateStageMap({ ...plan, mode: 'custom', customRoadmapId: 'p1', userId: USER, snapshot });
    const kana = custom.find((s) => s.id.includes('-kana-'))!;
    const lesson = custom.find((s) => !s.id.includes('-kana-'))!;
    const patch = { customConfig: plan, customRoadmaps: [plan] };
    expect(links({ ...patch, completedTaskIds: kana.tasks.map((t) => t.id) })).toEqual([]);
    expect(links({ ...patch, completedTaskIds: [lesson.tasks[0].id] })).toEqual([lesson.tasks[0].to]);
  });
});

describe('mergeEnrollment', () => {
  const a: EnrollmentCandidate = { key: WORD, source: 'roadmap' };

  it('gộp nguồn khi một mục đến từ nhiều nơi', () => {
    const cards = mergeEnrollment([], [a, { ...a, source: 'star' }, a], NOW);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ state: 'new', sources: ['roadmap', 'star'] });
  });

  it('thẻ đã ôn chỉ được thêm nguồn, lịch giữ nguyên', () => {
    const studied = srsEngine.schedule(srsEngine.createCard(WORD, ['roadmap'], NOW), 3, NOW).card;
    const [updated] = mergeEnrollment([studied], [{ ...a, source: 'star' }], later(60));
    expect(updated).toEqual({ ...studied, sources: ['roadmap', 'star'] });
    expect(mergeEnrollment([studied], [a], later(60))).toEqual([]);
  });

  it('giữ thứ tự nạp, bỏ mã quá dài', () => {
    const keys = ['9', '10', '2', 'x'.repeat(129)].map((itemId): EnrollmentCandidate => ({ key: { cardType: 'vocab', itemId }, source: 'roadmap' }));
    const cards = mergeEnrollment([], keys, NOW);
    expect([...cards].sort((x, y) => (x.addedAt < y.addedAt ? -1 : 1)).map((c) => c.key.itemId)).toEqual(['9', '10', '2']);
  });
});

describe('reconcileEnrollment', () => {
  const stages = fixedStages('N5', 'minna-n5');
  const grammar = snapshot.grammars[0];
  let fullSnapshot = snapshot;
  let readingId = '';

  beforeAll(async () => {
    fullSnapshot = await ensureJlptCurriculumLoaded();
    readingId = getLiveJlptReadingPassages(fullSnapshot, 'reading-short')[0].questions[0].id;
  });

  function existingUser() {
    saveStageRoadmapState({ ...createDefaultStageRoadmapState('2027-03-01'), completedTaskIds: [stages[0].tasks[0].id] }, USER);
    setInMemoryUserProgress(USER, { starredWords: [5001, 99_999_999], wrongWords: {} });
    localStorage.setItem(`nihonmaster_saved_kanji_v1:${USER}`, JSON.stringify([snapshot.kanjis[0].id, 'đã-gỡ']));
    setInMemoryMistakes(USER, [
      mistake(grammar.id, 'câu-1'), mistake(grammar.id, 'câu-2'), mistake('JLPT_READING_SHORT', readingId), mistake('JLPT_VOCAB', 'đã-gỡ'),
    ]);
  }

  it('nạp bù cho người dùng cũ; chạy lần hai không đổi gì', async () => {
    existingUser();
    const store = createMemoryStore();
    const first = await reconcileEnrollment(store, USER, NOW);
    const cards = await store.listCards();
    const words = itemsOfLessonLink(stages[0].tasks[0].to, fullSnapshot).length;
    expect(first).toEqual({ added: words + 3, updated: 0 }); // từ của bài + 1 Kanji + 1 mẫu ngữ pháp + 1 câu JLPT
    expect(cards).toHaveLength(words + 3);
    expect((await store.getCard(WORD))?.sources).toEqual(['star', 'roadmap']);
    expect((await store.getCard({ cardType: 'grammar', itemId: grammar.id }))?.sources).toEqual(['mistake']);

    expect(await reconcileEnrollment(store, USER, later(5))).toEqual({ added: 0, updated: 0 });
    expect(await store.listCards()).toEqual(cards);
  });

  it('hai lần chạy cùng lúc không tạo trùng', async () => {
    existingUser();
    const store = createMemoryStore();
    await Promise.all([reconcileEnrollment(store, USER, NOW), reconcileEnrollment(store, USER, later(1))]);
    const cards = await store.listCards();
    expect(new Set(cards.map((c) => cardKeyToString(c.key))).size).toBe(cards.length);
  });

  it('mục yếu đứng trước bài đã học', () => {
    existingUser();
    const order = collectEnrollment(USER, fullSnapshot).map((c) => c.source);
    expect(order.indexOf('mistake')).toBeLessThan(order.indexOf('star'));
    expect(order.lastIndexOf('star')).toBeLessThan(order.indexOf('roadmap'));
  });

  it('mọi câu đọc hiểu trong app đều nạp được', () => {
    const all = (['reading-short', 'reading-medium', 'reading-long'] as const).flatMap((m) =>
      getLiveJlptReadingPassages(fullSnapshot, m).flatMap((p) => p.questions.map((q) => q.id)),
    );
    expect(all.length).toBeGreaterThan(0);
    setInMemoryMistakes(USER, all.map((id) => mistake('JLPT_READING_SHORT', id)));
    expect(collectEnrollment(USER, fullSnapshot)).toHaveLength(all.length);
  });
});

describe('kho trong bộ nhớ', () => {
  const studied = (minutes: number) => srsEngine.schedule(srsEngine.createCard(WORD, ['roadmap'], NOW), 3, later(minutes)).card;

  it('bản thẻ cũ không đè bản ôn gần hơn, nhưng nguồn vẫn được gộp', async () => {
    const store = createMemoryStore();
    await store.putCards([studied(10)]);
    await store.putCards([{ ...srsEngine.createCard(WORD, ['star'], NOW) }]);
    expect(await store.getCard(WORD)).toEqual({ ...studied(10), sources: ['roadmap', 'star'] });
  });

  it('log trùng id bị bỏ qua, kể cả trong cùng một lô', async () => {
    const store = createMemoryStore();
    const { log } = srsEngine.schedule(srsEngine.createCard(WORD, ['star'], NOW), 3, NOW);
    expect(await store.appendLogs([log, log])).toBe(1);
    expect(await store.appendLogs([{ ...log, rating: 1 }])).toBe(0);
    expect((await store.listLogs())[0].rating).toBe(3);
  });

  it('lọc log, đánh dấu đã đồng bộ', async () => {
    const store = createMemoryStore();
    const logs: SrsReviewLog[] = [0, 1, 2].map((i) => srsEngine.schedule(srsEngine.createCard({ cardType: 'vocab', itemId: String(i) }, ['star'], NOW), 3, later(i)).log);
    await store.appendLogs([...logs].reverse());
    expect(await store.listLogs({ since: logs[1].reviewedAt })).toEqual(logs.slice(1));
    expect(await store.listLogs({ key: { cardType: 'vocab', itemId: '2' } })).toEqual([logs[2]]);
    expect(await store.unsyncedLogs(2)).toEqual(logs.slice(0, 2));
    await store.markSynced([logs[0].id, 'không-có'], NOW.toISOString());
    expect(await store.unsyncedLogs()).toEqual(logs.slice(1));
  });

  it('sửa vật đọc ra không làm đổi kho', async () => {
    const store = createMemoryStore();
    await store.putCards([studied(0)]);
    (await store.getCard(WORD))!.reps = 99;
    expect((await store.getCard(WORD))?.reps).toBe(1);
  });
});

describe('reviewCard', () => {
  it('lưu log và thẻ; hai tab cùng giữ bản cũ vẫn ra lịch đúng', async () => {
    const store = createMemoryStore();
    const fresh = srsEngine.createCard(WORD, ['star'], NOW);
    await store.putCards([fresh]);

    await reviewCard(store, fresh, 3, later(0), 1200);
    const second = await reviewCard(store, fresh, 3, later(10)); // tab kia chưa biết lần ôn đầu
    const logs = await store.listLogs();
    expect(logs).toHaveLength(2);
    expect(second.card.reps).toBe(2);
    expect(await store.getCard(WORD)).toEqual(second.card);
    expect(srsEngine.replay(WORD, logs)).toEqual(scheduleOf(second.card));
  });
});

describe('openSrsStore và cài đặt', () => {
  it('dùng thử: cùng phiên dùng chung kho, thoát ra thì mất', async () => {
    setActiveAuthenticatedUserId(DEMO_USER_ID);
    const store = await openSrsStore(DEMO_USER_ID);
    await store.putCards([srsEngine.createCard(WORD, ['demo'], NOW)]);
    expect(await (await openSrsStore(DEMO_USER_ID)).listCards()).toHaveLength(1);
    expect(localStorage.length).toBeLessThanOrEqual(1); // chỉ có id phiên, không có dữ liệu học

    setActiveAuthenticatedUserId(null);
    setActiveAuthenticatedUserId(DEMO_USER_ID);
    expect(await (await openSrsStore(DEMO_USER_ID)).listCards()).toEqual([]);
  });

  it('cài đặt: mặc định 10 và 100, bỏ giá trị lạ, tách theo tài khoản', () => {
    expect(loadSrsSettings(USER)).toMatchObject({ newPerDay: 10, maxReviewsPerDay: 100, dayStartHour: 4 });
    expect(saveSrsSettings(USER, { newPerDay: 20 })).toMatchObject({ newPerDay: 20, maxReviewsPerDay: 100 });
    expect(loadSrsSettings('khác').newPerDay).toBe(10);
    localStorage.setItem(`nihongo_srs_settings_v1:${USER}`, '{"newPerDay":999,"maxReviewsPerDay":"x"}');
    expect(loadSrsSettings(USER)).toMatchObject({ newPerDay: 10, maxReviewsPerDay: 100 });
    localStorage.setItem(`nihongo_srs_settings_v1:${USER}`, 'rác');
    expect(loadSrsSettings(USER).newPerDay).toBe(10);
  });
});
