import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getTodayOnlineSeconds,
  loadStudySchedule,
  startWebOnlineTimeTracker,
} from '../../src/services/notificationService';
import {
  completeStageAndUnlockNext,
  createDefaultStageRoadmapState,
} from '../../src/services/stageRoadmapService';

/** 01:00 ngày 16 (giờ máy) vẫn thuộc ngày học 15: ngày học đổi lúc 04:00. */
const ONE_AM = new Date(2026, 11, 16, 1, 0);
const TEN_AM = new Date(2026, 11, 16, 10, 0);

/** Chạy bộ đếm thời gian online thật trong `seconds` giây, rồi tắt. */
async function stayOnline(uid: string, seconds: number): Promise<void> {
  vi.stubGlobal('window', {
    setInterval,
    clearInterval,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  });
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  const stop = startWebOnlineTimeTracker(() => uid);
  await vi.advanceTimersByTimeAsync(seconds * 1000);
  stop();
}

const studyDays = (uid: string) => loadStudySchedule(undefined, uid).completedDates;

describe('ghi ngày học trước 04:00', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(ONE_AM);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('thời gian online lúc 01:00 được tính cho ngày học hôm trước', async () => {
    await stayOnline('online-early', 61);

    expect(studyDays('online-early')).toEqual(['2026-12-15']);
  });

  it('giây online trước 04:00 không làm ngày học mới được tính', async () => {
    await stayOnline('online-rollover', 61);
    vi.setSystemTime(TEN_AM);

    expect(getTodayOnlineSeconds(undefined, 'online-rollover')).toBe(0);
    await stayOnline('online-rollover', 1);
    expect(studyDays('online-rollover')).toEqual(['2026-12-15']);
  });

  it('qua một Màn lúc 01:00 ghi chuỗi cho ngày học hôm trước', async () => {
    const state = createDefaultStageRoadmapState();
    await completeStageAndUnlockNext({
      state,
      stage: { id: 'stage-1', tasks: [], minOnlineMinutes: 1 } as never,
      todayOnlineSeconds: 60,
      userId: 'stage-early',
    });

    expect(studyDays('stage-early')).toEqual(['2026-12-15']);
  });
});
