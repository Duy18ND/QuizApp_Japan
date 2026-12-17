import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveReviewContent } from '../../src/components/review/reviewContent';
import { setInMemoryMistakes, setInMemoryUserProgress } from '../../src/services/cloudProgressWriter';
import { getCurriculumSnapshotSync, subscribeCurriculum } from '../../src/services/curriculumStore';
import { isJlptDatasetLoaded } from '../../src/services/jlptDatasetLoader';
import { reconcileEnrollment } from '../../src/services/srs/srsEnrollment';
import { createMemoryStore } from '../../src/services/srs/srsLocalStore';
import type { GrammarMistake } from '../../src/types/grammar';

const USER = 'lazy-jlpt-tester';
const NOW = new Date('2027-03-10T01:00:00.000Z');

beforeEach(() => {
  const data = new Map<string, string>();
  const sessionData = new Map<string, string>();
  const makeStorage = (store: Map<string, string>) => ({
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  });
  const localStorage = makeStorage(data);
  const sessionStorage = makeStorage(sessionData);
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('sessionStorage', sessionStorage);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage, sessionStorage }));
  setInMemoryMistakes(USER, []);
  setInMemoryUserProgress(USER, { starredWords: [], wrongWords: {} });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('lazy JLPT dataset loader & SRS enrollment guard', () => {
  it('không nạp gói JLPT khi khởi tạo curriculumStore (kể cả khi sessionStorage còn cache jlptLoaded: true) và khi nạp thẻ không có lỗi JLPT', async () => {
    expect(isJlptDatasetLoaded()).toBe(false);
    sessionStorage.setItem('nihonmaster_cms_hydrated_at_v1', String(Date.now()));
    sessionStorage.setItem(
      'nihonmaster_cms_snapshot_v1',
      JSON.stringify({
        source: 'supabase',
        jlptLoaded: true,
        units: [],
        vocabularies: [{ id: 5001, level: 'N5', unitId: 1, wordNumber: 1, hiragana: 'あ', meaning: 'a', wordType: 'n' }],
        kanjis: [],
        grammars: [],
        jlptQuestions: [],
      }),
    );

    const initial = getCurriculumSnapshotSync();
    expect(initial.jlptLoaded).toBe(false);

    setInMemoryUserProgress(USER, { starredWords: [5001], wrongWords: {} });
    const store = createMemoryStore();
    const res = await reconcileEnrollment(store, USER, NOW);
    expect(res).toEqual({ added: 1, updated: 0 });
    expect(isJlptDatasetLoaded()).toBe(false);
  });

  it('tự động chờ nạp gói JLPT khi có câu sai JLPT trước khi tạo thẻ ôn và thông báo subscriber', async () => {
    expect(isJlptDatasetLoaded()).toBe(false);
    let notified = 0;
    const unsubscribe = subscribeCurriculum(() => {
      notified += 1;
    });
    const jlptMistake: GrammarMistake = {
      id: 'JLPT_KANJI_n5-kanji-1',
      grammarId: 'JLPT_KANJI',
      questionId: 'n5-k-01',
      userAnswer: 'a',
      correctAnswer: 'b',
      errorType: 'wrong_grammar',
      createdAt: NOW.toISOString(),
    };
    setInMemoryMistakes(USER, [jlptMistake]);

    const store = createMemoryStore();
    await reconcileEnrollment(store, USER, NOW);
    unsubscribe();

    expect(isJlptDatasetLoaded()).toBe(true);
    expect(notified).toBeGreaterThan(0);
    const hydrated = getCurriculumSnapshotSync();
    expect(hydrated.jlptLoaded).toBe(true);
    expect(hydrated.jlptQuestions.length).toBeGreaterThan(0);

    // Thử lại với ID JLPT thật có trong dataset
    const realJlptId = hydrated.jlptQuestions[0].id;
    setInMemoryMistakes(USER, [{ ...jlptMistake, id: `JLPT_${realJlptId}`, questionId: realJlptId }]);
    const second = await reconcileEnrollment(store, USER, NOW);
    expect(second.added).toBe(1);
    const card = await store.getCard({ cardType: 'jlpt', itemId: realJlptId });
    expect(card?.sources).toEqual(['mistake']);
    expect(resolveReviewContent({ cardType: 'jlpt', itemId: realJlptId }, hydrated)).not.toBeNull();
  });
});
