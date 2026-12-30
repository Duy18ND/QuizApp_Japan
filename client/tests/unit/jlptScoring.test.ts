import { describe, expect, it } from 'vitest';
import { scoreJlpt, type JlptScoreInput } from '../../src/utils/jlptScoring';

/** Số câu chọn sao cho điểm quy đổi bằng đúng số câu đúng. */
function n3(lang: number, read: number, listen: number, extra: Partial<JlptScoreInput> = {}) {
  const s1 = Math.min(30, lang);
  return scoreJlpt({
    s1: { correct: s1, total: 30 },
    s2: { correct: lang - s1, total: 30 },
    s3: { correct: read, total: 60 },
    s4: { correct: listen, total: 60 },
    level: 'N3',
    isFull4Sections: true,
    accuracyPct: 0,
    ...extra,
  });
}

/** N5/N4: Ngôn ngữ + Đọc gộp 120 điểm. */
function n45(level: 'N4' | 'N5', langRead: number, listen: number) {
  const s1 = Math.min(30, langRead);
  const s2 = Math.min(30, langRead - s1);
  return scoreJlpt({
    s1: { correct: s1, total: 30 },
    s2: { correct: s2, total: 30 },
    s3: { correct: langRead - s1 - s2, total: 60 },
    s4: { correct: listen, total: 60 },
    level,
    isFull4Sections: true,
    accuracyPct: 0,
  });
}

describe('scoreJlpt', () => {
  it('đúng hết = 180, sai hết = 0', () => {
    expect(n3(60, 60, 60)).toMatchObject({ total180: 180, isPassed: true, failReasons: [] });
    expect(n45('N5', 120, 60).total180).toBe(180);
    expect(n3(0, 0, 0)).toMatchObject({ total180: 0, isPassed: false });
    expect(n45('N4', 0, 0).total180).toBe(0);
  });

  it('ngưỡng đậu: N3 = 95, N4 = 90, N5 = 80', () => {
    expect(n3(38, 38, 19).passThreshold).toBe(95);
    expect(n45('N4', 38, 19).passThreshold).toBe(90);
    expect(n45('N5', 38, 19).passThreshold).toBe(80);
  });

  it('N3: đúng bằng ngưỡng thì đậu, thiếu 1 điểm thì trượt', () => {
    expect(n3(38, 38, 19)).toMatchObject({ total180: 95, isPassed: true });
    const under = n3(37, 38, 19);
    expect(under).toMatchObject({ total180: 94, isPassed: false });
    expect(under.failReasons).toEqual([expect.stringContaining('thiếu 1 điểm')]);
  });

  it('N2 = 90, N1 = 100, thể thức 3 phần có điểm liệt từng phần', () => {
    expect(n3(30, 30, 30, { level: 'N2' })).toMatchObject({ isN3Format: true, total180: 90, passThreshold: 90, isPassed: true });
    expect(n3(30, 30, 29, { level: 'N2' }).isPassed).toBe(false);
    expect(n3(40, 40, 20, { level: 'N1' })).toMatchObject({ passThreshold: 100, isPassed: true });
    expect(n3(40, 40, 19, { level: 'N1' }).isPassed).toBe(false);
    // Đủ tổng điểm nhưng phần Nghe dưới 19 thì vẫn trượt
    const listenFail = n3(60, 60, 18, { level: 'N1' });
    expect(listenFail).toMatchObject({ total180: 138, isPassed: false, listenCutoffOk: false });
  });

  it('N4 và N5: đúng bằng ngưỡng thì đậu, thiếu 1 điểm thì trượt', () => {
    expect(n45('N4', 70, 20)).toMatchObject({ total180: 90, isPassed: true });
    expect(n45('N4', 69, 20)).toMatchObject({ total180: 89, isPassed: false });
    expect(n45('N5', 60, 20)).toMatchObject({ total180: 80, isPassed: true });
    expect(n45('N5', 59, 20)).toMatchObject({ total180: 79, isPassed: false });
  });

  it.each([
    ['Kiến thức ngôn ngữ', 'langCutoffOk', (v: number) => n3(v, 60, 60)],
    ['Đọc hiểu', 'readCutoffOk', (v: number) => n3(60, v, 60)],
    ['Nghe hiểu', 'listenCutoffOk', (v: number) => n3(60, 60, v)],
  ] as const)('N3 điểm liệt %s: 19 đậu, 18 trượt', (_name, flag, score) => {
    expect(score(19)).toMatchObject({ [flag]: true, isPassed: true });
    const under = score(18);
    expect(under).toMatchObject({ [flag]: false, isPassed: false });
    expect(under.total180).toBeGreaterThanOrEqual(under.passThreshold);
    expect(under.failReasons).toHaveLength(1);
  });

  it('N5/N4 điểm liệt: gộp 38/120 và nghe 19/60', () => {
    expect(n45('N5', 38, 60).isPassed).toBe(true);
    expect(n45('N5', 37, 60)).toMatchObject({ combinedCutoffOk: false, isPassed: false });
    expect(n45('N5', 120, 19).isPassed).toBe(true);
    expect(n45('N5', 120, 18)).toMatchObject({ listenCutoffOk: false, isPassed: false });
  });

  it('N5/N4 không xét điểm liệt riêng cho Đọc hiểu', () => {
    // 60 điểm ngôn ngữ, đọc 0 điểm: N3 trượt, N4 đậu
    expect(n45('N4', 60, 40).isPassed).toBe(true);
    expect(n3(60, 0, 40).isPassed).toBe(false);
  });

  it('điểm đậu riêng của đề được ưu tiên', () => {
    expect(n3(38, 38, 19, { passScore: 100 })).toMatchObject({ passThreshold: 100, isPassed: false });
  });

  it('luyện lẻ từng phần: đậu khi đúng từ 65%', () => {
    const partial = { isFull4Sections: false } as const;
    expect(n3(0, 0, 0, { ...partial, accuracyPct: 65 })).toMatchObject({ isPassed: true, failReasons: [] });
    expect(n3(60, 60, 60, { ...partial, accuracyPct: 64 }).isPassed).toBe(false);
  });

  it('phần không có câu nào được 0 điểm, không chia cho 0', () => {
    const none = { correct: 0, total: 0 };
    const result = scoreJlpt({ s1: none, s2: none, s3: none, s4: none, level: 'N3', isFull4Sections: false, accuracyPct: 0 });
    expect(result).toMatchObject({ langScore: 0, readScore: 0, listenScore: 0, total180: 0 });
  });
});
