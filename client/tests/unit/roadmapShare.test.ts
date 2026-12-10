import { describe, expect, it } from 'vitest';
import { COMMUNITY_ROADMAP_GALLERY, buildConfigFromCommunityEntry } from '../../src/data/roadmapTemplates';
import { SAMPLE_AI_ROADMAP_JSON, parseAndValidateRoadmapJson } from '../../src/services/roadmapJsonService';
import type { CustomLesson, CustomStudioState } from '../../src/services/customStudioService';
import {
  applySharedRoadmapImport,
  buildRoadmapSharePayload,
  decodeRoadmapShareCode,
  encodeRoadmapShareCode,
} from '../../src/services/roadmapShareCodec';
import {
  createDefaultCustomConfig,
  createDefaultStageRoadmapState,
  mergeStageRoadmapStates,
  sanitizeStageRoadmapState,
  type CustomRoadmapConfig,
  type UserStageRoadmapState as StageRoadmapState,
} from '../../src/services/stageRoadmapService';

const encodeRaw = (value: unknown) =>
  'NIHON-' + Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

const lesson = (updatedAt: string, title: string) =>
  ({
    id: 'cl-1',
    kind: 'vocab',
    title,
    level: 'N5',
    vocabItems: [{ id: 'w', kanji: '', hiragana: 'a', meaning: 'b' }],
    createdAt: updatedAt,
    updatedAt,
  }) as CustomLesson;

const tutorPlan: CustomRoadmapConfig = {
  ...createDefaultCustomConfig('N5', null, null),
  id: 'custom-abc',
  name: 'Lop A',
  totalStages: 5,
  stageOverrides: {
    1: {
      extraTasks: [{ id: 'x', title: 't', subtitle: '', skill: 'vocab', minutes: 5, to: '/studio?lesson=cl-1' }],
    },
  },
} as CustomRoadmapConfig;

const shareCode = (plan: CustomRoadmapConfig, at: number, item: CustomLesson) =>
  encodeRoadmapShareCode(buildRoadmapSharePayload(plan, at, 'GS', [item]));

const emptyStudio = (): CustomStudioState =>
  ({ lessons: [], visualRoadmaps: [], updatedAt: new Date(0).toISOString() }) as unknown as CustomStudioState;

const runImport = (state: StageRoadmapState, studio: CustomStudioState, code: string, now: number) => {
  const decoded = decodeRoadmapShareCode(code);
  if (!decoded) throw new Error('code did not decode');
  return applySharedRoadmapImport({ state, studio, decoded, now });
};

describe('importing a shared roadmap', () => {
  const v1 = shareCode(tutorPlan, 1000, lesson('2026-01-01T00:00:00Z', 'v1'));
  const v2 = shareCode({ ...tutorPlan, name: 'Lop A moi', totalStages: 7 }, 2000, lesson('2026-02-01T00:00:00Z', 'v2'));

  const first = runImport(createDefaultStageRoadmapState(), emptyStudio(), v1, 5000);
  const progressed = sanitizeStageRoadmapState(first.state);
  progressed.completedStages = {
    'custom-shared-custom-abc-s1': {
      stageId: 'custom-shared-custom-abc-s1',
      completedAt: 'a',
      completedDate: '2026-12-01',
      stars: 3,
      onlineMinutesSpent: 5,
    },
  } as StageRoadmapState['completedStages'];
  progressed.customRoadmaps[0] = { ...progressed.customRoadmaps[0], reminderTime: '06:30', startDate: '2026-01-15' };
  progressed.customConfig = progressed.customRoadmaps[0];
  const updated = runImport(progressed, first.studio, v2, 6000);

  it('creates a plan and its lessons on first import', () => {
    expect(first.outcome).toBe('created');
    expect(first.plan.id).toBe('shared-custom-abc');
    expect(first.lessonsAdded).toBe(1);
    const kept = sanitizeStageRoadmapState(first.state).customConfig;
    expect(kept?.sharedSourceId).toBe('custom-abc');
    expect(kept?.sharedAt).toBe(1000);
  });

  it('updates the same plan in place and keeps progress and personal settings', () => {
    expect(updated.outcome).toBe('updated');
    expect(updated.state.customRoadmaps).toHaveLength(1);
    expect(updated.plan.name).toBe('Lop A moi');
    expect(updated.plan.totalStages).toBe(7);
    expect(Object.keys(updated.state.completedStages)).toHaveLength(1);
    expect(updated.plan.reminderTime).toBe('06:30');
    expect(updated.plan.startDate).toBe('2026-01-15');
    expect(updated.lessonsUpdated).toBe(1);
    expect(updated.studio.lessons[0].title).toBe('v2');
  });

  it('changes nothing for the same code and refuses an older one', () => {
    const same = runImport(updated.state, updated.studio, v2, 7000);
    expect(same.outcome).toBe('same');
    expect(same.studio).toBe(updated.studio);
    const older = runImport(updated.state, updated.studio, v1, 8000);
    expect(older.outcome).toBe('older');
    expect(older.state).toBe(updated.state);
  });

  it('does not overwrite a lesson the learner edited later', () => {
    const edited = { ...updated.studio, lessons: [lesson('2026-03-01T00:00:00Z', 'student edit')] };
    const v3 = shareCode(tutorPlan, 3000, lesson('2026-02-01T00:00:00Z', 'v2'));
    expect(runImport(updated.state, edited, v3, 9000).studio.lessons[0].title).toBe('student edit');
  });

  it('gives a new id after the learner deleted the plan, and the new plan survives a merge', () => {
    const deleted = {
      ...updated.state,
      customRoadmaps: [],
      customConfig: null,
      activeCustomRoadmapId: null,
      deletedPlanIds: ['shared-custom-abc'],
    } as StageRoadmapState;
    const again = runImport(deleted, emptyStudio(), v2, 10000);
    expect(again.outcome).toBe('created');
    expect(again.plan.id).not.toBe('shared-custom-abc');
    const merged = mergeStageRoadmapStates(deleted, again.state);
    expect(merged.customRoadmaps.some((plan) => plan.id === again.plan.id)).toBe(true);
  });

  it('handles a source id that is already long', () => {
    const longPlan = { ...tutorPlan, id: 'shared-'.repeat(8) + 'zzzzzzzz' };
    const code = shareCode(longPlan, 1, lesson('2026-01-01T00:00:00Z', 'a'));
    const a = runImport(createDefaultStageRoadmapState(), emptyStudio(), code, 11000);
    const b = runImport(
      { ...createDefaultStageRoadmapState(), deletedPlanIds: [a.plan.id] } as StageRoadmapState,
      emptyStudio(),
      code,
      12000,
    );
    expect(b.plan.id).not.toBe(a.plan.id);
    expect(sanitizeStageRoadmapState(b.state).customConfig?.id).toBe(b.plan.id);
  });

  it('keeps the newer content when a stale device merges', () => {
    const stale = mergeStageRoadmapStates(updated.state, progressed);
    expect(stale.customConfig?.name).toBe('Lop A moi');
    expect(stale.customConfig?.sharedAt).toBe(2000);
  });

  it('still reads version 1 codes, each import as a new plan', () => {
    const old = encodeRaw({ v: 1, n: 'Cu', l: 'N5', t: 3 });
    const a = runImport(createDefaultStageRoadmapState(), emptyStudio(), old, 13000);
    const b = runImport(a.state, emptyStudio(), old, 14000);
    expect(a.outcome).toBe('created');
    expect(b.outcome).toBe('created');
    expect(b.state.customRoadmaps).toHaveLength(2);
  });
});

describe('decoding untrusted share codes', () => {
  it.each([
    ['junk', 'NIHON-!!!'],
    ['null', encodeRaw('null')],
    ['array', encodeRaw('[1]')],
    ['empty object', encodeRaw('{}')],
    ['plain text', encodeRaw('hello')],
    ['unknown version', encodeRaw({ v: 9, n: 'x' })],
    ['oversized', 'NIHON-' + 'a'.repeat(9e6)],
  ])('rejects %s', (_name, code) => {
    expect(decodeRoadmapShareCode(code)).toBeNull();
  });

  it('keeps only in-app links in tasks', () => {
    const task = (to: unknown, id: string) => ({ id, title: 't', subtitle: '', skill: 'vocab', minutes: 5, to });
    const unsafe = ['https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', 'javascript:alert(1)', ' /x', 'x', null];
    const decoded = decodeRoadmapShareCode(
      encodeRaw({
        v: 2,
        n: 'x',
        i: 'a',
        at: 1,
        t: 3,
        o: {
          1: { extraTasks: [task('/jlpt/star?level=N3&topic=%E3%81%82', 'good'), ...unsafe.map((to, i) => task(to, 'b' + i)), null, 5] },
          2: { extraTasks: 'nope', removedTaskIds: 7 },
          3: null,
          __x: {},
        },
        c: { 1: 'ok', 2: { a: 1 } },
      }),
    );
    expect(decoded).not.toBeNull();
    const overrides = decoded!.config.stageOverrides ?? {};
    expect(overrides[1]?.extraTasks?.map((t) => t.id)).toEqual(['good']);
    expect(decoded!.skipped).toBe(10);
    expect(overrides[2]?.extraTasks).toBeUndefined();
    expect(Object.keys(overrides)).toHaveLength(2);
    expect(decoded!.config.chunkTitles).toEqual({ 1: 'ok' });
  });

  it('drops broken lessons, broken questions and remote audio', () => {
    const question = (over: Record<string, unknown>) => ({ id: 'q', prompt: 'p', options: ['a', 'b'], correctIndex: 1, ...over });
    const decoded = decodeRoadmapShareCode(
      encodeRaw({
        v: 2,
        n: 'x',
        i: 'a',
        at: 1,
        sl: [
          {
            id: 'ok',
            kind: 'quiz',
            title: 't',
            level: 'zz',
            role: 'toString',
            quizItems: [
              question({ audioDataUrl: 'https://evil.com/a.mp3' }),
              question({ audioDataUrl: 'data:audio/mp3;base64,AA' }),
              question({ options: 'x' }),
              question({ correctIndex: 9 }),
              null,
            ],
          },
          { id: 'v', kind: 'vocab', title: 't', vocabItems: 'oops' },
          { id: '__proto__', kind: 'quiz', title: 't', quizItems: [question({})] },
          { id: 'k', kind: 'nope', title: 't' },
          null,
        ],
      }),
    );
    const lessons = decoded!.lessons;
    expect(lessons).toHaveLength(1);
    const quiz = lessons[0];
    expect(quiz.quizItems).toHaveLength(2);
    expect(quiz.quizItems?.[0].audioDataUrl).toBeUndefined();
    expect(quiz.quizItems?.[1].audioDataUrl?.startsWith('data:')).toBe(true);
    expect(quiz.level).toBe('N5');
    expect(quiz.role).toBeUndefined();
    expect(decoded!.skipped).toBe(7);
  });

  it('loses nothing from the built-in gallery', () => {
    let tasks = 0;
    for (const entry of COMMUNITY_ROADMAP_GALLERY) {
      const config = buildConfigFromCommunityEntry(entry, '2026-12-05');
      const clean = sanitizeStageRoadmapState({ customRoadmaps: [{ ...config, id: 'g' }] } as Partial<StageRoadmapState>)
        .customRoadmaps[0];
      for (const [stage, override] of Object.entries(config.stageOverrides ?? {})) {
        tasks += override.extraTasks?.length ?? 0;
        expect(clean.stageOverrides?.[Number(stage)]?.extraTasks ?? []).toEqual(override.extraTasks ?? []);
      }
    }
    expect(tasks).toBeGreaterThan(0);
  });

  it('round-trips the AI sample roadmap', () => {
    const parsed = parseAndValidateRoadmapJson(SAMPLE_AI_ROADMAP_JSON, { levelFallback: 'N5', textbookId: 'minna-n5', catalog: [] });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const back = decodeRoadmapShareCode(encodeRoadmapShareCode(buildRoadmapSharePayload(parsed.config, 5, 'a', parsed.lessons)));
    expect(back?.skipped).toBe(0);
    expect(back?.lessons).toHaveLength(parsed.lessons.length);
    expect(back?.config.stageOverrides ?? {}).toEqual(parsed.config.stageOverrides ?? {});
  });
});
