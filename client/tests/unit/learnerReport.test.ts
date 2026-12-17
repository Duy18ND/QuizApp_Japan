import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildLearnerReport,
  fitReport,
  mergeReports,
  sanitizeReport,
} from '../../src/services/roadmapReportService';
import {
  gameResultId,
  lessonIdOfResult,
  loadLessonResults,
  recordLessonResult,
  sanitizeLessonResults,
} from '../../src/services/lessonResultService';

type Plan = Parameters<typeof buildLearnerReport>[0];
type RoadmapState = Parameters<typeof buildLearnerReport>[1];
type BossRecords = Parameters<typeof buildLearnerReport>[2];
type Results = Parameters<typeof buildLearnerReport>[3];

const plan = {
  id: 'shared-a',
  level: 'N5',
  textbookId: 'minna-n5',
  totalStages: 3,
  stageOverrides: { 1: { extraTasks: [{ to: '/studio?lesson=les1' }, { to: '/games?customLesson=les2' }] } },
} as unknown as Plan;

const done = { completedDate: '2026-12-01', stars: 3, onlineMinutesSpent: 12 };

const report = buildLearnerReport(
  plan,
  {
    completedStages: {
      'custom-shared-a-n5-minna-n5-s1': done,
      'custom-shared-a-n5-minna-n5-kana-s1': done,
      'custom-other-n5-minna-n5-s1': done,
      'n5-s1': done,
    },
  } as unknown as RoadmapState,
  { 'custom-shared-a-n5-minna-n5-s1': { score: 8, total: 10 }, other: { score: 1, total: 1 } } as unknown as BossRecords,
  {
    les1: { title: 'A', total: 5, correct: 3, best: 4, tries: 2, at: 10, wrong: ['q'] },
    private: { title: 'mine', total: 1, correct: 1, best: 1, tries: 1, at: 1, wrong: [] },
  } as unknown as Results,
);

describe('building the report a learner sends', () => {
  it('only contains stages and lessons of this roadmap', () => {
    expect(Object.keys(report.stages).sort()).toEqual(['kana-s1', 's1']);
    expect(Object.keys(report.lessons)).toEqual(['les1']);
    expect(report.stages.s1.test).toEqual([8, 10]);
  });

  it('counts a Mini-game score under its lesson', () => {
    const results = sanitizeLessonResults({
      les1: { title: 'Q', total: 2, at: 1 },
      [gameResultId('les1')]: { title: 'Q · Mini-game', total: 8, at: 2 },
      [gameResultId('other')]: { title: 'X', total: 1, at: 1 },
    });
    const withGame = buildLearnerReport(
      { ...plan, stageOverrides: { 1: { extraTasks: [{ to: '/studio?lesson=les1' }] } } } as unknown as Plan,
      { completedStages: {} } as unknown as RoadmapState,
      {},
      results,
    );
    expect(Object.keys(withGame.lessons).sort()).toEqual(['les1', 'les1--game']);
    expect(lessonIdOfResult('abc--game')).toBe('abc');
    expect(lessonIdOfResult('abc')).toBe('abc');
  });
});

describe('reading a report from the server', () => {
  it('clamps values and drops unknown or unsafe keys', () => {
    const clean = sanitizeReport({
      total: 1e9,
      stages: { s1: { date: '<img>', stars: 99, minutes: -5, test: [50, 10] }, __proto__: {}, bad: {}, s2: null },
      lessons: JSON.parse(
        '{"__proto__":{"title":"x","total":1},"ok":{"title":"t","total":2,"correct":9,"wrong":[1,"a"]},"b":{"title":{},"total":2}}',
      ),
      extra: 1,
    });
    expect(clean.total).toBe(100);
    expect(Object.keys(clean.stages)).toEqual(['s1']);
    expect(clean.stages.s1).toMatchObject({ date: '', stars: 3, minutes: 0, test: [10, 10] });
    expect(Object.keys(clean.lessons)).toEqual(['ok']);
    expect(clean.lessons.ok.correct).toBe(2);
    expect(clean.lessons.ok.wrong).toEqual(['a']);
  });

  it.each([null, 5, 'x', [], { stages: 'x', lessons: [] }])('turns junk %j into an empty report', (junk) => {
    expect(sanitizeReport(junk).v).toBe(1);
  });

  it('merges two devices and keeps the newer try', () => {
    const other = sanitizeReport({
      total: 3,
      stages: {
        s2: { date: '2026-12-02', stars: 1, minutes: 1 },
        s1: { date: '2026-11-30', stars: 1, minutes: 1, test: [1, 2] },
      },
      lessons: {
        les1: { title: 'A', total: 5, correct: 5, best: 5, tries: 9, at: 99 },
        les3: { title: 'C', total: 1, at: 1 },
      },
    });
    const merged = mergeReports(other, report);
    expect(merged.lessons.les1.at).toBe(99);
    expect(merged.lessons.les3).toBeDefined();
    expect(merged.stages.s2).toBeDefined();
    expect(merged.stages.s1.stars).toBe(3);
  });
});

describe('report size', () => {
  it('caps text lengths', () => {
    const one = sanitizeLessonResults({
      a: { title: 'x'.repeat(500), total: 100, wrong: Array(50).fill('y'.repeat(500)) },
    }).a;
    expect(one.title).toHaveLength(120);
    expect(one.wrong).toHaveLength(20);
  });

  it.each([
    [20, 20],
    [200, 20],
    [200, 0],
  ])('fits %i lessons with %i wrong answers under 64 KB, newest kept', (lessons, wrong) => {
    const big = {
      v: 1,
      total: 100,
      stages: {},
      lessons: Object.fromEntries(
        Array.from({ length: lessons }, (_, i) => [
          'id' + i,
          { title: 'あ'.repeat(120), total: 100, correct: 1, best: 1, tries: 1, at: i, wrong: Array(wrong).fill('あ'.repeat(120)) },
        ]),
      ),
    } as unknown as Parameters<typeof fitReport>[0];
    const fit = fitReport(big);
    const json = JSON.stringify(fit);
    // Postgres jsonb text adds a space after each ":" and ","
    const stored = Buffer.byteLength(json) + (json.match(/[:,]/g) ?? []).length;
    expect(stored).toBeLessThanOrEqual(65536);
    expect(fit.lessons['id' + (lessons - 1)]).toBeDefined();
  });

  it('leaves a small report untouched', () => {
    expect(fitReport(report)).toBe(report);
  });

  it('keeps 30-day studyDays and stays under 64 KB even with 200 large lessons', () => {
    const onlineSeconds = Object.fromEntries(
      Array.from({ length: 45 }, (_, i) => {
        const d = new Date(Date.UTC(2026, 11, 17 - i)).toISOString().slice(0, 10);
        return [d, (i + 1) * 600];
      }),
    );
    const built = buildLearnerReport(
      plan,
      { completedStages: {} } as unknown as RoadmapState,
      {},
      {},
      onlineSeconds,
      '2026-12-17',
    );
    expect(Object.keys(built.studyDays ?? {})).toHaveLength(30);
    expect(built.studyDays?.['2026-12-17']).toBe(10);
    expect(built.studyDays?.['2026-11-17']).toBeUndefined();

    const full = {
      ...built,
      lessons: Object.fromEntries(
        Array.from({ length: 200 }, (_, i) => [
          'id' + i,
          { title: 'あ'.repeat(120), total: 100, correct: 1, best: 1, tries: 1, at: i, wrong: Array(20).fill('あ'.repeat(120)) },
        ]),
      ),
    } as unknown as Parameters<typeof fitReport>[0];
    const fit = fitReport(full);
    const json = JSON.stringify(fit);
    const stored = Buffer.byteLength(json) + (json.match(/[:,]/g) ?? []).length;
    expect(stored).toBeLessThanOrEqual(65536);
    expect(Object.keys(fit.studyDays ?? {})).toHaveLength(30);
  });

  it('sanitizes and merges studyDays across two devices keeping max minutes and 30 newest days', () => {
    const clean = sanitizeReport({
      total: 10,
      stages: {},
      lessons: {},
      studyDays: { '2026-12-17': 25, bad: 10, '2026-12-16': 99999 },
    });
    expect(clean.studyDays).toEqual({ '2026-12-17': 25, '2026-12-16': 1440 });

    const merged = mergeReports(
      sanitizeReport({ total: 10, stages: {}, lessons: {}, studyDays: { '2026-12-17': 10, '2026-12-15': 30 } }),
      sanitizeReport({ total: 10, stages: {}, lessons: {}, studyDays: { '2026-12-17': 22, '2026-12-16': 15 } }),
    );
    expect(merged.studyDays).toEqual({ '2026-12-17': 22, '2026-12-16': 15, '2026-12-15': 30 });
  });
});

describe('saving lesson results', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
        removeItem: (key: string) => void store.delete(key),
      },
      dispatchEvent: () => true,
    });
  });

  it('keeps the best score, resets it when the quiz length changes, per account', () => {
    recordLessonResult('u', { id: 'x', title: 'T' }, 4, 5, []);
    recordLessonResult('u', { id: 'x', title: 'T' }, 2, 5, ['q']);
    let result = loadLessonResults('u').x;
    expect(result).toMatchObject({ best: 4, correct: 2, tries: 2 });
    recordLessonResult('u', { id: 'x', title: 'T' }, 1, 3, []);
    result = loadLessonResults('u').x;
    expect(result.best).toBe(1);
    expect(Object.keys(loadLessonResults('v'))).toHaveLength(0);
  });
});
