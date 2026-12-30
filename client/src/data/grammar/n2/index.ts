import type { GrammarBook } from '../../../types/grammarEngine';
import { buildN3FromCompact } from '../shinkanzen-n3/extraLessonsN3';
import { N2_GRAMMAR_CHAPTERS } from './n2GrammarLessons';

const BUILT = buildN3FromCompact(
  'N2_GRAMMAR',
  'N2',
  N2_GRAMMAR_CHAPTERS.map((ch, idx) => ({ ...ch, number: idx + 1 })),
);

/** Ngữ pháp N2 (đợt 1). Hàm dựng dùng chung với N3 nên đặt lại cấp độ ở đây. */
export const n2GrammarBook: GrammarBook = {
  id: 'N2_GRAMMAR',
  title: 'Ngữ pháp N2',
  level: 'N2',
  chapters: BUILT.chapters.map((ch) => ({
    ...ch,
    grammars: ch.grammars.map((g) => ({ ...g, level: 'N2' as const })),
  })),
};

export const n2GrammarSentences = BUILT.sentences;
