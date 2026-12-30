import { describe, expect, it } from 'vitest';
import { allVocabularyData } from '../../src/data';
import { grammarBooks } from '../../src/data/grammar';
import {
  DEFAULT_EXAM_COUNTS,
  EXAM_FORMAT_COUNTS,
  JLPT_MOCK_EXAM_PRESETS,
  getJLPTListeningItems,
  getJLPTMcqQuestions,
  getJLPTReadingPassages,
  getJLPTStarQuestions,
} from '../../src/data/jlpt/jlptDataset';
import kanjiDataset from '../../src/data/kanji/kanjiDataset.json';
import { UNIT_DATA } from '../../src/data/unitData';

const mcqs = (['kanji', 'vocab', 'grammar'] as const).flatMap((m) => getJLPTMcqQuestions(m, 'N2'));
const stars = getJLPTStarQuestions('N2');
const passages = (['reading-short', 'reading-medium', 'reading-long'] as const).flatMap((m) =>
  getJLPTReadingPassages(m, 'N2'),
);
const listening = getJLPTListeningItems('N2');

const wellFormed = (options: readonly string[], correctIndex: number) =>
  options.length === 4 && new Set(options).size === 4 && correctIndex >= 0 && correctIndex < 4 && options.every(Boolean);

describe('Gói JLPT N2', () => {
  it('trắc nghiệm: 4 lựa chọn khác nhau, đáp án hợp lệ, chữ in đậm có trong câu', () => {
    expect(mcqs.length).toBeGreaterThanOrEqual(60);
    const bad = mcqs.filter(
      (q) => q.level !== 'N2' || !wellFormed(q.options, q.correctIndex) || (q.highlight && !q.prompt.includes(q.highlight)),
    );
    expect(bad.map((q) => q.id)).toEqual([]);
  });

  it('đáp án đúng không dồn vào một vị trí', () => {
    const byPos = [0, 1, 2, 3].map((pos) => mcqs.filter((q) => q.correctIndex === pos).length);
    expect(Math.min(...byPos)).toBeGreaterThanOrEqual(mcqs.length / 8);
  });

  it('câu ★: ghép các mảnh đúng thứ tự ra câu gốc', () => {
    const bad = stars.filter(
      (q) =>
        q.chunks.length !== 4 ||
        q.chunks[q.starIndex].text !== q.correctAnswer ||
        `${q.prefix}${q.chunks.map((c) => c.text).join('')}${q.suffix}` !== q.fullSentence,
    );
    expect(bad.map((q) => q.id)).toEqual([]);
  });

  it('đọc hiểu và nghe: câu hỏi hợp lệ', () => {
    const badReading = passages.flatMap((p) =>
      p.questions.filter((q) => !wellFormed(q.options, q.correctIndex)).map((q) => `${p.id}_${q.id}`),
    );
    const badListening = listening.filter((q) => !wellFormed(q.options, q.correctIndex)).map((q) => q.id);
    expect([...badReading, ...badListening]).toEqual([]);
  });

  it('đủ câu cho đề lớn nhất (NAT) của N2', () => {
    const need = { ...DEFAULT_EXAM_COUNTS };
    for (const counts of Object.values(EXAM_FORMAT_COUNTS)) {
      for (const key of Object.keys(need) as Array<keyof typeof need>) need[key] = Math.max(need[key], counts[key]);
    }
    expect(getJLPTMcqQuestions('kanji', 'N2').length).toBeGreaterThanOrEqual(need.kanji);
    expect(getJLPTMcqQuestions('vocab', 'N2').length).toBeGreaterThanOrEqual(need.vocab);
    expect(getJLPTMcqQuestions('grammar', 'N2').length).toBeGreaterThanOrEqual(need.grammar);
    expect(stars.length).toBeGreaterThanOrEqual(need.star);
    expect(getJLPTReadingPassages('reading-short', 'N2').length).toBeGreaterThanOrEqual(need.readingShort);
    expect(getJLPTReadingPassages('reading-medium', 'N2').length).toBeGreaterThanOrEqual(need.readingMedium);
    expect(getJLPTReadingPassages('reading-long', 'N2').length).toBeGreaterThanOrEqual(need.readingLong);
    expect(listening.length).toBeGreaterThanOrEqual(need.listening);
  });

  it('có đề N2 (đề luyện, mini, NAT) với điểm đậu 90; N1 chưa có đề', () => {
    const n2 = JLPT_MOCK_EXAM_PRESETS.filter((p) => p.level === 'N2');
    expect(new Set(n2.map((p) => p.format ?? 'jlpt'))).toEqual(new Set(['jlpt', 'mini', 'nat']));
    expect(n2.every((p) => p.passScore === 90)).toBe(true);
    expect(JLPT_MOCK_EXAM_PRESETS.filter((p) => p.level === 'N1')).toEqual([]);
  });
});

describe('Nội dung học N2', () => {
  it('ngữ pháp: 6 bài, mọi mẫu đều là N2', () => {
    const book = grammarBooks.find((b) => b.level === 'N2');
    expect(book?.chapters).toHaveLength(6);
    const rules = book!.chapters.flatMap((c) => c.grammars);
    expect(rules.length).toBeGreaterThanOrEqual(40);
    expect(rules.every((r) => r.level === 'N2')).toBe(true);
  });

  it('từ vựng: 8 bài hiện trên giao diện, mã từ không trùng với cấp khác', () => {
    expect(UNIT_DATA.N2).toHaveLength(8);
    expect(UNIT_DATA.N2.every((u) => u.totalWords > 0 && u.name.startsWith('Bài '))).toBe(true);
    const ids = Object.values(allVocabularyData).flatMap((units) => Object.values(units).flat().map((w) => w.id));
    expect(ids.length - new Set(ids).size).toBe(0);
  });

  it('Kanji: không trùng chữ, N2 có âm Hán Việt và ví dụ', () => {
    const list = kanjiDataset as Array<{ kanji: string; jlptLevel: string; hanViet?: string; examples?: unknown[] }>;
    expect(list.length - new Set(list.map((k) => k.kanji)).size).toBe(0);
    const n2 = list.filter((k) => k.jlptLevel === 'N2');
    expect(n2.length).toBeGreaterThanOrEqual(60);
    expect(n2.filter((k) => !k.hanViet || !k.examples?.length).map((k) => k.kanji)).toEqual([]);
  });
});
