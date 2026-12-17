/**
 * Múi giờ và "ngày học" của người dùng (FR-65). Chỉ dùng Intl.
 *
 * Ngày học đổi lúc 4:00 sáng: học lúc 1 giờ đêm vẫn tính cho ngày hôm trước.
 */
import type { IsoDateTime, StudyDay } from '../../types/srs';
import { getActiveAuthenticatedUserId } from '../sessionScope';

/** Chỉ dùng khi trình duyệt không cho biết múi giờ. */
export const DEFAULT_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const DAY_START_HOUR = 4;

/** Kèm id người dùng: hai tài khoản trên một máy không lẫn nhau, và dữ liệu dùng thử được dọn cùng phiên dùng thử. */
const storageKey = (userId: string) => `nihongo_timezone_v1:${userId}`;

// Tạo Intl.DateTimeFormat khá chậm, còn hàng đợi ôn phải tính ngày cho hàng nghìn thẻ.
const formatters = new Map<string, Intl.DateTimeFormat>();

/** null khi tên múi giờ không hợp lệ. */
function formatterFor(timeZone: string): Intl.DateTimeFormat | null {
  if (!timeZone) return null;
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hourCycle: 'h23',
      });
    } catch {
      return null;
    }
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Múi giờ người dùng tự chọn trên máy này; null = đi theo trình duyệt. */
export function getSavedTimezone(userId = getActiveAuthenticatedUserId()): string | null {
  if (!userId) return null;
  try {
    const saved = localStorage.getItem(storageKey(userId));
    return saved && formatterFor(saved) ? saved : null;
  } catch {
    return null;
  }
}

/** Truyền null để quay về múi giờ của trình duyệt. Khách chưa đăng nhập thì không lưu. */
export function saveTimezone(timeZone: string | null, userId = getActiveAuthenticatedUserId()): void {
  if (!userId) return;
  try {
    if (timeZone && formatterFor(timeZone)) localStorage.setItem(storageKey(userId), timeZone);
    else localStorage.removeItem(storageKey(userId));
  } catch {
    // Bộ nhớ bị chặn: dùng múi giờ của trình duyệt
  }
}

export function getBrowserTimezone(): string {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return formatterFor(timeZone) ? timeZone : DEFAULT_TIMEZONE;
}

/** Lựa chọn đã lưu → múi giờ trình duyệt → mặc định. */
export function getUserTimezone(): string {
  return getSavedTimezone() ?? getBrowserTimezone();
}

/** Danh sách cho ô chọn. `include`: các múi phải có mặt (trình duyệt cũ, hoặc tên cũ như Asia/Saigon). */
export function listTimezones(...include: string[]): string[] {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [DEFAULT_TIMEZONE, 'Asia/Tokyo'];
  return [...new Set([...all, ...include.filter(formatterFor)])].sort();
}

/**
 * Ngày học 'YYYY-MM-DD' của một thời điểm. Tính theo giờ trên đồng hồ treo tường nên đúng cả ngày
 * đổi giờ mùa hè. `date` phải hợp lệ, nếu không sẽ báo RangeError. Tương đương SQL:
 *
 *     ((ts at time zone tz) - interval '4 hours')::date
 */
export function getStudyDay(date: Date, timeZone: string, dayStartHour = DAY_START_HOUR): StudyDay {
  const formatter = formatterFor(timeZone) ?? formatterFor(DEFAULT_TIMEZONE)!;
  const part: Record<string, number> = {};
  for (const { type, value } of formatter.formatToParts(date)) part[type] = Number(value);
  const day = part.hour < dayStartHour ? part.day - 1 : part.day;
  return new Date(Date.UTC(part.year, part.month - 1, day)).toISOString().slice(0, 10);
}

/** Đến hạn khi ngày học của hạn không muộn hơn ngày học hiện tại. Hạn bị hỏng → false, để một thẻ lỗi không làm sập cả hàng đợi. */
export function isDue(dueISO: IsoDateTime, now: Date, timeZone: string): boolean {
  const due = new Date(dueISO);
  if (Number.isNaN(due.getTime())) return false;
  return getStudyDay(due, timeZone) <= getStudyDay(now, timeZone);
}
