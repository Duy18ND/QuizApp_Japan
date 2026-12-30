import { describe, expect, it } from 'vitest';
import {
  EVENING_END_MINUTES,
  EVENING_MIN_GAP_MINUTES,
  EVENING_START_MINUTES,
  MAIN_WINDOW_MINUTES,
  buildReminderMessage,
  isValidTimezone,
  pickTimezone,
  selectNudgesToPush,
  shouldSendEvening,
  shouldSendNow,
  studyDayOf,
  type PendingTutorNudge,
  type ShouldSendEveningInput,
  type ShouldSendInput,
} from '../../../supabase/functions/send-study-reminders/message.ts';

describe('buildReminderMessage', () => {
  it('có thẻ ôn và bài mới', () => {
    expect(buildReminderMessage({ dueCount: 8, newLessons: 1, minutes: 10 })).toEqual({
      title: '⏰ Đến giờ học',
      body: 'Hôm nay 10 phút: 8 thẻ ôn + 1 bài mới',
    });
  });

  it('không có thẻ ôn thì nhắc bài mới', () => {
    expect(buildReminderMessage({ dueCount: 0, newLessons: 1, minutes: 15 })?.body).toBe('Hôm nay 15 phút: 1 bài mới');
  });

  it('chỉ có thẻ ôn', () => {
    expect(buildReminderMessage({ dueCount: 12, newLessons: 0, minutes: 10 })?.body).toBe('Hôm nay 10 phút: 12 thẻ ôn');
  });

  it('không có việc gì thì không có thông báo', () => {
    expect(buildReminderMessage({ dueCount: 0, newLessons: 0, minutes: 10 })).toBeNull();
  });

  it('nhắc tối đổi tiêu đề, giữ nội dung', () => {
    expect(buildReminderMessage({ dueCount: 3, newLessons: 0, minutes: 10, evening: true })).toEqual({
      title: '🌙 Hôm nay bạn chưa học',
      body: 'Hôm nay 10 phút: 3 thẻ ôn',
    });
  });

  it('số thẻ lớn bị cắt ở 100 như màn Phiên hôm nay', () => {
    expect(buildReminderMessage({ dueCount: 540, newLessons: 0, minutes: 10 })?.body).toBe('Hôm nay 10 phút: 100 thẻ ôn');
  });

  it.each([
    [0, 10],
    [-5, 10],
    [Number.NaN, 10],
    [500, 120],
    [7.9, 7],
  ])('số phút %s hiện thành %s', (minutes, shown) => {
    expect(buildReminderMessage({ dueCount: 1, newLessons: 0, minutes })?.body).toContain(`Hôm nay ${shown} phút`);
  });

  it('số đếm âm hoặc không phải số coi như 0', () => {
    expect(buildReminderMessage({ dueCount: -3, newLessons: Number.NaN, minutes: 10 })).toBeNull();
  });
});

describe('studyDayOf', () => {
  it('từ 4:00 là ngày hôm nay', () => {
    expect(studyDayOf({ dateKey: '2026-12-15', totalMinutes: 4 * 60 })).toBe('2026-12-15');
    expect(studyDayOf({ dateKey: '2026-12-15', totalMinutes: 23 * 60 + 59 })).toBe('2026-12-15');
  });

  it('trước 4:00 còn thuộc ngày hôm trước', () => {
    expect(studyDayOf({ dateKey: '2026-12-15', totalMinutes: 3 * 60 + 59 })).toBe('2026-12-14');
    expect(studyDayOf({ dateKey: '2026-12-15', totalMinutes: 0 })).toBe('2026-12-14');
  });

  it('qua đầu tháng, đầu năm và ngày 29/2', () => {
    expect(studyDayOf({ dateKey: '2027-01-01', totalMinutes: 60 })).toBe('2026-12-31');
    expect(studyDayOf({ dateKey: '2026-03-01', totalMinutes: 60 })).toBe('2026-02-28');
    expect(studyDayOf({ dateKey: '2028-03-01', totalMinutes: 60 })).toBe('2028-02-29');
  });
});

describe('shouldSendNow', () => {
  const base: ShouldSendInput = {
    studyDay: '2026-12-15',
    lastSentStudyDay: '2026-12-14',
    studiedToday: false,
    dueCount: 8,
    newLessons: 1,
  };

  it('gửi khi có việc, chưa học, hôm nay chưa gửi', () => {
    expect(shouldSendNow(base)).toBe('send');
    expect(shouldSendNow({ ...base, lastSentStudyDay: null })).toBe('send');
  });

  it('hôm nay đã gửi thì không gửi nữa', () => {
    expect(shouldSendNow({ ...base, lastSentStudyDay: '2026-12-15' })).toBe('already-sent');
  });

  it('đã học hôm nay thì không gửi, dù còn thẻ đến hạn', () => {
    expect(shouldSendNow({ ...base, studiedToday: true })).toBe('studied');
  });

  it('không có thẻ và không có bài mới thì không gửi', () => {
    expect(shouldSendNow({ ...base, dueCount: 0, newLessons: 0 })).toBe('nothing-to-do');
  });

  it('chỉ có bài mới, hoặc chỉ có thẻ ôn, vẫn gửi', () => {
    expect(shouldSendNow({ ...base, dueCount: 0 })).toBe('send');
    expect(shouldSendNow({ ...base, newLessons: 0 })).toBe('send');
  });

  it('lý do "đã gửi" thắng "đã học"', () => {
    expect(shouldSendNow({ ...base, lastSentStudyDay: '2026-12-15', studiedToday: true })).toBe('already-sent');
  });

  describe('khung giờ nhắc chính', () => {
    it.each([
      [0, 'send'],
      [MAIN_WINDOW_MINUTES - 1, 'send'],
      [MAIN_WINDOW_MINUTES, 'outside-window'],
      [-1, 'outside-window'],
    ])('đã qua %s phút kể từ giờ nhắc → %s', (minutesSinceStart, verdict) => {
      expect(shouldSendNow({ ...base, minutesSinceStart })).toBe(verdict);
    });

    it('không có mốc giờ (khung giờ riêng) thì không giới hạn ở đây', () => {
      expect(shouldSendNow({ ...base, minutesSinceStart: null })).toBe('send');
    });
  });
});

describe('shouldSendEvening', () => {
  const base: ShouldSendEveningInput = {
    studyDay: '2026-12-15',
    studiedToday: false,
    dueCount: 5,
    newLessons: 1,
    eveningEnabled: true,
    eveningSentStudyDay: '2026-12-14',
    localMinutes: 20 * 60 + 30,
    minutesSinceLastNotified: null,
  };

  it('gửi khi bật, đang trong khung tối, chưa học, chưa gửi nhắc tối hôm nay', () => {
    expect(shouldSendEvening(base)).toBe('send');
  });

  it('người dùng tắt thì không bao giờ gửi', () => {
    expect(shouldSendEvening({ ...base, eveningEnabled: false })).toBe('disabled');
  });

  it.each([
    [EVENING_START_MINUTES - 1, 'outside-window'],
    [EVENING_START_MINUTES, 'send'],
    [EVENING_END_MINUTES - 1, 'send'],
    [EVENING_END_MINUTES, 'outside-window'],
    [2 * 60, 'outside-window'],
  ])('lúc %s phút trong ngày → %s', (localMinutes, verdict) => {
    expect(shouldSendEvening({ ...base, localMinutes })).toBe(verdict);
  });

  it('hôm nay đã nhắc tối thì không gửi nữa', () => {
    expect(shouldSendEvening({ ...base, eveningSentStudyDay: '2026-12-15' })).toBe('already-sent');
  });

  it('đã học thì không nhắc tối', () => {
    expect(shouldSendEvening({ ...base, studiedToday: true })).toBe('studied');
  });

  it('không có việc thì không nhắc tối', () => {
    expect(shouldSendEvening({ ...base, dueCount: 0, newLessons: 0 })).toBe('nothing-to-do');
  });

  it('không gửi sát sau thông báo khác, gửi khi đã đủ giãn cách', () => {
    expect(shouldSendEvening({ ...base, minutesSinceLastNotified: EVENING_MIN_GAP_MINUTES - 1 })).toBe('too-soon');
    expect(shouldSendEvening({ ...base, minutesSinceLastNotified: EVENING_MIN_GAP_MINUTES })).toBe('send');
  });
});

describe('pickTimezone', () => {
  it('múi giờ người dùng tự chọn thắng múi giờ của máy', () => {
    expect(pickTimezone(true, 'Asia/Tokyo', 'America/New_York')).toBe('Asia/Tokyo');
  });

  it('chưa tự chọn thì theo máy (bản cũ ghi Asia/Ho_Chi_Minh cho mọi người)', () => {
    expect(pickTimezone(false, 'Asia/Ho_Chi_Minh', 'America/New_York')).toBe('America/New_York');
    expect(pickTimezone(null, 'Asia/Ho_Chi_Minh', 'Europe/Paris')).toBe('Europe/Paris');
  });

  it.each(['x', 'Not/AZone', '+07:00', '', 'Asia/Tokyo; drop table', 'Z'.repeat(80), '../../etc'])(
    'giá trị sai %j bị bỏ qua, không làm hỏng lượt quét',
    (bad) => {
      expect(isValidTimezone(bad)).toBe(false);
      expect(pickTimezone(true, bad, 'Asia/Seoul')).toBe('Asia/Seoul');
      expect(pickTimezone(false, 'Asia/Tokyo', bad)).toBe('Asia/Tokyo');
      expect(pickTimezone(true, bad, bad)).toBe('Asia/Ho_Chi_Minh');
    },
  );

  it('nhận tên IANA hợp lệ', () => {
    for (const zone of ['UTC', 'Asia/Tokyo', 'America/Argentina/Buenos_Aires', 'Etc/GMT+7']) {
      expect(isValidTimezone(zone)).toBe(true);
    }
  });

  it('thiếu thông tin thì rơi về giá trị còn lại, cuối cùng là giờ Việt Nam', () => {
    expect(pickTimezone(true, '', 'Asia/Seoul')).toBe('Asia/Seoul');
    expect(pickTimezone(false, 'Asia/Tokyo', '')).toBe('Asia/Tokyo');
    expect(pickTimezone(undefined, undefined, undefined)).toBe('Asia/Ho_Chi_Minh');
  });
});

describe('selectNudgesToPush', () => {
  const MAX_AGE_MS = 12 * 60 * 60 * 1000;
  const nowMs = Date.parse('2026-12-17T12:00:00.000Z');
  const makeNudge = (overrides: Partial<PendingTutorNudge> = {}): PendingTutorNudge => ({
    id: 1,
    learner_id: 'learner-1',
    code: 'K7QM3XPA',
    study_day: '2026-12-17',
    created_at: '2026-12-17T11:50:00.000Z',
    ...overrides,
  });

  it('gửi tối đa 1 thông báo mỗi học viên khi có nhiều gia sư nhắc cùng lượt', () => {
    const allowed = new Set(['K7QM3XPA:learner-1', 'N8RV4YWB:learner-1', 'K7QM3XPA:learner-2']);
    const picked = selectNudgesToPush(
      [
        makeNudge({ id: 1, code: 'K7QM3XPA', learner_id: 'learner-1' }),
        makeNudge({ id: 2, code: 'N8RV4YWB', learner_id: 'learner-1' }),
        makeNudge({ id: 3, code: 'K7QM3XPA', learner_id: 'learner-2' }),
      ],
      allowed,
      nowMs,
      MAX_AGE_MS,
    );
    expect([...picked.keys()]).toEqual(['learner-1', 'learner-2']);
    expect(picked.get('learner-1')?.id).toBe(1);
  });

  it('bỏ nhắc của học viên đã tắt nhận nhắc sau khi gia sư bấm', () => {
    const allowed = new Set(['N8RV4YWB:learner-1']);
    const picked = selectNudgesToPush(
      [
        makeNudge({ id: 1, code: 'K7QM3XPA', learner_id: 'learner-1' }),
        makeNudge({ id: 2, code: 'N8RV4YWB', learner_id: 'learner-1' }),
      ],
      allowed,
      nowMs,
      MAX_AGE_MS,
    );
    expect(picked.size).toBe(1);
    expect(picked.get('learner-1')?.id).toBe(2);
  });

  it('bỏ nhắc quá hạn 12 giờ hoặc có created_at không hợp lệ', () => {
    const allowed = new Set(['K7QM3XPA:learner-1', 'K7QM3XPA:learner-2', 'K7QM3XPA:learner-3']);
    const picked = selectNudgesToPush(
      [
        makeNudge({ id: 1, learner_id: 'learner-1', created_at: '2026-12-16T23:59:59.000Z' }),
        makeNudge({ id: 2, learner_id: 'learner-2', created_at: 'not-a-date' }),
        makeNudge({ id: 3, learner_id: 'learner-3', created_at: '2026-12-17T00:00:00.000Z' }),
      ],
      allowed,
      nowMs,
      MAX_AGE_MS,
    );
    expect([...picked.keys()]).toEqual(['learner-3']);
  });
});
