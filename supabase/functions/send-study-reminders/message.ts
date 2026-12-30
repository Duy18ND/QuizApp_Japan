// Quyết định gửi nhắc học và nội dung thông báo (FR-70). Hàm thuần: không dùng API của Deno, nên test được bằng Vitest.

/** Ngày học đổi lúc 4:00 giờ địa phương, giống getStudyDay() trên app. */
export const DAY_START_MINUTES = 4 * 60;
/** Nhắc buổi tối (nếu người dùng bật) chỉ gửi trong khoảng này theo giờ địa phương. */
export const EVENING_START_MINUTES = 20 * 60;
export const EVENING_END_MINUTES = 22 * 60 + 30;
/** Người dùng không có khung giờ riêng: nhắc chính chỉ gửi trong ngần này phút kể từ giờ nhắc. */
export const MAIN_WINDOW_MINUTES = 180;
/** Cùng giới hạn với màn Phiên hôm nay: số thẻ ôn hiện trong một phiên. */
export const MAX_DUE_SHOWN = 100;

export interface LocalClock {
  /** 'YYYY-MM-DD' theo giờ địa phương */
  dateKey: string;
  /** Số phút kể từ 0:00 địa phương */
  totalMinutes: number;
}

/** 'YYYY-MM-DD' của ngày học. Trước 4:00 vẫn thuộc ngày hôm trước. */
export function studyDayOf({ dateKey, totalMinutes }: LocalClock): string {
  if (totalMinutes >= DAY_START_MINUTES) return dateKey;
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

export interface ReminderMessageInput {
  /** Thẻ đến hạn và quá hạn */
  dueCount: number;
  /** Bài mới của lộ trình đang chờ */
  newLessons: number;
  /** Số phút học mỗi ngày người dùng đặt */
  minutes: number;
  /** Nhắc buổi tối: nhấn vào việc còn dang dở */
  evening?: boolean;
}

export interface ReminderMessage {
  title: string;
  body: string;
}

const clampCount = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);

/** null khi không có việc gì để nhắc. */
export function buildReminderMessage(input: ReminderMessageInput): ReminderMessage | null {
  const due = Math.min(clampCount(input.dueCount), MAX_DUE_SHOWN);
  const lessons = clampCount(input.newLessons);
  if (due === 0 && lessons === 0) return null;

  const minutes = Math.min(120, Math.max(1, clampCount(input.minutes) || 10));
  const parts = [due > 0 ? `${due} thẻ ôn` : '', lessons > 0 ? `${lessons} bài mới` : ''].filter(Boolean);
  return {
    title: input.evening ? '🌙 Hôm nay bạn chưa học' : '⏰ Đến giờ học',
    body: `Hôm nay ${minutes} phút: ${parts.join(' + ')}`,
  };
}

export type SendVerdict = 'send' | 'already-sent' | 'studied' | 'nothing-to-do' | 'outside-window' | 'too-soon';

/** Nhắc tối không gửi sát sau một thông báo khác. */
export const EVENING_MIN_GAP_MINUTES = 120;

export interface ShouldSendInput {
  studyDay: string;
  /** Ngày học của lần nhắc chính gần nhất đã gửi */
  lastSentStudyDay: string | null;
  /** Đã có lượt ôn, luyện hoặc hoàn thành bài trong ngày học này */
  studiedToday: boolean;
  dueCount: number;
  newLessons: number;
  /** Số phút đã qua kể từ giờ nhắc; null nếu giờ nhắc do khung giờ riêng quyết định (đã giới hạn ở nơi khác) */
  minutesSinceStart?: number | null;
}

/** Nhắc chính: tối đa 1 lần mỗi ngày học, không gửi khi đã học hoặc không có việc. */
export function shouldSendNow(input: ShouldSendInput): SendVerdict {
  if (input.lastSentStudyDay === input.studyDay) return 'already-sent';
  if (input.studiedToday) return 'studied';
  if (input.minutesSinceStart != null && (input.minutesSinceStart < 0 || input.minutesSinceStart >= MAIN_WINDOW_MINUTES)) {
    return 'outside-window';
  }
  if (buildReminderMessage({ dueCount: input.dueCount, newLessons: input.newLessons, minutes: 10 }) === null) {
    return 'nothing-to-do';
  }
  return 'send';
}

export interface ShouldSendEveningInput extends Omit<ShouldSendInput, 'lastSentStudyDay' | 'minutesSinceStart'> {
  eveningEnabled: boolean;
  /** Ngày học của lần nhắc tối gần nhất đã gửi */
  eveningSentStudyDay: string | null;
  localMinutes: number;
  /** Số phút kể từ thông báo gần nhất (bất kỳ loại nào); null nếu chưa từng gửi */
  minutesSinceLastNotified: number | null;
}

/** Nhắc buổi tối: thêm 1 lần nếu người dùng bật, tới tối vẫn chưa học. */
export function shouldSendEvening(input: ShouldSendEveningInput): SendVerdict | 'disabled' {
  if (!input.eveningEnabled) return 'disabled';
  if (input.localMinutes < EVENING_START_MINUTES || input.localMinutes >= EVENING_END_MINUTES) return 'outside-window';
  if (input.eveningSentStudyDay === input.studyDay) return 'already-sent';
  if (input.studiedToday) return 'studied';
  if (input.minutesSinceLastNotified !== null && input.minutesSinceLastNotified < EVENING_MIN_GAP_MINUTES) return 'too-soon';
  if (buildReminderMessage({ dueCount: input.dueCount, newLessons: input.newLessons, minutes: 10 }) === null) {
    return 'nothing-to-do';
  }
  return 'send';
}

const FALLBACK_TIMEZONE = 'Asia/Ho_Chi_Minh';

/**
 * Chỉ nhận tên IANA mà cả Intl lẫn Postgres hiểu ('Asia/Tokyo', 'UTC'). Cột timezone do người dùng tự ghi được,
 * nên một giá trị sai không được làm hỏng cả lượt quét.
 */
export function isValidTimezone(value: string | null | undefined): value is string {
  if (!value || value.length > 64 || !/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Múi giờ người dùng tự chọn thắng; còn lại dùng múi giờ máy báo lên (đúng cả khi đi xa). Giá trị sai bị bỏ qua. */
export function pickTimezone(chosen: boolean | null | undefined, savedZone: string | null | undefined, deviceZone: string | null | undefined): string {
  const saved = savedZone?.trim();
  const device = deviceZone?.trim();
  const ordered = chosen ? [saved, device] : [device, saved];
  return ordered.find(isValidTimezone) ?? FALLBACK_TIMEZONE;
}

/** Một dòng tutor_nudges chưa gửi Push (FR-76). */
export interface PendingTutorNudge {
  id: number;
  learner_id: string;
  code: string;
  study_day: string;
  created_at: string;
}

/**
 * Lọc nhắc của gia sư cần gửi Push (FR-76): bỏ nhắc quá hạn, bỏ học viên đã tắt nhắc (`allow_tutor_nudges = false`),
 * và gộp tối đa 1 thông báo cho mỗi học viên trong cùng lượt quét.
 */
export function selectNudgesToPush(
  nudges: readonly PendingTutorNudge[],
  allowedMemberKeys: ReadonlySet<string>,
  nowMs: number,
  maxAgeMs: number,
): Map<string, PendingTutorNudge> {
  const learners = new Map<string, PendingTutorNudge>();
  for (const nudge of nudges) {
    if (!allowedMemberKeys.has(`${nudge.code}:${nudge.learner_id}`)) continue;
    const createdMs = Date.parse(nudge.created_at);
    if (!Number.isFinite(createdMs) || nowMs - createdMs > maxAgeMs) continue;
    if (!learners.has(nudge.learner_id)) learners.set(nudge.learner_id, nudge);
  }
  return learners;
}
