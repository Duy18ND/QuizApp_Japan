import { describe, expect, it } from 'vitest';
import type { LearnerReport } from '../../src/services/roadmapReportService';
import {
  computeRegularity,
  daysSinceLastStudy,
  isInactiveAtLeastDays,
  sortByLastStudyDay,
} from '../../src/utils/regularity';

function makeReport(overrides: Partial<LearnerReport> = {}): LearnerReport {
  return {
    v: 1,
    total: 10,
    stages: {},
    lessons: {},
    ...overrides,
  };
}

describe('computeRegularity (FR-75)', () => {
  const today = '2026-12-17';

  it('tính đúng 5 chỉ số cho cửa sổ 7 ngày và 14 ngày (bao gồm today)', () => {
    const report = makeReport({
      total: 20,
      stages: {
        s1: { date: '2026-12-17', stars: 3, minutes: 20 },
        s2: { date: '2026-12-15', stars: 2, minutes: 15 },
        'kana-s1': { date: '2026-12-10', stars: 3, minutes: 10 },
      },
      studyDays: {
        '2026-12-17': 25, // today -> trong 7n & 14n
        '2026-12-15': 15, // -2 ngày -> trong 7n & 14n
        '2026-12-11': 10, // -6 ngày -> biên 7n & 14n
        '2026-12-10': 30, // -7 ngày -> ngoài 7n, trong 14n
        '2026-12-04': 12, // -13 ngày -> biên 14n
        '2026-12-03': 40, // -14 ngày -> ngoài 14n
      },
    });

    expect(computeRegularity(report, today)).toEqual({
      days7: 3,
      days14: 5,
      lastStudyDay: '2026-12-17',
      minutes7: 50,
      completionPct: 10, // 2/20 màn chính (không đếm kana-s1)
    });
  });

  it('báo cáo rỗng trả về toàn 0 và lastStudyDay = null', () => {
    expect(computeRegularity(makeReport({ total: 0 }), today)).toEqual({
      days7: 0,
      days14: 0,
      lastStudyDay: null,
      minutes7: 0,
      completionPct: 0,
    });
  });

  it('báo cáo cũ chưa có studyDays vẫn lấy được ngày & phút từ stages', () => {
    const legacy = makeReport({
      total: 4,
      stages: {
        s1: { date: '2026-12-16', stars: 3, minutes: 18 },
        s2: { date: '2026-12-12', stars: 3, minutes: 12 },
      },
    });

    expect(computeRegularity(legacy, today)).toEqual({
      days7: 2,
      days14: 2,
      lastStudyDay: '2026-12-16',
      minutes7: 30,
      completionPct: 50,
    });
  });

  it('bỏ qua ngày trong tương lai so với today và chặn completionPct ở 100%', () => {
    const report = makeReport({
      total: 1,
      stages: {
        s1: { date: '2026-12-16', stars: 3, minutes: 10 },
        s2: { date: '2026-12-17', stars: 3, minutes: 10 },
      },
      studyDays: {
        '2026-12-18': 99,
        '2026-12-16': 10,
      },
    });

    const result = computeRegularity(report, today);
    expect(result.lastStudyDay).toBe('2026-12-17');
    expect(result.minutes7).toBe(20);
    expect(result.completionPct).toBe(100);
  });
});

describe('lọc "Chưa học ≥ 3 ngày" và sắp xếp theo ngày gần nhất', () => {
  const today = '2026-12-17';

  it('đánh dấu nghỉ ≥ 3 ngày đúng ở biên 2 vs 3 ngày và trường hợp chưa học bao giờ', () => {
    expect(daysSinceLastStudy('2026-12-17', today)).toBe(0);
    expect(daysSinceLastStudy('2026-12-15', today)).toBe(2);
    expect(daysSinceLastStudy('2026-12-14', today)).toBe(3);
    expect(daysSinceLastStudy(null, today)).toBeNull();

    expect(isInactiveAtLeastDays({ lastStudyDay: '2026-12-17' }, today)).toBe(false);
    expect(isInactiveAtLeastDays({ lastStudyDay: '2026-12-15' }, today)).toBe(false);
    expect(isInactiveAtLeastDays({ lastStudyDay: '2026-12-14' }, today)).toBe(true);
    expect(isInactiveAtLeastDays({ lastStudyDay: null }, today)).toBe(true);
  });

  it('sắp học viên theo ngày học gần nhất giảm dần, chưa học xuống cuối', () => {
    const rows = [
      {
        name: 'Chi',
        regularity: { days7: 0, days14: 0, lastStudyDay: null, minutes7: 0, completionPct: 0 },
      },
      {
        name: 'An',
        regularity: { days7: 2, days14: 4, lastStudyDay: '2026-12-14', minutes7: 20, completionPct: 30 },
      },
      {
        name: 'Bình',
        regularity: { days7: 5, days14: 9, lastStudyDay: '2026-12-17', minutes7: 60, completionPct: 50 },
      },
      {
        name: 'Dũng',
        regularity: { days7: 4, days14: 8, lastStudyDay: '2026-12-17', minutes7: 90, completionPct: 60 },
      },
    ];

    expect(sortByLastStudyDay(rows).map((r) => r.name)).toEqual(['Dũng', 'Bình', 'An', 'Chi']);
  });
});
