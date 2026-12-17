import { beforeAll, describe, expect, it } from 'vitest';
import { resolveReviewContent } from '../../src/components/review/reviewContent';
import { getCmsSnapshotSync, type CmsSnapshot } from '../../src/services/adminCmsService';
import { ensureJlptCurriculumLoaded } from '../../src/services/curriculumStore';
import type { AdminJlptRecord } from '../../src/types/admin';

const jlpt = (patch: Partial<AdminJlptRecord> & { id: string }): AdminJlptRecord => ({
  moduleId: 'vocab',
  level: 'N5',
  questionType: 'mcq',
  prompt: 'câu hỏi',
  passage: null,
  options: ['a', 'b', 'c', 'd'],
  correctIndex: 1,
  explanation: 'giải thích',
  audioText: null,
  ...patch,
});

function snapshot(patch: Partial<CmsSnapshot> = {}): CmsSnapshot {
  return {
    source: 'local',
    units: [],
    vocabularies: [
      { id: 7, unitId: 1, level: 'N5', wordNumber: 1, kanji: '学生', hiragana: 'がくせい', hanViet: 'học sinh', meaning: 'học sinh', wordType: 'danh từ', exampleSentence: '私は学生です。', exampleMeaning: 'Tôi là học sinh.', notes: null },
      { id: 8, unitId: 1, level: 'N5', wordNumber: 2, kanji: null, hiragana: 'これ', hanViet: null, meaning: 'cái này', wordType: '', exampleSentence: null, exampleMeaning: null, notes: null },
    ],
    kanjis: [
      { id: 'k1', kanji: '日', hanViet: 'NHẬT', meanings: ['ngày', 'mặt trời'], onReadings: ['ニチ'], kunReadings: ['ひ'], strokeCount: 4, jlptLevel: 'N5', examples: [1, 2, 3, 4].map((n) => ({ vocabularyId: n, word: `日${n}`, hiragana: 'にち', meaning: `nghĩa ${n}` })) },
    ],
    grammars: [
      { id: 'g1', bookId: 'b', chapterId: 'c', level: 'N5', title: 'は', structure: 'N1 は N2 です', meaning: 'N1 là N2', explanation: 'Câu khẳng định', notes: '', examples: [{ japanese: '私は学生です。', vietnamese: 'Tôi là học sinh.' }] },
    ],
    jlptQuestions: [],
    ...patch,
  } as CmsSnapshot;
}

describe('resolveReviewContent', () => {
  it('từ vựng có Kanji: mặt trước là Kanji, cách đọc để mặt sau', () => {
    expect(resolveReviewContent({ cardType: 'vocab', itemId: '7' }, snapshot())).toEqual({
      kind: 'vocab',
      word: '学生',
      reading: 'がくせい',
      speakText: 'がくせい',
      hanViet: 'học sinh',
      meaning: 'học sinh',
      wordType: 'danh từ',
      example: { jp: '私は学生です。', vi: 'Tôi là học sinh.' },
    });
  });

  it('từ chỉ có kana: không lặp lại cách đọc, không ví dụ', () => {
    const content = resolveReviewContent({ cardType: 'vocab', itemId: '8' }, snapshot());
    expect(content).toMatchObject({ word: 'これ', reading: null, hanViet: null, example: null });
  });

  it('Kanji: lấy tối đa 3 từ ghép', () => {
    const content = resolveReviewContent({ cardType: 'kanji', itemId: 'k1' }, snapshot());
    expect(content).toMatchObject({ kind: 'kanji', char: '日', strokeCount: 4, onReadings: ['ニチ'] });
    expect(content?.kind === 'kanji' && content.compounds.map((c) => c.word)).toEqual(['日1', '日2', '日3']);
  });

  it('ngữ pháp: lấy ví dụ đầu tiên', () => {
    expect(resolveReviewContent({ cardType: 'grammar', itemId: 'g1' }, snapshot())).toMatchObject({
      kind: 'grammar',
      structure: 'N1 は N2 です',
      example: { jp: '私は学生です。', vi: 'Tôi là học sinh.' },
    });
  });

  it('mục đã bị gỡ khỏi dữ liệu → null, mọi loại thẻ', () => {
    for (const cardType of ['vocab', 'kanji', 'grammar', 'jlpt'] as const) {
      expect(resolveReviewContent({ cardType, itemId: 'không có' }, snapshot())).toBeNull();
    }
  });

  describe('JLPT', () => {
    const key = (itemId: string) => ({ cardType: 'jlpt' as const, itemId });

    it('câu trắc nghiệm thường', () => {
      const content = resolveReviewContent(key('q1'), snapshot({ jlptQuestions: [jlpt({ id: 'q1' })] }));
      expect(content).toMatchObject({ kind: 'jlpt', type: 'mcq', context: null, prompt: 'câu hỏi', correctIndex: 1, reveal: null, audio: null });
    });

    it('câu điền ★: câu đầy đủ là đáp án nên chỉ hiện ở mặt sau', () => {
      const content = resolveReviewContent(key('s1'), snapshot({ jlptQuestions: [jlpt({ id: 's1', questionType: 'star', passage: 'câu hoàn chỉnh' })] }));
      expect(content).toMatchObject({ context: null, reveal: 'câu hoàn chỉnh' });
    });

    it('bài nghe: tình huống hiện trước, lời thoại để mặt sau và đọc to', () => {
      const content = resolveReviewContent(key('l1'), snapshot({ jlptQuestions: [jlpt({ id: 'l1', questionType: 'listening', passage: 'ở nhà ga', audioText: '女: こんにちは' })] }));
      expect(content).toMatchObject({ context: 'ở nhà ga', reveal: '女: こんにちは', audio: '女: こんにちは' });
    });

    it('câu đọc hiểu: câu sai chỉ ghi mã câu, bản gốc ghi "<bài>_<câu>"', () => {
      const records = [jlpt({ id: 'bai1_q2', questionType: 'reading', passage: 'đoạn văn', prompt: 'hỏi 2' })];
      expect(resolveReviewContent(key('q2'), snapshot({ jlptQuestions: records }))).toMatchObject({ context: 'đoạn văn', prompt: 'hỏi 2' });
    });

    it('bài do Admin thêm: câu sai ghi "<bài>_q1", bản gốc ghi "<bài>"', () => {
      const records = [jlpt({ id: 'admin-7', prompt: 'của admin' })];
      expect(resolveReviewContent(key('admin-7_q1'), snapshot({ jlptQuestions: records }))).toMatchObject({ prompt: 'của admin' });
    });

    it('khớp chính xác thắng khớp đuôi', () => {
      const records = [jlpt({ id: 'bai1_q1', prompt: 'đuôi' }), jlpt({ id: 'q1', prompt: 'chính xác' })];
      expect(resolveReviewContent(key('q1'), snapshot({ jlptQuestions: records }))).toMatchObject({ prompt: 'chính xác' });
    });

    it('câu hỏng (đáp án ngoài danh sách, thiếu lựa chọn) → null, không làm hỏng phiên', () => {
      const records = [jlpt({ id: 'a', correctIndex: 9 }), jlpt({ id: 'b', options: ['chỉ một'] }), jlpt({ id: 'c', options: ['', '', 'x', ''], correctIndex: 2 })];
      const snap = snapshot({ jlptQuestions: records });
      expect(resolveReviewContent(key('a'), snap)).toBeNull();
      expect(resolveReviewContent(key('b'), snap)).toBeNull();
      expect(resolveReviewContent(key('c'), snap)).toBeNull();
    });
  });
});

describe('dữ liệu thật của app', () => {
  let real: CmsSnapshot;

  beforeAll(async () => {
    await ensureJlptCurriculumLoaded();
    real = getCmsSnapshotSync();
  });

  it('mọi từ vựng, Kanji, ngữ pháp đều dựng được nội dung không rỗng', () => {
    for (const word of real.vocabularies) {
      const content = resolveReviewContent({ cardType: 'vocab', itemId: String(word.id) }, real);
      expect(content?.kind === 'vocab' && content.word && content.meaning, `từ ${word.id}`).toBeTruthy();
    }
    for (const kanji of real.kanjis) {
      const content = resolveReviewContent({ cardType: 'kanji', itemId: kanji.id }, real);
      expect(content?.kind === 'kanji' && content.char, `Kanji ${kanji.id}`).toBeTruthy();
    }
    for (const rule of real.grammars) {
      const content = resolveReviewContent({ cardType: 'grammar', itemId: rule.id }, real);
      expect(content?.kind === 'grammar' && (content.title || content.structure) && content.meaning, `ngữ pháp ${rule.id}`).toBeTruthy();
    }
  });

  it('mọi câu JLPT đều dựng được, đáp án nằm trong danh sách lựa chọn', () => {
    expect(real.jlptQuestions.length).toBeGreaterThan(0);
    const broken = real.jlptQuestions.filter((record) => {
      const content = resolveReviewContent({ cardType: 'jlpt', itemId: record.id }, real);
      return !content || content.kind !== 'jlpt' || !content.options[content.correctIndex];
    });
    expect(broken.map((record) => record.id)).toEqual([]);
  });
});
