/**
 * Lấy nội dung hiển thị của một thẻ ôn từ dữ liệu bài học (curriculum). Hàm thuần, không đọc kho thẻ.
 * Nội dung đã bị gỡ khỏi app → null, để phiên ôn bỏ qua thẻ đó thay vì hiện thẻ rỗng.
 */
import type { CmsSnapshot } from '../../services/adminCmsService';
import type { AdminJlptRecord } from '../../types/admin';
import type { CardKey, CardType } from '../../types/srs';

export interface VocabContent {
  kind: 'vocab';
  word: string;
  /** Cách đọc, chỉ có khi từ viết bằng Kanji */
  reading: string | null;
  speakText: string;
  hanViet: string | null;
  meaning: string;
  wordType: string;
  example: { jp: string; vi: string | null } | null;
}

export interface KanjiContent {
  kind: 'kanji';
  char: string;
  hanViet: string | null;
  meanings: string[];
  onReadings: string[];
  kunReadings: string[];
  strokeCount: number | null;
  compounds: Array<{ word: string; reading: string; meaning: string }>;
}

export interface GrammarContent {
  kind: 'grammar';
  title: string;
  structure: string;
  meaning: string;
  explanation: string;
  notes: string;
  example: { jp: string; vi: string } | null;
}

export interface JlptContent {
  kind: 'jlpt';
  type: AdminJlptRecord['questionType'];
  /** Đoạn văn hoặc tình huống, hiện cùng câu hỏi. Rỗng với câu điền ★ vì đoạn đó chính là đáp án. */
  context: string | null;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  /** Chỉ hiện ở mặt sau: câu hoàn chỉnh của câu điền ★, hoặc lời thoại của bài nghe */
  reveal: string | null;
  /** Lời thoại để đọc to cho bài nghe */
  audio: string | null;
}

export type ReviewContent = VocabContent | KanjiContent | GrammarContent | JlptContent;

export const CARD_TYPE_LABEL: Record<CardType, string> = {
  vocab: 'Từ vựng',
  kanji: 'Kanji',
  grammar: 'Ngữ pháp',
  jlpt: 'JLPT',
};

const clean = (value: string | null | undefined) => value?.trim() ?? '';
const orNull = (value: string | null | undefined) => clean(value) || null;

/**
 * Câu đọc hiểu có hai cách ghi mã: bản gốc là '<bài đọc>_<câu>', còn câu sai chỉ ghi '<câu>'
 * (bài do Admin thêm thì ngược lại, câu sai ghi '<bài>_q1'). Khớp chính xác trước, rồi mới khớp đuôi.
 */
function findJlptRecord(records: readonly AdminJlptRecord[], itemId: string): AdminJlptRecord | undefined {
  const exact = records.find((record) => record.id === itemId);
  if (exact) return exact;
  const withoutQ1 = itemId.endsWith('_q1') ? itemId.slice(0, -3) : null;
  const viaQ1 = withoutQ1 ? records.find((record) => record.id === withoutQ1) : undefined;
  return viaQ1 ?? records.find((record) => record.id.endsWith(`_${itemId}`));
}

function fromJlpt(record: AdminJlptRecord): JlptContent | null {
  const options = record.options.map(clean).filter(Boolean);
  if (options.length < 2 || record.correctIndex < 0 || record.correctIndex >= options.length) return null;
  const isStar = record.questionType === 'star';
  const isListening = record.questionType === 'listening';
  return {
    kind: 'jlpt',
    type: record.questionType,
    context: isStar ? null : orNull(record.passage),
    prompt: clean(record.prompt),
    options,
    correctIndex: record.correctIndex,
    explanation: clean(record.explanation),
    reveal: isStar ? orNull(record.passage) : isListening ? orNull(record.audioText) : null,
    audio: isListening ? orNull(record.audioText) : null,
  };
}

export function resolveReviewContent(key: CardKey, snapshot: CmsSnapshot): ReviewContent | null {
  switch (key.cardType) {
    case 'vocab': {
      const word = snapshot.vocabularies.find((item) => String(item.id) === key.itemId);
      if (!word) return null;
      const reading = clean(word.hiragana);
      const written = orNull(word.kanji);
      const example = orNull(word.exampleSentence);
      return {
        kind: 'vocab',
        word: written ?? reading,
        reading: written && reading && reading !== written ? reading : null,
        speakText: reading || written || '',
        hanViet: orNull(word.hanViet),
        meaning: clean(word.meaning),
        wordType: clean(word.wordType),
        example: example ? { jp: example, vi: orNull(word.exampleMeaning) } : null,
      };
    }
    case 'kanji': {
      const kanji = snapshot.kanjis.find((item) => item.id === key.itemId);
      if (!kanji) return null;
      return {
        kind: 'kanji',
        char: kanji.kanji,
        hanViet: orNull(kanji.hanViet),
        meanings: kanji.meanings.map(clean).filter(Boolean),
        onReadings: kanji.onReadings,
        kunReadings: kanji.kunReadings,
        strokeCount: kanji.strokeCount > 0 ? kanji.strokeCount : null,
        compounds: (kanji.examples ?? []).slice(0, 3).map(({ word, hiragana, meaning }) => ({
          word,
          reading: hiragana,
          meaning,
        })),
      };
    }
    case 'grammar': {
      const rule = snapshot.grammars.find((item) => item.id === key.itemId);
      if (!rule) return null;
      const first = rule.examples?.[0];
      const jp = clean(first?.japanese || first?.jp);
      return {
        kind: 'grammar',
        title: clean(rule.title),
        structure: clean(rule.structure),
        meaning: clean(rule.meaning),
        explanation: clean(rule.explanation),
        notes: clean(rule.notes),
        example: jp ? { jp, vi: clean(first?.vietnamese || first?.vi) } : null,
      };
    }
    case 'jlpt': {
      const record = findJlptRecord(snapshot.jlptQuestions, key.itemId);
      return record ? fromJlpt(record) : null;
    }
  }
}
