/**
 * Hợp đồng của hệ thống ôn tập ngắt quãng (FR-64 – FR-68). Chỉ có kiểu, không có logic.
 *
 * Ba nguyên tắc, mọi phần cài đặt phải giữ:
 * 1. Lịch sử ôn (SrsReviewLog) là dữ liệu gốc: chỉ thêm, không sửa, không xóa từng dòng.
 * 2. Lịch của thẻ (SrsSchedule) luôn dựng lại được từ lịch sử ôn. Lệch nhau thì tin lịch sử.
 * 3. Nguồn nạp và ngày thêm thẻ KHÔNG nằm trong lịch sử ôn, nên lưu riêng ở SrsCardState.
 *
 * Mọi mốc thời gian là chuỗi từ Date.toISOString() (UTC, có "Z"), nên so sánh chuỗi là so sánh thời gian.
 */

export type IsoDateTime = string;

/** 'YYYY-MM-DD' theo múi giờ người dùng, đổi ngày lúc SrsSettings.dayStartHour. */
export type StudyDay = string;

// ---------------------------------------------------------------- Khóa thẻ

export type CardType = 'vocab' | 'kanji' | 'grammar' | 'jlpt';

export interface CardKey {
  cardType: CardType;
  /**
   * vocab: String(wordId) · kanji: kanjiId · grammar: grammarId (mẫu ngữ pháp, không phải câu hỏi)
   * · jlpt: id câu hỏi. Tối đa 128 ký tự (giới hạn của cột item_id).
   */
  itemId: string;
}

/** '<cardType>:<itemId>'. itemId có thể chứa ':', nên khi đọc chỉ cắt ở dấu ':' đầu tiên. */
export type CardKeyString = `${CardType}:${string}`;
export type CardKeyToString = (key: CardKey) => CardKeyString;
/** Trả null nếu chuỗi không hợp lệ. */
export type ParseCardKey = (value: string) => CardKey | null;

// ---------------------------------------------------------------- Thẻ và lịch sử ôn

/** Vì sao thẻ có mặt trong kho. Là thuộc tính của thẻ, không phải loại thẻ. */
export type EnrollmentSource = 'roadmap' | 'star' | 'mistake' | 'demo';

/** 1 Quên · 2 Khó · 3 Tốt · 4 Dễ */
export type Rating = 1 | 2 | 3 | 4;

export type CardPhase = 'new' | 'learning' | 'review' | 'relearning';

/** Phần của thẻ tính được hoàn toàn từ lịch sử ôn. */
export interface SrsSchedule {
  state: CardPhase;
  stability: number;
  difficulty: number;
  /** Bước đang học dở khi state là learning / relearning. Thiếu số này thì lịch tính tiếp sẽ sai. */
  learningStep: number;
  /** Khoảng cách tới lần ôn kế, tính bằng ngày. 0 khi còn ôn lại trong ngày. */
  scheduledDays: number;
  reps: number;
  lapses: number;
  due: IsoDateTime;
  /** Lần ôn đầu tiên: dùng để đếm số thẻ mới đã mở hôm nay. null khi thẻ còn mới. */
  firstReview: IsoDateTime | null;
  lastReview: IsoDateTime | null;
}

export interface SrsCardState extends SrsSchedule {
  key: CardKey;
  /** Không trùng, ít nhất 1 nguồn. */
  sources: EnrollmentSource[];
  addedAt: IsoDateTime;
}

export interface SrsReviewLog {
  /** UUID tạo ở client, dùng để chống trùng khi gửi lại hoặc gộp giữa các máy. */
  id: string;
  cardType: CardType;
  itemId: string;
  rating: Rating;
  reviewedAt: IsoDateTime;
  /** Thời gian trả lời, 0 – 600000. null khi không đo được. */
  durationMs: number | null;
  /** null = chưa lên cloud. Là trường duy nhất được đổi sau khi ghi. */
  syncedAt: IsoDateTime | null;
}

// ---------------------------------------------------------------- Cài đặt

export type NewPerDay = 10 | 20 | 30;
export type MaxReviewsPerDay = 50 | 100 | 150;

export interface SrsSettings {
  /** Mặc định 10 */
  newPerDay: NewPerDay;
  /** Mặc định 100. Số thẻ quá hạn vượt mức này thì tạm dừng thẻ mới. */
  maxReviewsPerDay: MaxReviewsPerDay;
  /** Tên IANA, ví dụ 'Asia/Ho_Chi_Minh' */
  timezone: string;
  dayStartHour: 4;
}

// ---------------------------------------------------------------- Tính lịch

/** Nhãn ngắn trên 4 nút chấm, ví dụ '10p', '1 ngày', '2 tháng'. */
export type IntervalPreview = Record<Rating, string>;

export interface SrsEngine {
  /** Thẻ chưa ôn lần nào: state 'new', due = now. */
  createCard(key: CardKey, sources: EnrollmentSource[], now: Date): SrsCardState;

  /** Không sửa `card`. Log trả về có id mới và syncedAt = null. */
  schedule(
    card: SrsCardState,
    rating: Rating,
    now: Date,
    durationMs?: number | null,
  ): { card: SrsCardState; log: SrsReviewLog };

  previewIntervals(card: SrsCardState, now: Date): IntervalPreview;

  /**
   * Dựng lại lịch của một thẻ. Bỏ qua log của thẻ khác và log trùng id, sắp theo reviewedAt rồi id,
   * nên thứ tự đầu vào không ảnh hưởng kết quả và máy nào cũng ra như nhau.
   * Trả null khi thẻ chưa có log nào.
   */
  replay(key: CardKey, logs: readonly SrsReviewLog[]): SrsSchedule | null;
}

// ---------------------------------------------------------------- Kho dữ liệu

export interface LogFilter {
  /** Chỉ lấy log có reviewedAt >= since */
  since?: IsoDateTime;
  key?: CardKey;
}

/**
 * Kho của MỘT tài khoản (hoặc một phiên dùng thử). Đổi tài khoản thì mở kho khác, không dùng chung.
 * Bất đồng bộ vì lịch sử ôn lớn dần theo năm, vượt sức chứa của localStorage.
 */
export interface SrsStore {
  getCard(key: CardKey): Promise<SrsCardState | null>;
  listCards(): Promise<SrsCardState[]>;
  /** Thêm hoặc gộp thẻ theo khóa: bản có `lastReview` muộn hơn thắng, `sources` gộp lại, giữ `addedAt` sớm nhất. */
  putCards(cards: readonly SrsCardState[]): Promise<void>;

  /** Chỉ thêm; log trùng id bị bỏ qua. Trả số log thật sự được thêm. */
  appendLogs(logs: readonly SrsReviewLog[]): Promise<number>;
  listLogs(filter?: LogFilter): Promise<SrsReviewLog[]>;
  unsyncedLogs(limit?: number): Promise<SrsReviewLog[]>;
  markSynced(ids: readonly string[], syncedAt: IsoDateTime): Promise<void>;
}

// ---------------------------------------------------------------- Phiên học trong ngày

/** Thứ tự học: relearn → overdue → dueToday → fresh. Đã áp giới hạn của SrsSettings. */
export interface DailyQueue {
  day: StudyDay;
  /** Đang học dở: learning và relearning */
  relearn: SrsCardState[];
  /** Đến hạn từ ngày học trước, quá hạn lâu nhất đứng đầu */
  overdue: SrsCardState[];
  dueToday: SrsCardState[];
  fresh: SrsCardState[];
  /** true khi ngừng đưa thẻ mới vì số thẻ quá hạn vượt maxReviewsPerDay */
  newPaused: boolean;
}

/** Bài mới tiếp theo của lộ trình. */
export interface NextLesson {
  title: string;
  /** Đường dẫn trong app, ví dụ '/roadmap/stage/3/study' */
  path: string;
  minutes: number;
}

export interface TodaySessionPlan {
  /** relearn + overdue + dueToday */
  reviewCount: number;
  newCount: number;
  nextLesson: NextLesson | null;
  estimatedMinutes: number;
  /** Phiên đang chờ học trong ngày ("Phiên 1/3"); null khi ngày chỉ có một phiên hoặc đã học đủ. */
  session: { current: number; total: number } | null;
}
