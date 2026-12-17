import { Button, Kbd } from '../ui';
import { cn } from '../../lib/cn';
import type { IntervalPreview, Rating } from '../../types/srs';

const RATINGS: ReadonlyArray<{ rating: Rating; label: string; tone: string }> = [
  { rating: 1, label: 'Quên', tone: 'border-danger-line bg-danger-soft text-danger-fg hover:border-danger' },
  { rating: 2, label: 'Khó', tone: 'border-warning-line bg-warning-soft text-warning-fg hover:border-warning-fg' },
  { rating: 3, label: 'Tốt', tone: 'border-primary/25 bg-primary-soft text-primary-fg hover:border-primary/60' },
  { rating: 4, label: 'Dễ', tone: 'border-success-line bg-success-soft text-success-fg hover:border-success-fg' },
];

interface RatingBarProps {
  flipped: boolean;
  /** Khoảng thời gian dự kiến của 4 nút; chỉ cần khi đã lật thẻ */
  intervals: IntervalPreview | null;
  disabled: boolean;
  onFlip: () => void;
  onRate: (rating: Rating) => void;
}

/** Dính đáy vùng nội dung: trên điện thoại nằm ngay trên thanh điều hướng, nên ngón cái với tới. */
export function RatingBar({ flipped, intervals, disabled, onFlip, onRate }: RatingBarProps) {
  return (
    // Dính đáy ở mọi khổ màn hình để thẻ dài (Kanji) vẫn thấy nút chấm. pr-6 / md:pr-14 chừa chỗ cho tay nắm
    // và nút hoa của widget hỗ trợ ghim ở mép phải, để không chạm nhầm nút "Dễ".
    <div className="sticky bottom-0 z-20 -mx-3 mt-4 border-t border-line bg-glass-header py-2 pr-6 pl-3 backdrop-blur-md sm:-mx-5 sm:pl-5 md:bottom-2 md:mx-0 md:mb-2 md:rounded-xl md:border md:py-2 md:pr-14 md:pl-3 lg:pr-3">
      {flipped && intervals ? (
        <div className="grid grid-cols-4 gap-2">
          {RATINGS.map(({ rating, label, tone }) => (
            <button
              key={rating}
              type="button"
              disabled={disabled}
              onClick={() => onRate(rating)}
              aria-label={`${label}, ôn lại sau ${intervals[rating]}, phím ${rating}`}
              className={cn(
                'relative flex min-h-14 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5 select-none',
                'transition-[background-color,border-color] duration-150 disabled:opacity-50',
                tone,
              )}
            >
              <Kbd className="absolute top-1 right-1 hidden md:inline-flex" aria-hidden>
                {rating}
              </Kbd>
              <span className="text-sm font-semibold">{label}</span>
              <span className="text-xs tabular-nums" aria-hidden>
                {intervals[rating]}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <Button fullWidth size="lg" className="min-h-14" onClick={onFlip} disabled={disabled}>
          Hiện đáp án
          <Kbd className="hidden border-on-primary/40 bg-transparent text-on-primary md:inline-flex" aria-hidden>
            Space
          </Kbd>
        </Button>
      )}
    </div>
  );
}
