import { describe, expect, it } from 'vitest';
import { allGrammarSentencesBank, grammarBooks } from '../../src/data/grammar';
import { conjugateVerb, type VerbGroup } from '../../src/utils/grammarEngine/conjugator';
import { generateSmartQuestionSet } from '../../src/utils/grammarEngine/questionGenerator';
import type { PracticeType, StarQuestion, WordOrderQuestion } from '../../src/types/grammar';

const FORMS = ['negative', 'te', 'ta', 'tari', 'nagara', 'passive', 'causative'] as const;

describe('conjugator', () => {
  // Thứ tự cột: ない, て, た, たり, ながら, bị động, sai khiến
  it.each<[string, VerbGroup, string[]]>([
    ['かく', 1, ['かかない', 'かいて', 'かいた', 'かいたり', 'かきながら', 'かかれる', 'かかせる']],
    ['はなす', 1, ['はなさない', 'はなして', 'はなした', 'はなしたり', 'はなしながら', 'はなされる', 'はなさせる']],
    ['いく', 1, ['いかない', 'いって', 'いった', 'いったり', 'いきながら', 'いかれる', 'いかせる']],
    ['およぐ', 1, ['およがない', 'およいで', 'およいだ', 'およいだり', 'およぎながら', 'およがれる', 'およがせる']],
    ['のむ', 1, ['のまない', 'のんで', 'のんだ', 'のんだり', 'のみながら', 'のまれる', 'のませる']],
    ['かう', 1, ['かわない', 'かって', 'かった', 'かったり', 'かいながら', 'かわれる', 'かわせる']],
    ['たべる', 2, ['たべない', 'たべて', 'たべた', 'たべたり', 'たべながら', 'たべられる', 'たべさせる']],
    ['する', 3, ['しない', 'して', 'した', 'したり', 'しながら', 'される', 'させる']],
    ['くる', 3, ['こない', 'きて', 'きた', 'きたり', 'きながら', 'こられる', 'こさせる']],
    ['べんきょうする', 3, ['べんきょうしない', 'べんきょうして', 'べんきょうした', 'べんきょうしたり', 'べんきょうしながら', 'べんきょうされる', 'べんきょうさせる']],
  ])('%s (nhóm %i)', (verb, group, expected) => {
    expect(FORMS.map((form) => conjugateVerb(verb, form, group))).toEqual(expected);
  });

  it('tự đoán nhóm khi không truyền vào', () => {
    expect(conjugateVerb('たべる', 'negative')).toBe('たべない');
    expect(conjugateVerb('かえる', 'negative')).toBe('かえらない');
    expect(conjugateVerb('する', 'te')).toBe('して');
  });

  it.each<[string, VerbGroup, string[]]>([
    ['行く', 1, ['行かない', '行って', '行った', '行ったり', '行きながら', '行かれる', '行かせる']],
    ['来る', 3, ['来ない', '来て', '来た', '来たり', '来ながら', '来られる', '来させる']],
    ['持って来る', 3, ['持って来ない', '持って来て', '持って来た', '持って来たり', '持って来ながら', '持って来られる', '持って来させる']],
    ['もっていく', 1, ['もっていかない', 'もっていって', 'もっていった', 'もっていったり', 'もっていきながら', 'もっていかれる', 'もっていかせる']],
  ])('viết bằng Kanji / dạng ghép: %s', (verb, group, expected) => {
    expect(FORMS.map((form) => conjugateVerb(verb, form, group))).toEqual(expected);
  });

  it('tự đoán nhóm 3 cho 来る viết Kanji, không nhầm 送る/おくる', () => {
    expect(conjugateVerb('来る', 'negative')).toBe('来ない');
    expect(conjugateVerb('おくる', 'te')).toBe('おくって');
    expect(conjugateVerb('ひく', 'te', 1)).toBe('ひいて');
  });
});

const rules = grammarBooks.flatMap((book) => book.chapters.flatMap((chapter) => chapter.grammars));

const questionsOf = (type: PracticeType) =>
  rules.flatMap((grammarRule) =>
    [1, 99].flatMap(
      (seed) =>
        generateSmartQuestionSet({ grammarRule, count: 10, seed, requestedPracticeTypes: [type] }).questions,
    ),
  );

const withoutPunctuation = (text: string) => text.replace(/[、。？！「」\s]/g, '');

describe('questionGenerator trên dữ liệu ngữ pháp thật', () => {
  it('mẫu nào cũng sinh được câu hỏi', () => {
    expect(rules.length).toBeGreaterThan(200);
    const empty = rules.filter(
      (grammarRule) => generateSmartQuestionSet({ grammarRule, count: 5, seed: 1 }).questions.length === 0,
    );
    expect(empty.map((rule) => rule.id)).toEqual([]);
  });

  it.each(['multiple_choice', 'grammar_selection'] as const)(
    '%s: 4 lựa chọn khác nhau, không rỗng, có đáp án đúng',
    (type) => {
      const bad = questionsOf(type).filter((q) => {
        const answers = q.answers ?? [];
        return (
          answers.length !== 4 ||
          new Set(answers).size !== answers.length ||
          answers.some((answer) => !answer.trim()) ||
          !answers.includes(q.correctAnswer)
        );
      });
      expect(bad.map((q) => q.id)).toEqual([]);
    },
  );

  it('câu mẫu nào cũng chứa nguyên văn phần cần điền', () => {
    const missing = allGrammarSentencesBank.filter((s) => s.target && !s.japanese.includes(s.target));
    expect(missing.map((s) => `${s.id}: ${s.target}`)).toEqual([]);
  });

  it('câu điền chỗ trống nào cũng có chỗ trống, không lộ đáp án', () => {
    const withoutBlank = (['multiple_choice', 'grammar_selection', 'fill_blank', 'conjugation'] as const)
      .flatMap(questionsOf)
      .filter((q) => !q.question?.includes('＿'));
    expect(withoutBlank.map((q) => q.id)).toEqual([]);
  });

  it('sắp xếp câu: ghép các mảnh lại đủ câu gốc', () => {
    const bad = (questionsOf('sentence_ordering') as WordOrderQuestion[]).filter((q) => {
      const sorted = (text: string) => [...withoutPunctuation(text)].sort().join('');
      return q.parts.some((part) => !part.trim()) || sorted(q.parts.join('')) !== sorted(q.correctAnswer);
    });
    expect(bad.map((q) => q.id)).toEqual([]);
  });

  it('hái sao: 4 mảnh, mảnh ★ là đáp án, ghép lại đúng câu gốc', () => {
    const bad = (questionsOf('star_question') as StarQuestion[]).filter((q) => {
      const rebuilt =
        q.sentenceParts.prefix + q.chunks.map((c) => c.text).join('') + q.sentenceParts.suffix;
      return (
        q.chunks.length !== 4 ||
        q.chunks.some((c) => !c.text.trim()) ||
        q.chunks[q.starIndex]?.text !== q.correctAnswer ||
        withoutPunctuation(rebuilt) !== withoutPunctuation(q.metadata?.originalSentence ?? '')
      );
    });
    expect(bad.map((q) => q.id)).toEqual([]);
  });

  it('cùng seed thì ra cùng bộ câu hỏi', () => {
    const options = { grammarRule: rules[0], count: 5, seed: 42 };
    expect(generateSmartQuestionSet(options).questions).toEqual(generateSmartQuestionSet(options).questions);
  });
});
