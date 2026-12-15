import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_USER_ID, setActiveAuthenticatedUserId } from '../../src/services/sessionScope';
import { getLocalDateKey, sanitizeStudySchedule } from '../../src/services/notificationService';
import {
  DEFAULT_TIMEZONE,
  getStudyDay,
  getUserTimezone,
  isDue,
  listTimezones,
  saveTimezone,
} from '../../src/services/srs/studyDay';

function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, String(value)),
    removeItem: (key) => void data.delete(key),
    clear: () => data.clear(),
    key: (index) => [...data.keys()][index] ?? null,
    get length() {
      return data.size;
    },
  };
}

/** Giả múi giờ mà trình duyệt báo về. */
function browserTimezone(timeZone: string | undefined) {
  const real = Intl.DateTimeFormat.prototype.resolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (this: Intl.DateTimeFormat) {
    return { ...real.call(this), timeZone: timeZone as string };
  });
}

const at = (iso: string) => new Date(iso);

const USER = '00000000-0000-4000-8000-00000000000a';

beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
  setActiveAuthenticatedUserId(USER);
});
afterEach(() => {
  setActiveAuthenticatedUserId(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('getStudyDay: đổi ngày lúc 4:00 sáng', () => {
  it.each([
    ['Asia/Tokyo', '2027-03-10T03:59:00+09:00', '2027-03-09'],
    ['Asia/Tokyo', '2027-03-10T04:00:00+09:00', '2027-03-10'],
    ['Asia/Ho_Chi_Minh', '2027-03-10T03:59:00+07:00', '2027-03-09'],
    ['Asia/Ho_Chi_Minh', '2027-03-10T04:00:00+07:00', '2027-03-10'],
    ['Asia/Ho_Chi_Minh', '2027-01-01T00:00:00+07:00', '2026-12-31'],
    // New York vặn đồng hồ sang giờ mùa hè lúc 2:00 ngày 14/03/2027
    ['America/New_York', '2027-03-14T03:59:00-04:00', '2027-03-13'],
    ['America/New_York', '2027-03-14T04:00:00-04:00', '2027-03-14'],
    // và trở lại giờ thường lúc 2:00 ngày 07/11/2027
    ['America/New_York', '2027-11-07T03:59:00-05:00', '2027-11-06'],
    ['America/New_York', '2027-11-07T04:00:00-05:00', '2027-11-07'],
  ])('%s %s → %s', (tz, iso, day) => {
    expect(getStudyDay(at(iso), tz)).toBe(day);
  });

  it('múi giờ sai → dùng múi giờ mặc định', () => {
    const date = at('2027-03-10T04:00:00+07:00');
    expect(getStudyDay(date, 'Mars/Olympus')).toBe('2027-03-10');
    expect(getStudyDay(date, '')).toBe('2027-03-10');
  });

  it('giờ đổi ngày chỉnh được', () => {
    expect(getStudyDay(at('2027-03-10T00:00:00+07:00'), DEFAULT_TIMEZONE, 0)).toBe('2027-03-10');
  });
});

describe('isDue', () => {
  const now = at('2027-03-10T08:00:00+07:00');

  it.each([
    ['2027-03-01T08:00:00+07:00', true],
    ['2027-03-10T23:00:00+07:00', true],
    ['2027-03-11T03:59:00+07:00', true],
    ['2027-03-11T04:00:00+07:00', false],
  ])('hạn %s → %s', (due, expected) => {
    expect(isDue(at(due).toISOString(), now, 'Asia/Ho_Chi_Minh')).toBe(expected);
  });
});

it('isDue: hạn bị hỏng → chưa đến hạn, không báo lỗi', () => {
  expect(isDue('rác', at('2027-03-10T08:00:00+07:00'), 'Asia/Ho_Chi_Minh')).toBe(false);
  expect(isDue('', at('2027-03-10T08:00:00+07:00'), 'Asia/Ho_Chi_Minh')).toBe(false);
});

describe('getUserTimezone', () => {
  it('lấy theo trình duyệt khi chưa chọn', () => {
    browserTimezone('Asia/Tokyo');
    expect(getUserTimezone()).toBe('Asia/Tokyo');
  });

  it('lựa chọn đã lưu được ưu tiên, bỏ chọn thì về trình duyệt', () => {
    browserTimezone('Asia/Tokyo');
    saveTimezone('America/New_York');
    expect(getUserTimezone()).toBe('America/New_York');
    saveTimezone(null);
    expect(getUserTimezone()).toBe('Asia/Tokyo');
  });

  it.each(['Mars/Olympus', 'Etc/Unknown', '', undefined])('trình duyệt báo "%s" → mặc định', (value) => {
    browserTimezone(value);
    expect(getUserTimezone()).toBe(DEFAULT_TIMEZONE);
  });

  it('giá trị lưu bị hỏng hoặc bộ nhớ bị chặn thì vẫn chạy', () => {
    browserTimezone('Asia/Tokyo');
    localStorage.setItem(`nihongo_timezone_v1:${USER}`, 'rác');
    expect(getUserTimezone()).toBe('Asia/Tokyo');

    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    });
    expect(() => saveTimezone('Asia/Tokyo')).not.toThrow();
    expect(getUserTimezone()).toBe('Asia/Tokyo');
  });
});

describe('múi giờ đã chọn tách theo tài khoản', () => {
  it('dùng thử không đụng tới tài khoản thật, và nằm trong phần bị dọn khi dùng thử lại', () => {
    browserTimezone('Asia/Tokyo');
    saveTimezone('America/New_York');
    setActiveAuthenticatedUserId(DEMO_USER_ID);
    expect(getUserTimezone()).toBe('Asia/Tokyo');
    saveTimezone('Europe/London');
    expect(localStorage.key(1)).toContain(DEMO_USER_ID); // purgeDemoStorage xóa mọi khóa chứa id này

    setActiveAuthenticatedUserId(USER);
    expect(getUserTimezone()).toBe('America/New_York');
  });

  it('khách chưa đăng nhập không lưu gì', () => {
    setActiveAuthenticatedUserId(null);
    saveTimezone('America/New_York');
    expect(localStorage.length).toBe(0);
  });
});

describe('listTimezones', () => {
  it('bỏ giá trị rỗng hoặc sai', () => {
    const list = listTimezones('', 'Mars/Olympus');
    expect(list).not.toContain('');
    expect(list).not.toContain('Mars/Olympus');
  });

  it('có múi giờ đang dùng, không trùng', () => {
    const list = listTimezones('Asia/Ho_Chi_Minh');
    expect(list).toContain('Asia/Ho_Chi_Minh');
    expect(list).toContain('Asia/Tokyo');
    expect(new Set(list).size).toBe(list.length);
  });
});

describe('lịch học dùng múi giờ người dùng', () => {
  // 00:30 ngày 11 ở Tokyo, vẫn là 22:30 ngày 10 ở Việt Nam
  const moment = at('2027-03-10T15:30:00Z');

  it.each(['Asia/Saigon', 'Asia/Ho_Chi_Minh'])('người ở Việt Nam (%s) không đổi', (tz) => {
    browserTimezone(tz);
    expect(getLocalDateKey(moment)).toBe('2027-03-10');
  });

  it('người ở Nhật tính ngày theo giờ Nhật (khóa ngày của chuỗi vẫn đổi lúc 0:00)', () => {
    browserTimezone('Asia/Tokyo');
    expect(getLocalDateKey(moment)).toBe('2027-03-11');
  });

  it('múi giờ mặc định cũ trong lịch đã lưu không giữ chân người ở nước ngoài', () => {
    browserTimezone('Asia/Tokyo');
    const schedule = sanitizeStudySchedule({ timezone: DEFAULT_TIMEZONE, timeSlots: [] });
    expect(schedule.timezone).toBe('Asia/Tokyo');
    expect(sanitizeStudySchedule(null).timezone).toBe('Asia/Tokyo');
  });
});
