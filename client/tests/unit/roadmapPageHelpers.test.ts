import { describe, expect, it } from 'vitest';
import {
  chunkStages,
  describeStageTask,
  resolveStageStars,
} from '../../src/components/roadmap/roadmapPageHelpers';
import type {
  RoadmapStage,
  StageCompletionRecord,
  StageTask,
} from '../../src/services/stageRoadmapService';
import type { StageBossRecord } from '../../src/utils/stageBriefingBuilder';

function makeTask(overrides: Partial<StageTask> = {}): StageTask {
  return {
    id: 'task-1',
    title: 'Từ vựng Bài 1 (20 từ)',
    subtitle: 'Phụ đề gốc',
    skill: 'vocab',
    minutes: 5,
    to: '/vocabulary/flashcards',
    ...overrides,
  };
}

function makeStage(stageNumber: number, overrides: Partial<RoadmapStage> = {}): RoadmapStage {
  return {
    stageNumber,
    id: `stage-${stageNumber}`,
    chunkNumber: Math.ceil(stageNumber / 10),
    title: `Màn ${stageNumber}`,
    theme: 'Chủ đề',
    scheduledDate: '2026-12-17',
    minOnlineMinutes: 30,
    tasks: [],
    ...overrides,
  };
}

function makeCompletion(stageId: string, stars: 1 | 2 | 3, minutes: number): StageCompletionRecord {
  return {
    stageId,
    completedAt: '2026-12-17T10:00:00.000Z',
    completedDate: '2026-12-17',
    stars,
    onlineMinutesSpent: minutes,
  };
}

function makeBoss(stageId: string, isJumpPass: boolean): StageBossRecord {
  return {
    stageId,
    score: 10,
    total: 10,
    accuracyPct: 100,
    isJumpPass,
    passedAt: '2026-12-17T10:00:00.000Z',
  };
}

describe('chunkStages', () => {
  it('gom Màn theo chunkNumber, giữ thứ tự xuất hiện', () => {
    const stages = [
      makeStage(1, { chunkNumber: 0 }),
      makeStage(2, { chunkNumber: 1 }),
      makeStage(3, { chunkNumber: 1 }),
      makeStage(4, { chunkNumber: 2 }),
    ];
    expect(chunkStages(stages).map((c) => c.map((s) => s.stageNumber))).toEqual([[1], [2, 3], [4]]);
  });

  it('trả mảng rỗng khi không có Màn nào', () => {
    expect(chunkStages([])).toEqual([]);
  });
});

describe('resolveStageStars', () => {
  const doneTask = makeTask({ id: 'a' });
  const stage = makeStage(1, { tasks: [doneTask], minOnlineMinutes: 30 });

  it('Màn chưa xong thì 0 sao', () => {
    expect(resolveStageStars(stage, { completedStages: {}, completedTaskIds: ['a'] }, {})).toBe(0);
  });

  it('xong hết nhiệm vụ, không nhảy cóc thì 3 sao', () => {
    const state = { completedStages: { [stage.id]: makeCompletion(stage.id, 1, 5) }, completedTaskIds: ['a'] };
    expect(resolveStageStars(stage, state, {})).toBe(3);
    expect(resolveStageStars(stage, state, { [stage.id]: makeBoss(stage.id, false) })).toBe(3);
  });

  it('nhảy cóc mà chưa đủ phút online thì giữ số sao đã lưu', () => {
    const state = { completedStages: { [stage.id]: makeCompletion(stage.id, 2, 10) }, completedTaskIds: ['a'] };
    expect(resolveStageStars(stage, state, { [stage.id]: makeBoss(stage.id, true) })).toBe(2);
  });

  it('nhảy cóc nhưng đủ phút online thì 3 sao', () => {
    const state = { completedStages: { [stage.id]: makeCompletion(stage.id, 1, 30) }, completedTaskIds: ['a'] };
    expect(resolveStageStars(stage, state, { [stage.id]: makeBoss(stage.id, true) })).toBe(3);
  });

  it('còn nhiệm vụ chưa tích thì giữ số sao đã lưu', () => {
    const state = { completedStages: { [stage.id]: makeCompletion(stage.id, 1, 30) }, completedTaskIds: [] };
    expect(resolveStageStars(stage, state, {})).toBe(1);
  });

  it('Màn không có nhiệm vụ nào coi như xong hết', () => {
    const empty = makeStage(2);
    const state = { completedStages: { [empty.id]: makeCompletion(empty.id, 1, 0) }, completedTaskIds: [] };
    expect(resolveStageStars(empty, state, {})).toBe(3);
  });
});

describe('describeStageTask', () => {
  const pace = { kanjiCount: 6, vocabQuizCount: 12 };

  it('lộ trình chuẩn: từ vựng Chặng 1 mở phiên Lật thẻ', () => {
    expect(describeStageTask(makeTask(), 'study', 'fixed', pace)).toEqual({
      isWritingTask: false,
      sessionModeTarget: 'vocab',
      compactTitle: 'Từ vựng (Lật thẻ)',
      compactSub: 'Lật thẻ nhớ nghĩa → Quiz 100%',
    });
  });

  it('lộ trình chuẩn: Kanji ghi số chữ theo nhịp học', () => {
    const d = describeStageTask(makeTask({ skill: 'kanji' }), 'study', 'fixed', pace);
    expect(d.sessionModeTarget).toBe('kanji');
    expect(d.compactTitle).toBe('6 chữ Kanji');
  });

  it('ngữ pháp Chặng 1 → briefing; ở Chặng 3 thì không mở phiên', () => {
    expect(describeStageTask(makeTask({ skill: 'grammar' }), 'study', 'fixed', pace).sessionModeTarget).toBe('briefing');
    expect(describeStageTask(makeTask({ skill: 'grammar' }), 'practice', 'fixed', pace).sessionModeTarget).toBeNull();
  });

  it('đọc / nghe mở phiên riêng', () => {
    expect(describeStageTask(makeTask({ skill: 'reading' }), 'practice', 'fixed', pace).compactTitle).toBe('Đọc hiểu ngắn');
    expect(describeStageTask(makeTask({ skill: 'listening' }), 'practice', 'fixed', pace).compactSub).toBe(
      'Nghe ẩn Script → Mở Script 100%',
    );
  });

  it('bài luyện gõ không mở phiên, có nhãn riêng', () => {
    const d = describeStageTask(makeTask({ to: '/vocabulary/writing?lesson=1' }), 'study', 'fixed', pace);
    expect(d).toMatchObject({ isWritingTask: true, sessionModeTarget: null, compactTitle: 'Luyện gõ từ vựng' });
  });

  it('bài Kana không mở phiên, bỏ phần ngoặc trong tiêu đề', () => {
    const d = describeStageTask(makeTask({ title: 'Hiragana hàng あ (5 chữ)', to: '/kana' }), 'study', 'fixed', pace);
    expect(d.sessionModeTarget).toBeNull();
    expect(d.compactTitle).toBe('Hiragana hàng あ');
    expect(d.compactSub).toBe('Phụ đề gốc');
  });

  it('quiz ghi số câu theo nhịp học', () => {
    const d = describeStageTask(makeTask({ skill: 'quiz', to: '/vocabulary/quiz' }), 'practice', 'fixed', pace);
    expect(d.compactTitle).toBe('Quiz nhanh 12 câu');
    expect(d.compactSub).toBe('Sai làm lại tới đúng 100%');
  });

  it('lộ trình riêng giữ nguyên tiêu đề người dùng, không mở phiên', () => {
    const task = makeTask({ title: 'Bài tự soạn (A)', subtitle: 'Ghi chú' });
    expect(describeStageTask(task, 'study', 'custom', pace)).toEqual({
      isWritingTask: false,
      sessionModeTarget: null,
      compactTitle: 'Bài tự soạn (A)',
      compactSub: 'Ghi chú',
    });
  });
});
