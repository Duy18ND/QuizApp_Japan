import { describe, expect, it } from 'vitest';
import { getCurriculumSnapshotSync } from '../../src/services/curriculumStore';
import { buildTodaySessionPlan } from '../../src/services/srs/todaySession';
import {
  calculateRoadmapForecast,
  createDefaultStageRoadmapState,
  generateStageMap,
  getRecommendedFixedStageCount,
  hasCompletedStageToday,
  type DailyMinutesTarget,
  type RoadmapStage,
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
    totalStages: getRecommendedFixedStageCount('N5', 'minna-n5', minutes),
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
