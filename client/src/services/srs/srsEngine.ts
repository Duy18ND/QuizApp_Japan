import {
  createEmptyCard,
  fsrs,
  GenSeedStrategyWithCardId,
  State,
  StrategyMode,
  type Card,
  type Grade,
} from 'ts-fsrs';
import type {
  CardKey,
  CardKeyToString,
  CardPhase,
  CardType,
  ParseCardKey,
  Rating,
  SrsCardState,
  SrsEngine,
  SrsReviewLog,
  SrsSchedule,
} from '../../types/srs';

const DESIRED_RETENTION = 0.9;
const MAX_DURATION_MS = 600_000;
const MINUTE_MS = 60_000;

const CARD_TYPES: readonly string[] = ['vocab', 'kanji', 'grammar', 'jlpt'] satisfies CardType[];
const MAX_ITEM_ID_LENGTH = 128;

export const cardKeyToString: CardKeyToString = ({ cardType, itemId }) => `${cardType}:${itemId}`;

export const parseCardKey: ParseCardKey = (value) => {
  const colon = value.indexOf(':');
  const cardType = value.slice(0, Math.max(0, colon));
  const itemId = value.slice(colon + 1);
  if (!CARD_TYPES.includes(cardType) || !itemId || itemId.length > MAX_ITEM_ID_LENGTH) return null;
  return { cardType: cardType as CardType, itemId };
};

// ---------------------------------------------------------------- Đổi kiểu với ts-fsrs (chỉ ở đây)

/** seedId: ts-fsrs dùng để chọn độ lệch ngẫu nhiên (fuzz) riêng cho từng thẻ. */
type LibCard = Card & { seedId: string };

const PHASE_OF: Record<State, CardPhase> = {
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
};

const STATE_OF: Record<CardPhase, State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
};

function toLib(key: CardKey, schedule: SrsSchedule): LibCard {
  return {
    seedId: `${cardKeyToString(key)}#`,
    state: STATE_OF[schedule.state],
    stability: schedule.stability,
    difficulty: schedule.difficulty,
    learning_steps: schedule.learningStep,
    scheduled_days: schedule.scheduledDays,
    reps: schedule.reps,
    lapses: schedule.lapses,
    due: new Date(schedule.due),
    last_review: schedule.lastReview ? new Date(schedule.lastReview) : undefined,
    // Thư viện tự tính lại từ last_review, và sẽ bỏ trường này ở bản 6.
    elapsed_days: 0,
  };
}

function fromLib(card: Card, firstReview: string | null): SrsSchedule {
  return {
    state: PHASE_OF[card.state],
    stability: card.stability,
    difficulty: card.difficulty,
    learningStep: card.learning_steps,
    scheduledDays: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    due: card.due.toISOString(),
    firstReview,
    lastReview: card.last_review ? card.last_review.toISOString() : null,
  };
}

// ---------------------------------------------------------------- Hàm phụ

/**
 * Lần ôn sau luôn phải muộn hơn lần trước. Đồng hồ máy chạy lùi sẽ làm ts-fsrs báo lỗi,
 * còn replay (sắp theo reviewedAt) thì ra lịch khác.
 */
function reviewTime(schedule: SrsSchedule, now: Date): Date {
  if (!schedule.lastReview) return now;
  return new Date(Math.max(now.getTime(), Date.parse(schedule.lastReview) + 1));
}

/** crypto.randomUUID chỉ có trên https và localhost; mở app qua IP trong mạng LAN thì không có. */
function newLogId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

function cleanDuration(durationMs: number | null | undefined): number | null {
  if (durationMs == null || !Number.isFinite(durationMs)) return null;
  return Math.min(MAX_DURATION_MS, Math.max(0, Math.round(durationMs)));
}

const oneDecimal = (value: number) => String(Math.round(value * 10) / 10).replace('.', ',');

function intervalLabel(card: Card, from: Date): string {
  const days = card.scheduled_days;
  if (days === 0) return `${Math.round((card.due.getTime() - from.getTime()) / MINUTE_MS)}p`;
  if (days < 30) return `${days} ngày`;
  // Từ 360 ngày gọi là năm, để không hiện "12,1 tháng"
  if (days < 360) return `${oneDecimal(days / 30)} tháng`;
  return `${oneDecimal(days / 365)} năm`;
}

// ---------------------------------------------------------------- Bộ máy

export interface SrsEngineOptions {
  /**
   * Xê dịch nhẹ các khoảng cách từ 3 ngày trở lên để thẻ học cùng lúc không dồn vào một ngày.
   * Độ lệch tính từ khóa thẻ và số lần ôn, không theo giờ bấm: nhãn trên nút khớp với lịch nhận được,
   * và replay ở máy nào cũng ra như nhau.
   */
  enableFuzz?: boolean;
}

export function createSrsEngine({ enableFuzz = true }: SrsEngineOptions = {}): SrsEngine {
  const scheduler = fsrs({ request_retention: DESIRED_RETENTION, enable_fuzz: enableFuzz }).useStrategy(
    StrategyMode.SEED,
    GenSeedStrategyWithCardId('seedId'),
  );

  const newSchedule = (now: Date): SrsSchedule => fromLib(createEmptyCard(now), null);

  const advance = (key: CardKey, schedule: SrsSchedule, rating: Rating, at: Date): SrsSchedule =>
    fromLib(
      scheduler.next(toLib(key, schedule), at, rating as Grade).card,
      schedule.firstReview ?? at.toISOString(),
    );

  return {
    createCard(key, sources, now) {
      return { key: { ...key }, sources: [...new Set(sources)], addedAt: now.toISOString(), ...newSchedule(now) };
    },

    schedule(card, rating, now, durationMs) {
      const at = reviewTime(card, now);
      const next: SrsCardState = { ...card, ...advance(card.key, card, rating, at) };
      const log: SrsReviewLog = {
        id: newLogId(),
        cardType: card.key.cardType,
        itemId: card.key.itemId,
        rating,
        reviewedAt: at.toISOString(),
        durationMs: cleanDuration(durationMs),
        syncedAt: null,
      };
      return { card: next, log };
    },

    previewIntervals(card, now) {
      const at = reviewTime(card, now);
      const preview = scheduler.repeat(toLib(card.key, card), at);
      const label = (rating: Rating) => intervalLabel(preview[rating as Grade].card, at);
      return { 1: label(1), 2: label(2), 3: label(3), 4: label(4) };
    },

    replay(key, logs) {
      const unique = new Map<string, SrsReviewLog>();
      for (const log of logs) {
        if (log.cardType === key.cardType && log.itemId === key.itemId) unique.set(log.id, log);
      }
      if (unique.size === 0) return null;

      // So id bằng `<`, không dùng localeCompare: thứ tự phải như nhau ở mọi ngôn ngữ máy.
      const ordered = [...unique.values()].sort(
        (a, b) => Date.parse(a.reviewedAt) - Date.parse(b.reviewedAt) || (a.id < b.id ? -1 : 1),
      );
      return ordered.reduce(
        (schedule, log) => advance(key, schedule, log.rating, new Date(log.reviewedAt)),
        newSchedule(new Date(ordered[0].reviewedAt)),
      );
    },
  };
}

export const srsEngine = createSrsEngine();
