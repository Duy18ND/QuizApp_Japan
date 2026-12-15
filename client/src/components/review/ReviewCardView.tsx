import { forwardRef, type ReactNode } from 'react';
import { Check, PenLine, Volume2 } from 'lucide-react';
import { cn } from '../../lib/cn';
import { isSpeechSupported, speakJapanese } from '../../utils/tts';
import type { SrsCardState } from '../../types/srs';
import { Badge, IconButton } from '../ui';
import {
  CARD_TYPE_LABEL,
  type GrammarContent,
  type JlptContent,
  type KanjiContent,
  type ReviewContent,
  type VocabContent,
} from './reviewContent';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function Speak({ text, label = 'Nghe phát âm' }: { text: string; label?: string }) {
  if (!text || !isSpeechSupported()) return null;
  return (
    <IconButton aria-label={label} variant="secondary" size="md" onClick={() => speakJapanese(text)}>
      <Volume2 className="size-4" aria-hidden />
    </IconButton>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 text-base leading-relaxed text-fg">{children}</dd>
    </div>
  );
}

function Example({ jp, vi }: { jp: string; vi: string | null }) {
  return (
    <Field label="Ví dụ">
      <span lang="ja" className="block">
        {jp}
      </span>
      {vi && <span className="block text-sm text-muted">{vi}</span>}
    </Field>
  );
}

// ---------------------------------------------------------------- Từ vựng

function VocabFront({ content }: { content: VocabContent }) {
  return (
    <p lang="ja" className="py-6 text-center text-4xl leading-tight font-semibold wrap-break-word text-fg md:text-5xl">
      {content.word}
    </p>
  );
}

function VocabBack({ content }: { content: VocabContent }) {
  return (
    <dl className="space-y-3">
      {content.reading && (
        <Field label="Cách đọc">
          <span lang="ja" className="text-xl font-medium">
            {content.reading}
          </span>
        </Field>
      )}
      {content.hanViet && <Field label="Hán Việt">{content.hanViet}</Field>}
      <Field label="Nghĩa">
        <span className="font-medium">{content.meaning}</span>
        {content.wordType && <span className="ml-2 text-sm text-muted">({content.wordType})</span>}
      </Field>
      {content.example && <Example jp={content.example.jp} vi={content.example.vi} />}
    </dl>
  );
}

// ---------------------------------------------------------------- Kanji

function KanjiFront({ content }: { content: KanjiContent }) {
  return (
    <p lang="ja" className="py-4 text-center text-8xl leading-none text-fg md:text-9xl">
      {content.char}
    </p>
  );
}

function KanjiBack({ content }: { content: KanjiContent }) {
  const list = (items: string[]) => (items.length > 0 ? items.join('、') : '—');
  return (
    <dl className="space-y-3">
      {content.hanViet && <Field label="Hán Việt">{content.hanViet}</Field>}
      {content.meanings.length > 0 && <Field label="Nghĩa">{content.meanings.join(', ')}</Field>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Âm On">
          <span lang="ja">{list(content.onReadings)}</span>
        </Field>
        <Field label="Âm Kun">
          <span lang="ja">{list(content.kunReadings)}</span>
        </Field>
      </div>
      {content.compounds.length > 0 && (
        <Field label="Từ ghép">
          <ul className="space-y-1">
            {content.compounds.map(({ word, reading, meaning }) => (
              <li key={word}>
                <span lang="ja" className="font-medium">
                  {word}
                </span>
                <span lang="ja" className="text-muted">
                  {' '}
                  {reading}
                </span>
                <span className="text-sm text-muted"> · {meaning}</span>
              </li>
            ))}
          </ul>
        </Field>
      )}
    </dl>
  );
}

// ---------------------------------------------------------------- Ngữ pháp

function GrammarFront({ content }: { content: GrammarContent }) {
  const { title, structure } = content;
  return (
    <div className="py-4 text-center">
      <p lang="ja" className="text-3xl leading-snug font-semibold wrap-break-word text-fg md:text-4xl">
        {title || structure}
      </p>
      {title && structure && title !== structure && (
        <p lang="ja" className="mt-2 text-lg text-muted">
          {structure}
        </p>
      )}
    </div>
  );
}

function GrammarBack({ content }: { content: GrammarContent }) {
  return (
    <dl className="space-y-3">
      {content.meaning && (
        <Field label="Nghĩa">
          <span className="font-medium">{content.meaning}</span>
        </Field>
      )}
      {content.explanation && <Field label="Cách dùng">{content.explanation}</Field>}
      {content.notes && <Field label="Lưu ý">{content.notes}</Field>}
      {content.example && <Example jp={content.example.jp} vi={content.example.vi || null} />}
    </dl>
  );
}

// ---------------------------------------------------------------- JLPT

function JlptFront({ content }: { content: JlptContent }) {
  return (
    <div className="space-y-3">
      {content.context && (
        <p lang="ja" className="max-h-44 overflow-y-auto rounded-lg bg-glass-soft p-3 text-sm leading-relaxed whitespace-pre-line text-fg">
          {content.context}
        </p>
      )}
      {content.prompt && (
        <p lang="ja" className="text-lg leading-relaxed font-medium whitespace-pre-line text-fg">
          {content.prompt}
        </p>
      )}
      <ol className="space-y-1.5">
        {content.options.map((option, index) => (
          <li key={index} className="flex gap-2 rounded-lg border border-line px-3 py-2 text-base text-fg">
            <span aria-hidden className="w-4 shrink-0 text-muted">
              {OPTION_LETTERS[index]}
            </span>
            <span lang="ja">{option}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function JlptBack({ content }: { content: JlptContent }) {
  const answer = content.options[content.correctIndex];
  return (
    <div className="space-y-3">
      <ol className="space-y-1.5">
        {content.options.map((option, index) => {
          const isAnswer = index === content.correctIndex;
          return (
            <li
              key={index}
              className={cn(
                'flex items-center gap-2 rounded-lg border px-3 py-2 text-base',
                isAnswer ? 'border-success-line bg-success-soft font-medium text-success-fg' : 'border-line text-muted',
              )}
            >
              <span aria-hidden className="w-4 shrink-0">
                {OPTION_LETTERS[index]}
              </span>
              <span lang="ja" className="flex-1">
                {option}
              </span>
              {isAnswer && (
                <>
                  <Check className="size-4 shrink-0" aria-hidden />
                  <span className="sr-only">Đáp án đúng</span>
                </>
              )}
            </li>
          );
        })}
      </ol>
      <dl className="space-y-3">
        {answer && <span className="sr-only">Đáp án: {answer}</span>}
        {content.reveal && (
          <Field label={content.type === 'listening' ? 'Lời thoại' : 'Câu hoàn chỉnh'}>
            <span lang="ja" className="whitespace-pre-line">
              {content.reveal}
            </span>
          </Field>
        )}
        {content.explanation && <Field label="Giải thích">{content.explanation}</Field>}
      </dl>
    </div>
  );
}

// ---------------------------------------------------------------- Thẻ

interface ReviewCardViewProps {
  card: SrsCardState;
  content: ReviewContent;
  flipped: boolean;
  onOpenWriter: (char: string) => void;
}

/** Thẻ được focus bằng mã sau mỗi lần lật hoặc chấm, nên nhận ref và tabIndex -1. */
export const ReviewCardView = forwardRef<HTMLElement, ReviewCardViewProps>(
  ({ card, content, flipped, onOpenWriter }, ref) => {
    const speakText =
      content.kind === 'vocab' ? content.speakText : content.kind === 'jlpt' ? (content.audio ?? '') : '';
    const side = flipped ? 'mặt sau' : 'mặt trước';

    return (
      <section
        ref={ref}
        tabIndex={-1}
        aria-label={`Thẻ ${CARD_TYPE_LABEL[card.key.cardType]}, ${side}`}
        className="rounded-xl border border-line bg-glass p-4 shadow-card backdrop-blur-[6px] focus:outline-none md:p-6"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge tone="primary">{CARD_TYPE_LABEL[card.key.cardType]}</Badge>
            {card.state === 'new' && <Badge tone="success">Mới</Badge>}
            {card.state === 'relearning' && <Badge tone="warning">Học lại</Badge>}
          </div>
          <div className="flex items-center gap-2">
            {content.kind === 'kanji' && (
              <IconButton
                aria-label="Tập viết chữ này"
                variant="secondary"
                size="md"
                onClick={() => onOpenWriter(content.char)}
              >
                <PenLine className="size-4" aria-hidden />
              </IconButton>
            )}
            <Speak text={speakText} label={content.kind === 'jlpt' ? 'Nghe bài' : 'Nghe phát âm'} />
          </div>
        </div>

        {content.kind === 'vocab' && <VocabFront content={content} />}
        {content.kind === 'kanji' && <KanjiFront content={content} />}
        {content.kind === 'grammar' && <GrammarFront content={content} />}
        {content.kind === 'jlpt' && !flipped && <JlptFront content={content} />}

        <div aria-live="polite" className={cn(flipped && content.kind !== 'jlpt' && 'mt-4 border-t border-line pt-4')}>
          {flipped && content.kind === 'vocab' && <VocabBack content={content} />}
          {flipped && content.kind === 'kanji' && <KanjiBack content={content} />}
          {flipped && content.kind === 'grammar' && <GrammarBack content={content} />}
          {flipped && content.kind === 'jlpt' && (
            <>
              {content.prompt && (
                <p lang="ja" className="mb-3 text-sm whitespace-pre-line text-muted">
                  {content.prompt}
                </p>
              )}
              <JlptBack content={content} />
            </>
          )}
        </div>
      </section>
    );
  },
);
ReviewCardView.displayName = 'ReviewCardView';
