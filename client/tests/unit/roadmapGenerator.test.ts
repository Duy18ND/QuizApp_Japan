import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCurriculumSnapshotSync } from '../../src/services/curriculumStore';
import { parseAndValidateRoadmapJson, SAMPLE_AI_ROADMAP_JSON } from '../../src/services/roadmapJsonService';
import { buildTodaySessionPlan } from '../../src/services/srs/todaySession';
import {
  calculateRoadmapForecast,
  computeStartDateToAlignStageWithToday,
  createDefaultStageRoadmapState,
  deriveAutoCompletedSkillsToday,
  generateStageMap,
  getDailySessions,
  getFixedStageCount,
  mergeStageRoadmapStates,
  getTodaySessionStatus,
  hasCompletedStageToday,
  recordDailyStageSkillActivity,
  type DailyMinutesTarget,
  type RoadmapStage,
  sanitizeStageRoadmapState,
  type StageCompletionRecord,
} from '../../src/services/stageRoadmapService';
import type { DailyQueue } from '../../src/types/srs';

const snapshot = getCurriculumSnapshotSync();
const START = '2027-03-01'; // thứ Hai
const USER = 'tester';

function fixedN5(minutes: DailyMinutesTarget): RoadmapStage[] {
  return generateStageMap({
    mode: 'fixed',
    level: 'N5',
    textbookId: 'minna-n5',
    userId: USER,
    snapshot,
    startDate: START,
    dailyMinutesTarget: minutes,
    // lộ trình chuẩn đang học dở: số buổi theo bảng cũ
    totalStages: getFixedStageCount('N5', 'minna-n5', { fixedDailyMinutesTarget: minutes, fixedPlanVersion: 1 }),
  });
}

/** Một dòng cho mỗi Màn: đủ để thấy mọi thay đổi về lịch, số phút, kỹ năng và bài được mở. */
const describeStages = (stages: RoadmapStage[]) =>
  stages.map(
    (stage) =>
      `${stage.id} | ${stage.scheduledDate} | ${stage.minOnlineMinutes}p | ` +
      stage.tasks.map((task) => `${task.id.slice(stage.id.length + 1)} ${task.skill} ${task.minutes}p ${task.to}`).join(' ; '),
  );

const doneOn = (stages: RoadmapStage[], count: number, date: string): Record<string, StageCompletionRecord> =>
  Object.fromEntries(
    stages.slice(0, count).map((stage) => [
      stage.id,
      { stageId: stage.id, completedAt: '', completedDate: date, stars: 3, onlineMinutesSpent: 20 },
    ]),
  );

const emptyQueue = { day: START, relearn: [], overdue: [], dueToday: [], fresh: [] } as unknown as DailyQueue;

describe('lộ trình 10–30 phút: mỗi ngày học một Màn', () => {
  it.each([10, 20, 30] as const)('lộ trình chuẩn N5 %i phút/ngày', (minutes) => {
    expect(describeStages(fixedN5(minutes))).toMatchSnapshot();
  });

  it('lộ trình tự tạo: học T2·T4·T6, có màn bảng chữ cái, có buổi tự soạn', () => {
    const stages = generateStageMap({
      mode: 'custom',
      customRoadmapId: 'p1',
      level: 'N5',
      textbookId: 'minna-n5',
      userId: USER,
      snapshot,
      startDate: START,
      dailyMinutesTarget: 20,
      totalStages: 10,
      studyWeekdays: [1, 3, 5],
      includeKanaStarter: true,
      stageOverrides: {
        7: {
          replaceBaseTasks: true,
          extraTasks: [{ id: 'mine', title: 'Bài', subtitle: '', skill: 'vocab', minutes: 12, to: '/vocabulary' }],
        },
      },
    });
    expect(describeStages(stages)).toMatchSnapshot();
  });

  it('dự báo ngày xong: mỗi ngày học một Màn', () => {
    const forecast = (completedToday: boolean, studyWeekdays = [1, 2, 3, 4, 5, 6, 0]) =>
      calculateRoadmapForecast({
        totalStages: 35, completedCount: 5, startDate: START, studyWeekdays, completedToday, todayKey: START,
      });

    expect(forecast(false)).toMatchObject({ estimatedCompletionDate: '2027-03-30', estimatedWeeks: 5 });
    expect(forecast(true)).toMatchObject({ estimatedCompletionDate: '2027-03-31' });
    expect(forecast(false, [1, 3, 5])).toMatchObject({ estimatedCompletionDate: '2027-05-07', estimatedWeeks: 10 });
  });

  it('xong một Màn là xong bài mới của hôm nay', () => {
    const stages = fixedN5(20);
    const completedStages = doneOn(stages, 1, START);
    const state = { ...createDefaultStageRoadmapState(START), fixedDailyMinutesTarget: 20 as const };

    expect(hasCompletedStageToday(state, START)).toBe(false);
    expect(hasCompletedStageToday({ ...state, completedStages }, START)).toBe(true);
    expect(buildTodaySessionPlan(emptyQueue, { stages, completedStages: {} }).nextLesson).toMatchObject({
      path: '/roadmap/stage/fixed-n5-minna-n5-s1/briefing',
      minutes: 20,
    });
    expect(buildTodaySessionPlan(emptyQueue, { stages, completedStages }).nextLesson).toBeNull();
  });
});

describe('lộ trình trên 30 phút: mỗi Màn là một phiên, mỗi ngày nhiều phiên', () => {
  it.each([
    [45, 3, 15],
    [60, 3, 20],
    [90, 6, 15],
    [120, 6, 20],
  ] as const)('%i phút = %i phiên × %i phút', (minutes, count, sessionMinutes) => {
    expect(getDailySessions(minutes)).toEqual({ count, minutes: sessionMinutes });

    const stages = fixedN5(minutes);
    for (const stage of stages) {
      expect(stage.tasks.reduce((sum, task) => sum + task.minutes, 0)).toBe(sessionMinutes);
    }
    const days = [...new Set(stages.map((stage) => stage.scheduledDate))];
    expect(days.map((day) => stages.filter((s) => s.scheduledDate === day).length)).toEqual(
      Array(60 / count).fill(count),
    );
  });

  it('60 phút: học đủ 25 bài của sách', () => {
    const openedUnits = new Set(
      fixedN5(60).flatMap((s) => s.tasks.flatMap((t) => /minna-n5\/N5-U(\d+)$/.exec(t.to)?.[1] ?? [])),
    );
    expect(openedUnits.size).toBe(25);
  });

  it('chỉ dùng các ngày học đã chọn', () => {
    const stages = generateStageMap({
      mode: 'fixed', level: 'N5', textbookId: 'minna-n5', userId: USER, snapshot,
      startDate: START, dailyMinutesTarget: 60, totalStages: 7, studyWeekdays: [1, 3, 5],
    });
    expect(stages.map((s) => s.scheduledDate)).toEqual([
      '2027-03-01', '2027-03-01', '2027-03-01',
      '2027-03-03', '2027-03-03', '2027-03-03',
      '2027-03-05',
    ]);
  });

  it('phiên hôm nay đếm 1/3 → 2/3 → 3/3 rồi mới xong', () => {
    const stages = fixedN5(60);
    const state = { ...createDefaultStageRoadmapState(START), fixedDailyMinutesTarget: 60 as const };
    const after = (done: number) =>
      buildTodaySessionPlan(emptyQueue, {
        stages, completedStages: doneOn(stages, done, START), sessionsPerDay: 3,
      });

    expect(after(0)).toMatchObject({ session: { current: 1, total: 3 }, nextLesson: { minutes: 20 } });
    expect(after(1)).toMatchObject({ session: { current: 2, total: 3 } });
    expect(after(2).nextLesson?.path).toContain('-s3/');
    expect(after(3)).toMatchObject({ nextLesson: null, session: null });

    const isDone = (done: number) =>
      hasCompletedStageToday({ ...state, completedStages: doneOn(stages, done, START) }, START);
    expect([isDone(2), isDone(3)]).toEqual([false, true]);
  });

  it('ngày cuối chỉ còn 1 Màn thì là phiên 1/1, không hiện số phiên', () => {
    const stages = fixedN5(60);
    const plan = buildTodaySessionPlan(emptyQueue, {
      stages, completedStages: doneOn(stages, 59, '2027-02-28'), sessionsPerDay: 3,
    });
    expect(plan.nextLesson).not.toBeNull();
    expect(plan.session).toBeNull();
  });

  it('dự báo ngày xong và dời lịch tính theo số phiên mỗi ngày', () => {
    expect(
      calculateRoadmapForecast({
        totalStages: 60, completedCount: 0, startDate: START,
        studyWeekdays: [1, 2, 3, 4, 5, 6, 0], todayKey: START, sessionsPerDay: 3,
      }),
    ).toMatchObject({ estimatedCompletionDate: '2027-03-20', estimatedWeeks: 3 });

    // Màn thứ 8 (vị trí 7) nằm ở ngày học thứ 3 → bắt đầu từ 2 ngày trước
    expect(computeStartDateToAlignStageWithToday(7, [1, 2, 3, 4, 5, 6, 0], '2027-03-10', 3)).toBe('2027-03-08');
  });

  it.each([45, 60, 90, 120] as const)('%i phút được giữ khi lưu và đọc lại', (minutes) => {
    expect(sanitizeStageRoadmapState({ fixedDailyMinutesTarget: minutes }).fixedDailyMinutesTarget).toBe(minutes);
  });

  it.each([
    [60, 60],
    [33, 30],
    [100, 90],
    [300, 120],
  ])('nhập JSON ghi %i phút → %i phút', (written, expected) => {
    const doc = JSON.parse(SAMPLE_AI_ROADMAP_JSON);
    doc.roadmap.dailyMinutesTarget = written;
    const parsed = parseAndValidateRoadmapJson(JSON.stringify(doc), { levelFallback: 'N5', todayKey: START });
    expect(parsed.ok && parsed.config.dailyMinutesTarget).toBe(expected);
  });
});

describe('đang học phiên nào trong ngày', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const stateAt = (minutes: DailyMinutesTarget, done: number) => {
    const completedStages = doneOn(fixedN5(minutes), done, START);
    Object.values(completedStages).forEach((record, i) => {
      record.completedAt = `2027-03-01T0${i + 1}:00:00.000Z`;
    });
    return { ...createDefaultStageRoadmapState(START), fixedDailyMinutesTarget: minutes, completedStages };
  };

  it('60 phút: mỗi phiên chỉ đòi thêm 20 phút để mở Màn kế', () => {
    const required = [0, 1, 2, 3].map((done) => getTodaySessionStatus(stateAt(60, done), START).requiredMinutes);
    expect(required).toEqual([20, 40, 60, 60]);
  });

  it('tới 30 phút: vẫn đòi đủ số phút của ngày, và việc tự tích xanh tính cả ngày', () => {
    expect(getTodaySessionStatus(stateAt(25, 0), START)).toEqual({ current: 1, total: 1, requiredMinutes: 25, startedAfter: null });
    expect(getTodaySessionStatus(stateAt(25, 1), START)).toEqual({ current: 1, total: 1, requiredMinutes: 25, startedAfter: null });
  });

  it('phiên 2 không tự tích xanh việc đã làm ở phiên 1', () => {
    const data = new Map<string, string>();
    const localStorage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    vi.stubGlobal('localStorage', localStorage);
    vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage }));
    vi.useFakeTimers();

    vi.setSystemTime('2027-03-01T00:30:00.000Z');
    recordDailyStageSkillActivity('vocab', USER, START);
    const quiz = { quizType: 'vocab', score: 5, totalQuestions: 5, createdAt: '2027-03-01T00:40:00.000Z' };
    const { startedAfter } = getTodaySessionStatus(stateAt(60, 1), START); // xong phiên 1 lúc 01:00 UTC
    const skills = (since: string | null, quizHistory = [quiz]) => [
      ...deriveAutoCompletedSkillsToday({
        userId: USER, quizHistory: quizHistory as never, kanjiProgress: {}, todayKey: START, since,
      }),
    ];

    expect(skills(null)).toEqual(['vocab', 'quiz']);
    expect(skills(startedAfter)).toEqual([]);

    vi.setSystemTime('2027-03-01T01:30:00.000Z');
    recordDailyStageSkillActivity('vocab', USER, START);
    expect(skills(startedAfter, [quiz, { ...quiz, createdAt: '2027-03-01T01:40:00.000Z' }])).toEqual(['vocab', 'quiz']);
  });
});

describe('lộ trình chuẩn tạo mới: nhiều phút hơn không làm mất bài', () => {
  const unitsOf = (stages: RoadmapStage[]) =>
    new Set(stages.flatMap((s) => s.tasks.flatMap((t) => /minna-n5\/N5-U(\d+)$/.exec(t.to)?.[1] ?? []))).size;
  const fresh = createDefaultStageRoadmapState(START);
  const countFor = (state: typeof fresh, minutes: DailyMinutesTarget) =>
    getFixedStageCount('N5', 'minna-n5', { ...state, fixedDailyMinutesTarget: minutes });
  const record = { stageId: 'x', completedAt: '2027-03-01T00:00:00Z', completedDate: START, stars: 3 as const, onlineMinutesSpent: 25 };
  const legacy = sanitizeStageRoadmapState({ completedStages: { 'fixed-n5-minna-n5-s1': record } });

  it.each([10, 15, 20, 25, 30] as const)('%i phút: 60 buổi, đủ 25 bài', (minutes) => {
    expect(countFor(fresh, minutes)).toBe(60);
    const stages = generateStageMap({
      mode: 'fixed', level: 'N5', textbookId: 'minna-n5', userId: USER, snapshot,
      startDate: START, dailyMinutesTarget: minutes, totalStages: 60,
    });
    expect(unitsOf(stages)).toBe(25);
  });

  it('lộ trình đang học dở (chưa có phiên bản) giữ số buổi cũ, kể cả sau khi lưu lại', () => {
    expect(legacy.fixedPlanVersion).toBe(1);
    expect([10, 15, 20, 25, 30].map((m) => countFor(legacy, m as DailyMinutesTarget))).toEqual([60, 45, 40, 35, 30]);
    expect(sanitizeStageRoadmapState(structuredClone(legacy)).fixedPlanVersion).toBe(1);
  });

  it('lộ trình mới học tiếp vẫn là mới', () => {
    const studied = { ...fresh, completedStages: { 'fixed-n5-minna-n5-s1': record } };
    expect(sanitizeStageRoadmapState(studied).fixedPlanVersion).toBe(2);
  });

  it('chưa học gì trên lộ trình chuẩn thì dùng kiểu mới', () => {
    expect(sanitizeStageRoadmapState({ fixedPlanVersion: 1, completedStages: { 'custom-a-s1': record } }).fixedPlanVersion).toBe(2);
    expect(sanitizeStageRoadmapState({}).fixedPlanVersion).toBe(2);
  });

  it('máy mới gộp với tài khoản đang học dở: giữ kiểu cũ, theo cả hai thứ tự', () => {
    expect(mergeStageRoadmapStates(fresh, legacy).fixedPlanVersion).toBe(1);
    expect(mergeStageRoadmapStates(legacy, fresh).fixedPlanVersion).toBe(1);
  });
});
