import { describe, expect, it } from 'vitest';
import { getCurriculumSnapshotSync } from '../../src/services/curriculumStore';
import { planByExamDate, planRoadmapForExam, withDailyMinutes } from '../../src/services/examPlanner';
import {
  createDefaultCustomConfig,
  createDefaultStageRoadmapState,
  type DailyMinutesTarget,
  type UserStageRoadmapState,
} from '../../src/services/stageRoadmapService';

const sessions = (count: number, minutes = 25) => Array.from({ length: count }, () => ({ minutes }));

/** 01/05 → 04/07/2027 là 64 ngày; chừa 7 ngày ôn cuối còn 57 ngày học. */
const JULY_EXAM = {
  examDate: '2027-07-04',
  today: '2027-05-01',
  minutesPerDay: 25,
  studyDaysPerWeek: 7,
  tz: 'Asia/Ho_Chi_Minh',
};

describe('planByExamDate', () => {
  it('vừa kịp: học xong đúng trước 7 ngày ôn cuối', () => {
    expect(planByExamDate({ ...JULY_EXAM, remainingItems: sessions(57) })).toEqual({
      feasible: true,
      requiredMinutesPerDay: 25,
      finishDate: '2027-06-26',
      bufferDays: 7,
    });
  });

  it('thiếu 1 ngày: không kịp và báo số phút cần', () => {
    expect(planByExamDate({ ...JULY_EXAM, remainingItems: sessions(58) })).toEqual({
      feasible: false,
      requiredMinutesPerDay: 26,
      finishDate: '2027-06-27',
      bufferDays: 6,
    });
  });

  it('học 5 ngày/tuần: 57 ngày chỉ có 40 ngày học', () => {
    const fiveDays = { ...JULY_EXAM, studyDaysPerWeek: 5 };

    expect(planByExamDate({ ...fiveDays, remainingItems: sessions(40) })).toMatchObject({
      feasible: true,
      finishDate: '2027-06-25',
    });
    expect(planByExamDate({ ...fiveDays, remainingItems: sessions(41) })).toMatchObject({
      feasible: false,
      requiredMinutesPerDay: 26,
    });
  });

  it('ngày thi qua mốc đổi năm', () => {
    expect(
      planByExamDate({
        ...JULY_EXAM,
        today: '2026-12-20',
        examDate: '2027-01-10',
        remainingItems: sessions(14),
      }),
    ).toEqual({ feasible: true, requiredMinutesPerDay: 25, finishDate: '2027-01-02', bufferDays: 7 });
  });

  it('còn 0 ngày: không kịp và không có số phút nào cứu được', () => {
    expect(
      planByExamDate({ ...JULY_EXAM, today: '2027-07-04', remainingItems: sessions(1) }),
    ).toMatchObject({ feasible: false, requiredMinutesPerDay: null });
  });

  it('trong 7 ngày cuối không còn ngày học bài mới', () => {
    expect(
      planByExamDate({ ...JULY_EXAM, today: '2027-06-27', remainingItems: sessions(1) }),
    ).toMatchObject({ feasible: false, requiredMinutesPerDay: null });
  });

  it('không còn gì để học thì luôn kịp', () => {
    expect(
      planByExamDate({ ...JULY_EXAM, today: '2027-07-01', remainingItems: [] }),
    ).toMatchObject({ feasible: true, requiredMinutesPerDay: 0 });
  });

  it.each([
    ['đã qua', '2027-04-30'],
    ['chưa đặt', ''],
    ['không có thật', '2027-02-31'],
  ])('ngày thi %s: không có kế hoạch', (_name, examDate) => {
    expect(planByExamDate({ ...JULY_EXAM, examDate, remainingItems: sessions(1) })).toBeNull();
  });

  it('lấy ngày học theo múi giờ: 01:00 sáng vẫn là ngày hôm trước', () => {
    // 18:00 UTC ngày 01/05 = 01:00 ngày 02/05 ở Việt Nam
    const today = new Date('2027-05-01T18:00:00Z');
    const plan = (tz: string, at = today) =>
      planByExamDate({ ...JULY_EXAM, today: at, tz, remainingItems: sessions(57) });

    expect(plan('Asia/Ho_Chi_Minh')?.feasible).toBe(true);
    // 05:00 ngày 02/05 ở Việt Nam đã sang ngày học mới, còn New York vẫn là 01/05
    const afterFour = new Date('2027-05-01T22:00:00Z');
    expect(plan('Asia/Ho_Chi_Minh', afterFour)?.feasible).toBe(false);
    expect(plan('America/New_York', afterFour)?.feasible).toBe(true);
  });
});

describe('planRoadmapForExam', () => {
  const snapshot = getCurriculumSnapshotSync();
  const TODAY = '2027-03-01';

  /** Lộ trình chuẩn đang học dở từ trước: nhiều phút hơn thì ít Màn hơn. */
  const fixedAt = (minutes: DailyMinutesTarget): UserStageRoadmapState => ({
    ...createDefaultStageRoadmapState(TODAY),
    fixedDailyMinutesTarget: minutes,
    fixedPlanVersion: 1,
  });
  const planFor = (state: UserStageRoadmapState, examDate: string, examLevel = 'N5') =>
    planRoadmapForExam({
      state,
      examDate,
      examLevel,
      studyLevel: 'N5',
      studyTextbookId: 'minna-n5',
      userId: 'tester',
      snapshot,
      now: new Date('2027-03-01T05:00:00Z'), // 12:00 ngày 01/03 ở Việt Nam
      tz: 'Asia/Ho_Chi_Minh',
    });

  // Còn 49 ngày = 42 ngày học + 7 ngày ôn
  const IN_49_DAYS = '2027-04-19';

  it('kịp thì không gợi ý gì (25 phút = 35 Màn)', () => {
    expect(planFor(fixedAt(25), IN_49_DAYS)).toMatchObject({
      feasible: true,
      finishDate: '2027-04-04',
      suggestedMinutes: null,
    });
  });

  it('gợi ý mức phút mà lộ trình của chính mức đó kịp, và đặt xong thì hết báo', () => {
    const slow = fixedAt(10);

    // 600 phút / 42 ngày ≈ 15, nhưng mức 15 phút có 45 Màn nên vẫn trễ; mức 20 phút có 40 Màn
    expect(planFor(slow, IN_49_DAYS)).toMatchObject({
      feasible: false,
      requiredMinutesPerDay: 20,
      suggestedMinutes: 20,
    });
    expect(planFor(withDailyMinutes(slow, 20), IN_49_DAYS)).toMatchObject({ feasible: true });
  });

  it('cần hơn mức cao nhất: chỉ báo số phút, không gợi ý mức', () => {
    // Còn 15 ngày = 8 ngày học; mức 120 phút có 60 Màn × 20 phút = 1200 phút
    expect(planFor(fixedAt(25), '2027-03-16')).toMatchObject({
      feasible: false,
      requiredMinutesPerDay: 150,
      suggestedMinutes: null,
    });
  });

  it('30 phút không đủ thì gợi ý mức chia nhiều phiên', () => {
    // 25 ngày học: 30 phút cần 30 ngày; 45 phút có 60 Màn × 15 phút = 20 ngày
    const slow = fixedAt(25);
    expect(planFor(slow, '2027-04-02')).toMatchObject({ feasible: false, suggestedMinutes: 45 });
    expect(planFor(withDailyMinutes(slow, 45), '2027-04-02')).toMatchObject({
      feasible: true,
      finishDate: '2027-03-20',
    });
  });

  it('lộ trình mới: tới 30 phút vẫn là 60 ngày, muốn sớm hơn phải chia nhiều phiên', () => {
    const fresh = { ...createDefaultStageRoadmapState(TODAY), fixedDailyMinutesTarget: 25 as const };

    expect(planFor(fresh, IN_49_DAYS)).toMatchObject({ feasible: false, suggestedMinutes: 45 });
    expect(planFor(withDailyMinutes(fresh, 30), IN_49_DAYS)).toMatchObject({ feasible: false });
    expect(planFor(withDailyMinutes(fresh, 45), IN_49_DAYS)).toMatchObject({
      feasible: true,
      finishDate: '2027-03-20',
    });
  });

  it('Màn đã xong không tính vào phần còn lại', () => {
    const state = fixedAt(25);
    const done = (id: string, completedDate: string) => ({
      [id]: { stageId: id, completedAt: '', completedDate, stars: 3 as const, onlineMinutesSpent: 25 },
    });
    const twoDone = { ...done('fixed-n5-minna-n5-s1', '2027-02-27'), ...done('fixed-n5-minna-n5-s2', '2027-02-28') };

    expect(planFor({ ...state, completedStages: twoDone }, IN_49_DAYS)).toMatchObject({
      finishDate: '2027-04-02',
    });
    // Đã xong Màn hôm nay: Màn kế tiếp tính từ ngày mai
    expect(
      planFor(
        { ...state, completedStages: { ...twoDone, ...done('fixed-n5-minna-n5-s3', TODAY) } },
        IN_49_DAYS,
      ),
    ).toMatchObject({ finishDate: '2027-04-02' });
  });

  it('đang học dở: số Màn giảm khi tăng phút không làm khối lượng còn lại tụt theo', () => {
    const completedStages = Object.fromEntries(
      Array.from({ length: 28 }, (_, i) => {
        const id = `fixed-n5-minna-n5-s${i + 1}`;
        return [id, { stageId: id, completedAt: '', completedDate: '2027-02-01', stars: 3 as const, onlineMinutesSpent: 10 }];
      }),
    );

    // Còn 32 Màn × 10 phút = 320 phút, 20 ngày học: 15 phút cần 22 ngày, 20 phút cần 16 ngày.
    // Nếu chỉ nhìn lộ trình 15 phút (45 − 28 = 17 Màn) thì tưởng đã kịp.
    expect(planFor({ ...fixedAt(10), completedStages }, '2027-03-28')).toMatchObject({
      feasible: false,
      suggestedMinutes: 20,
    });
  });

  it('lộ trình tự tạo từng buổi giữ nguyên số buổi khi đổi số phút', () => {
    const built = {
      ...createDefaultCustomConfig('N5', 'tester', 'minna-n5'),
      id: 'built',
      dailyMinutesTarget: 10 as const,
      totalStages: 20,
      stageOverrides: Object.fromEntries(
        Array.from({ length: 20 }, (_, i) => [
          i + 1,
          {
            replaceBaseTasks: true,
            extraTasks: [
              { id: `b${i}`, title: 'Bài', subtitle: '', skill: 'vocab' as const, minutes: 30, to: '/vocabulary' },
            ],
          },
        ]),
      ),
    };
    const state: UserStageRoadmapState = {
      ...createDefaultStageRoadmapState(TODAY),
      activeMode: 'custom',
      customConfig: built,
      customRoadmaps: [built],
      activeCustomRoadmapId: 'built',
    };

    // 20 buổi × 30 phút = 600 phút trong 42 ngày → 15 phút là đủ
    expect(planFor(state, IN_49_DAYS)).toMatchObject({ feasible: false, suggestedMinutes: 15 });
    const next = withDailyMinutes(state, 15);
    expect(next.customConfig).toMatchObject({ dailyMinutesTarget: 15, totalStages: 20 });
    expect(next.customRoadmaps[0]).toEqual(next.customConfig);
    expect(planFor(next, IN_49_DAYS)).toMatchObject({ feasible: true });
  });

  it.each([
    ['chưa đặt ngày thi', '', 'N5'],
    ['ngày thi đã qua', '2027-02-28', 'N5'],
    ['lộ trình khác cấp độ thi', IN_49_DAYS, 'N3'],
  ])('%s: không có kết quả', (_name, examDate, examLevel) => {
    expect(planFor(fixedAt(25), examDate, examLevel)).toBeNull();
  });
});
