import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveReviewContent } from '../../src/components/review/reviewContent';
import { DEMO_SRS_CARD_KEYS } from '../../src/data/demoSrsCards';
import { getCmsSnapshotSync } from '../../src/services/adminCmsService';
import { buildDailyQueue } from '../../src/services/srs/dailyQueue';
import { startQuickTrial, seedDemoSrsCards } from '../../src/services/srs/demoTrial';
import { cardKeyToString, parseCardKey } from '../../src/services/srs/srsEngine';
import { loadSrsSettings, openSrsStore } from '../../src/services/srs/srsLocalStore';
import { DEMO_USER_ID } from '../../src/services/sessionScope';
import { consumePostLoginRedirect } from '../../src/services/supabaseClient';
import { hasDismissedLevelModal } from '../../src/services/userLevelService';

describe('12 thẻ mẫu', () => {
  it('đủ 12 thẻ không trùng: 8 từ vựng, 2 Kanji, 2 ngữ pháp', () => {
    const ids = DEMO_SRS_CARD_KEYS.map(cardKeyToString);
    expect(new Set(ids).size).toBe(12);
    const count = (type: string) => DEMO_SRS_CARD_KEYS.filter((key) => key.cardType === type).length;
    expect([count('vocab'), count('kanji'), count('grammar')]).toEqual([8, 2, 2]);
    expect(ids.every((id) => parseCardKey(id))).toBe(true);
  });

  it('mọi thẻ có nội dung thật trong dữ liệu của app, tất cả thuộc N5', () => {
    const snapshot = getCmsSnapshotSync();
    for (const key of DEMO_SRS_CARD_KEYS) {
      expect(resolveReviewContent(key, snapshot), cardKeyToString(key)).not.toBeNull();
    }
    for (const key of DEMO_SRS_CARD_KEYS) {
      const level =
        key.cardType === 'vocab'
          ? snapshot.vocabularies.find((word) => String(word.id) === key.itemId)?.level
          : key.cardType === 'kanji'
            ? snapshot.kanjis.find((kanji) => kanji.id === key.itemId)?.jlptLevel
            : snapshot.grammars.find((rule) => rule.id === key.itemId)?.level;
      expect(level, cardKeyToString(key)).toBe('N5');
    }
  });
});

describe('seedDemoSrsCards', () => {
  it('nạp 12 thẻ mới nguồn "demo" vào kho dùng thử; nạp lại không tạo trùng', async () => {
    expect(await seedDemoSrsCards()).toBe(12);
    const cards = await (await openSrsStore(DEMO_USER_ID)).listCards();
    expect(cards).toHaveLength(12);
    expect(cards.every((card) => card.state === 'new' && card.sources.join() === 'demo')).toBe(true);
    expect(await seedDemoSrsCards()).toBe(0);
  });

  it('giữ thứ tự xen kẽ khi xếp hàng đợi; mức mặc định 10 thẻ mới/ngày sẽ bỏ sót 2 thẻ', async () => {
    const cards = await (await openSrsStore(DEMO_USER_ID)).listCards();
    const settings = { newPerDay: 20, maxReviewsPerDay: 100, timezone: 'Asia/Ho_Chi_Minh', dayStartHour: 4 } as const;
    const queue = buildDailyQueue(cards, settings, new Date());
    expect(queue.fresh.map((card) => cardKeyToString(card.key))).toEqual(DEMO_SRS_CARD_KEYS.map(cardKeyToString));
    expect(buildDailyQueue(cards, { ...settings, newPerDay: 10 }, new Date()).fresh).toHaveLength(10);
  });
});

describe('startQuickTrial', () => {
  /** localStorage và sessionStorage riêng nhau, như trình duyệt thật. Trả về dữ liệu của localStorage. */
  const stubStorage = () => {
    const make = () => {
      const data = new Map<string, string>();
      return {
        data,
        storage: {
          getItem: (key: string) => data.get(key) ?? null,
          setItem: (key: string, value: string) => void data.set(key, value),
          removeItem: (key: string) => void data.delete(key),
        },
      };
    };
    const local = make();
    const session = make();
    vi.stubGlobal('localStorage', local.storage);
    vi.stubGlobal('window', { localStorage: local.storage, sessionStorage: session.storage });
    return local.data;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('mở /review, bỏ hộp chọn trình độ, và ghi cài đặt SAU khi startDemo xóa dữ liệu dùng thử', async () => {
    const data = stubStorage();
    // Trước khi vào dùng thử, trong máy còn sót cài đặt cũ của một phiên dùng thử trước
    data.set(`nihongo_srs_settings_v1:${DEMO_USER_ID}`, JSON.stringify({ newPerDay: 10, maxReviewsPerDay: 50 }));
    // startDemo thật gọi purgeDemoStorage: xóa mọi khóa localStorage chứa mã tài khoản dùng thử
    const startDemo = vi.fn(() => {
      for (const key of [...data.keys()]) if (key.includes(DEMO_USER_ID)) data.delete(key);
    });

    await startQuickTrial(startDemo);

    expect(startDemo).toHaveBeenCalledTimes(1);
    expect(consumePostLoginRedirect()).toBe('/review');
    expect(hasDismissedLevelModal(DEMO_USER_ID)).toBe(true);
    expect(loadSrsSettings(DEMO_USER_ID)).toMatchObject({ newPerDay: 20, maxReviewsPerDay: 100 });
    expect(await (await openSrsStore(DEMO_USER_ID)).listCards()).toHaveLength(12);
  });

  it('người dùng đã chọn 30 thẻ mới/ngày thì không bị hạ xuống 20', async () => {
    const data = stubStorage();
    const startDemo = vi.fn();
    // startDemo giả không xóa gì, nên cài đặt cũ còn nguyên
    data.set(`nihongo_srs_settings_v1:${DEMO_USER_ID}`, JSON.stringify({ newPerDay: 30, maxReviewsPerDay: 150 }));
    await startQuickTrial(startDemo);
    expect(loadSrsSettings(DEMO_USER_ID).newPerDay).toBe(30);
  });
});
