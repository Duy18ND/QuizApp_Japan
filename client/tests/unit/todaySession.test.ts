import { describe, expect, it } from 'vitest';
import type { RoadmapStage, StageCompletionRecord } from '../../src/services/stageRoadmapService';
import {
  buildTodaySessionPlan,
  formatSessionDurationLabel,
  formatTodaySessionSummary,
  isTodaySessionDone,
  type TodayRoadmapInput,
} from '../../src/services/srs/todaySession';
import type { DailyQueue, SrsCardState, SrsSettings } from '../../src/types/srs';

const DEFAULT_SETTINGS: SrsSettings = {
  newPerDay: 10,
  maxReviewsPerDay: 100,
  timezone: 'Asia/Ho_Chi_Minh',
  dayStartHour: 4,
};

function makeCard(id: string, state: SrsCardState['state'] = 'review'): SrsCardState {
  return {
    key: { cardType: 'vocab', itemId: id },
    sources: ['roadmap'],
    addedAt: '2026-12-01T00:00:00.000Z',
    state,
    stability: 4,
    difficulty: 5,
    learningStep: 0,
    scheduledDays: 4,
    reps: state === 'new' ? 0 : 2,
    lapses: 0,
    due: '2026-12-15T00:00:00.000Z',
    firstReview: state === 'new' ? null : '2026-12-01T00:00:00.000Z',
    lastReview: state === 'new' ? null : '2026-12-11T00:00:00.000Z',
  };
}

function makeQueue(counts: {
  day?: string;
  relearn?: number;
  overdue?: number;
  dueToday?: number;
  fresh?: number;
  newPaused?: boolean;
}): DailyQueue {
  const mk = (prefix: string, n: number, state: SrsCardState['state'] = 'review') =>
    Array.from({ length: n }, (_, i) => makeCard(`${prefix}-${i}`, state));
  return {
    day: counts.day ?? '2026-12-15',
    relearn: mk('r', counts.relearn ?? 0, 'relearning'),
    overdue: mk('o', counts.overdue ?? 0, 'review'),
    dueToday: mk('d', counts.dueToday ?? 0, 'review'),
    fresh: mk('f', counts.fresh ?? 0, 'new'),
    newPaused: counts.newPaused ?? false,
  };
}

function makeStage(stageNumber: number, id: string, taskMinutes: number[], minOnlineMinutes: 10 | 15 | 20 = 10): RoadmapStage {
  return {
    stageNumber,
    id,
    chunkNumber: 1,
    title: `Bài ${stageNumber}`,
    theme: 'Từ vựng & Ngữ pháp',
    scheduledDate: '2026-12-15',
    minOnlineMinutes,
    tasks: taskMinutes.map((minutes, index) => ({
      id: `${id}-task-${index + 1}`,
      title: `Bước ${index + 1}`,
      subtitle: 'Học bài',
      skill: 'vocab',
      minutes,
      to: '/vocabulary',
    })),
  };
}

function makeCompletion(stageId: string, completedDate: string): StageCompletionRecord {
  return {
    stageId,
    completedAt: `${completedDate}T08:00:00.000Z`,
    completedDate,
    stars: 3,
    onlineMinutesSpent: 10,
  };
}

describe('buildTodaySessionPlan', () => {
  it('computes counts and estimatedMinutes (10s/review, 30s/new, plus next lesson minutes)', () => {
    const queue = makeQueue({ relearn: 2, overdue: 3, dueToday: 3, fresh: 0 });
    const roadmap: TodayRoadmapInput = {
      stages: [makeStage(1, 'fixed:N5:stage-1', [4, 5])],
      completedStages: {},
    };

    const plan = buildTodaySessionPlan(queue, roadmap, DEFAULT_SETTINGS);

    // 8 * 10s = 80s + 9m (540s) = 620s ≈ 10.33m -> 10 phút
    expect(plan.reviewCount).toBe(8);
    expect(plan.newCount).toBe(0);
    expect(plan.nextLesson).toEqual({
      title: 'Màn 1: Bài 1',
      path: '/roadmap/stage/fixed%3AN5%3Astage-1/briefing',
      minutes: 9,
    });
    expect(plan.estimatedMinutes).toBe(10);
    expect(isTodaySessionDone(plan)).toBe(false);
    expect(formatTodaySessionSummary(plan)).toBe('8 thẻ ôn · 1 bài mới · ~10 phút');
  });

  it('adds 30 seconds per new card on top of review cards and lesson minutes', () => {
    const queue = makeQueue({ dueToday: 6, fresh: 10 });
    const roadmap: TodayRoadmapInput = {
      stages: [makeStage(1, 'stage-1', [5, 5])],
      completedStages: {},
    };

    const plan = buildTodaySessionPlan(queue, roadmap, DEFAULT_SETTINGS);

    // 6 * 10s (1m) + 10 * 30s (5m) + 10m = 16m
    expect(plan.reviewCount).toBe(6);
    expect(plan.newCount).toBe(10);
    expect(plan.estimatedMinutes).toBe(16);
    expect(formatTodaySessionSummary(plan)).toBe('6 thẻ ôn · 10 thẻ mới · 1 bài mới · ~16 phút');
  });

  it('rounds tiny non-zero sessions up to at least 1 minute', () => {
    const queue = makeQueue({ dueToday: 1 });
    const plan = buildTodaySessionPlan(queue, null, DEFAULT_SETTINGS);

    expect(plan.reviewCount).toBe(1);
    expect(plan.newCount).toBe(0);
    expect(plan.nextLesson).toBeNull();
    expect(plan.estimatedMinutes).toBe(1);
    expect(formatTodaySessionSummary(plan)).toBe('1 thẻ ôn · ~1 phút');
  });

  it('returns an empty done plan when no cards and no lesson remain', () => {
    const queue = makeQueue({});
    const plan = buildTodaySessionPlan(queue, null, DEFAULT_SETTINGS);

    expect(plan).toEqual({
      reviewCount: 0,
      newCount: 0,
      nextLesson: null,
      estimatedMinutes: 0,
      session: null,
    });
    expect(isTodaySessionDone(plan)).toBe(true);
    expect(formatTodaySessionSummary(plan)).toBe('');
  });

  it('sets nextLesson to null once a stage has already been completed on queue.day', () => {
    const queue = makeQueue({ day: '2026-12-15' });
    const roadmap: TodayRoadmapInput = {
      stages: [makeStage(1, 'stage-1', [5, 5]), makeStage(2, 'stage-2', [5, 5])],
      completedStages: {
        'stage-1': makeCompletion('stage-1', '2026-12-15'),
      },
    };

    const plan = buildTodaySessionPlan(queue, roadmap, DEFAULT_SETTINGS);

    expect(plan.nextLesson).toBeNull();
    expect(plan.estimatedMinutes).toBe(0);
    expect(isTodaySessionDone(plan)).toBe(true);
  });

  it('uses the calendar day (todayKey) to detect a stage finished today, not the 4:00 study day', () => {
    // 02:00 on the 16th: the SRS study day is still the 15th, but the stage was completed on calendar day 16
    const queue = makeQueue({ day: '2026-12-15' });
    const roadmap: TodayRoadmapInput = {
      stages: [makeStage(1, 'stage-1', [5, 5]), makeStage(2, 'stage-2', [5, 5])],
      completedStages: { 'stage-1': makeCompletion('stage-1', '2026-12-16') },
      todayKey: '2026-12-16',
    };

    expect(buildTodaySessionPlan(queue, roadmap, DEFAULT_SETTINGS).nextLesson).toBeNull();
    // yesterday's completion (calendar day 15) does not count once the calendar day is 16
    const yesterday: TodayRoadmapInput = {
      ...roadmap,
      completedStages: { 'stage-1': makeCompletion('stage-1', '2026-12-15') },
    };
    expect(buildTodaySessionPlan(queue, yesterday, DEFAULT_SETTINGS).nextLesson?.title).toContain('Màn 2');
  });

  it('picks the next uncompleted stage when prior stage was finished on an earlier day and excludes done tasks', () => {
    const queue = makeQueue({ day: '2026-12-15' });
    const roadmap: TodayRoadmapInput = {
      stages: [makeStage(1, 'stage-1', [5, 5]), makeStage(2, 'stage-2', [3, 4, 3])],
      completedStages: {
        'stage-1': makeCompletion('stage-1', '2026-12-14'),
      },
      completedTaskIds: ['stage-2-task-1'],
    };

    const plan = buildTodaySessionPlan(queue, roadmap, DEFAULT_SETTINGS);

    expect(plan.nextLesson).toEqual({
      title: 'Màn 2: Bài 2',
      path: '/roadmap/stage/stage-2/briefing',
      minutes: 7,
    });
    expect(plan.estimatedMinutes).toBe(7);
    expect(formatTodaySessionSummary(plan)).toBe('1 bài mới · ~7 phút');
  });

  it('falls back to stage.minOnlineMinutes when tasks are empty or all checked off', () => {
    const queue = makeQueue({ day: '2026-12-15' });
    const roadmap: TodayRoadmapInput = {
      stages: [makeStage(1, 'stage-empty', [], 15)],
      completedStages: {},
    };

    const plan = buildTodaySessionPlan(queue, roadmap, DEFAULT_SETTINGS);
    expect(plan.nextLesson?.minutes).toBe(15);
    expect(plan.estimatedMinutes).toBe(15);
  });

  it('returns nextLesson = null when every stage in the roadmap is completed', () => {
    const queue = makeQueue({ day: '2026-12-15' });
    const roadmap: TodayRoadmapInput = {
      stages: [makeStage(1, 'stage-1', [5, 5])],
      completedStages: {
        'stage-1': makeCompletion('stage-1', '2026-12-10'),
      },
    };

    const plan = buildTodaySessionPlan(queue, roadmap, DEFAULT_SETTINGS);
    expect(plan.nextLesson).toBeNull();
    expect(isTodaySessionDone(plan)).toBe(true);
  });
});

describe('formatSessionDurationLabel', () => {
  it('formats sub-minute and multi-minute durations cleanly', () => {
    expect(formatSessionDurationLabel(0)).toBe('< 1 phút');
    expect(formatSessionDurationLabel(24_000)).toBe('< 1 phút');
    expect(formatSessionDurationLabel(45_000)).toBe('1 phút');
    expect(formatSessionDurationLabel(5 * 60_000)).toBe('5 phút');
  });
});
