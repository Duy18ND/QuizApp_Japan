import { describe, expect, it } from 'vitest';
import { getJLPTListeningItems, getJLPTReadingPassages, getJLPTStarQuestions } from '../../src/data/jlpt/jlptDataset';
import { readingAnswerKey } from '../../src/utils/jlptReadingKey';

const MODULES = ['reading-short', 'reading-medium', 'reading-long'] as const;
const duplicates = (ids: string[]) => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];

// Câu trong bài đọc đánh q1, q2... trùng nhau giữa các bài, nên đáp án, câu sai và thẻ ôn phải dùng
// mã '<bài đọc>_<câu>'. Mã này phải duy nhất, nếu không thẻ ôn mở nhầm câu của bài khác.
describe('mã câu JLPT không trùng', () => {
  it('câu hỏi đọc hiểu (mã bài_câu)', () => {
    const ids = MODULES.flatMap((m) => getJLPTReadingPassages(m, 'ALL').flatMap((p) => p.questions.map((q) => readingAnswerKey(p.id, q.id))));
    expect(ids.length).toBeGreaterThan(0);
    expect(duplicates(ids)).toEqual([]);
  });
  it('bài đọc, trắc nghiệm, sắp xếp sao, nghe', () => {
    expect(duplicates(MODULES.flatMap((m) => getJLPTReadingPassages(m, 'ALL').map((p) => p.id)))).toEqual([]);
    expect(duplicates(getJLPTStarQuestions('ALL').map((q) => q.id))).toEqual([]);
    expect(duplicates(getJLPTListeningItems('ALL').map((q) => q.id))).toEqual([]);
  });
});
