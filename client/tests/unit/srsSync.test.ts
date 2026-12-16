import { describe, expect, it, vi } from 'vitest';
import { srsEngine } from '../../src/services/srs/srsEngine';
import { createMemoryStore, reviewCard, type SrsSyncStore } from '../../src/services/srs/srsLocalStore';
import {
  PULL_PAGE,
  pullLogs,
  pushLogs,
  retryDelayMs,
  SrsRejectedError,
  SrsSyncStoppedError,
  toLogPayload,
  type RemoteLogRow,
  type SrsRemote,
} from '../../src/services/srs/srsSyncCore';
import { isRejection } from '../../src/services/srs/srsSyncService';
import type { CardKey, Rating, SrsReviewLog } from '../../src/types/srs';

const WORD: CardKey = { cardType: 'vocab', itemId: '1' };
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const at = (minutes: number) => new Date(Date.parse('2026-11-01T01:00:00.000Z') + minutes * 60_000);

const makeLog = (n: number, itemId = String(n)): SrsReviewLog => ({
  id: uuid(n),
  cardType: 'vocab',
  itemId,
  rating: 3,
  reviewedAt: at(n).toISOString(),
  durationMs: 1200,
  syncedAt: null,
});
const makeLogs = (count: number) => Array.from({ length: count }, (_, n) => makeLog(n));

/** Giống submit_srs_reviews: chống trùng theo id, cả lô chung một created_at, giờ trả về dạng '+00:00'. */
function fakeServer({ invalidId = '', rejectCards = false } = {}) {
  const rows = new Map<string, RemoteLogRow>();
  const cards = new Map<string, { reps: number }>();
  const batches: number[] = [];
  let clock = Date.parse('2026-12-01T00:00:00.000Z');
  const state = { loseResponse: false, failAfterBatches: Infinity };
  const position = (row: { created_at: string; id: string }) => `${row.created_at.slice(0, 23)}|${row.id}`;
  const remote: SrsRemote = {
    async submit(logs, sentCards) {
      if (batches.length >= state.failAfterBatches) throw new Error('mất mạng');
      if (logs.length > 500) throw new Error('batch too large');
      if (logs.some((log) => log.id === invalidId)) throw new SrsRejectedError('invalid review log in batch');
      if (rejectCards && sentCards.length > 0) throw new SrsRejectedError('invalid card in batch');
      batches.push(logs.length);
      clock += 1000;
      const created_at = new Date(clock).toISOString().replace('Z', '123+00:00');
      for (const { duration_ms, ...log } of logs) {
        if (rows.has(log.id)) continue;
        rows.set(log.id, {
          ...log,
          reviewed_at: log.reviewed_at.replace('Z', '+00:00'),
          review_duration_ms: duration_ms,
          created_at,
        });
      }
      for (const card of sentCards) cards.set(`${card.card_type}:${card.item_id}`, card);
      if (state.loseResponse) {
        state.loseResponse = false;
        throw new Error('mất phản hồi');
      }
      return created_at;
    },
    async fetchLogs(after, limit) {
      const from = after ? position({ created_at: after.createdAt, id: after.id }) : '';
      return [...rows.values()]
        .filter((row) => position(row) > from)
        .sort((a, b) => (position(a) < position(b) ? -1 : 1))
        .slice(0, limit);
    },
  };
  return { remote, rows, cards, batches, state, advance: (ms: number) => (clock += ms) };
}

const push = (store: SrsSyncStore, remote: SrsRemote) => pushLogs(store, remote, new Set());
const sync = async (store: SrsSyncStore, remote: SrsRemote) => {
  await pullLogs(store, remote);
  await push(store, remote);
};

async function review(store: SrsSyncStore, rating: Rating, when: Date, key = WORD) {
  const card = (await store.getCard(key)) ?? srsEngine.createCard(key, ['star'], when);
  return reviewCard(store, card, rating, when);
}

const scheduleOf = async (store: SrsSyncStore) => {
  const { sources: _sources, addedAt: _addedAt, ...schedule } = (await store.getCard(WORD))!;
  return schedule;
};
const historyOf = async (store: SrsSyncStore) =>
  (await store.listLogs()).map((log) => [log.id, log.reviewedAt, log.rating, log.durationMs]);

describe('hai thiết bị', () => {
  it.each(['ABAB', 'BABA', 'AABA', 'BBAB', 'ABBA'])(
    'ôn xen kẽ lúc mất mạng rồi đồng bộ theo thứ tự %s → cùng một lịch',
    async (order) => {
      const server = fakeServer();
      const stores: Record<string, SrsSyncStore> = { A: createMemoryStore(), B: createMemoryStore() };
      await review(stores.A, 3, at(0));
      await review(stores.B, 1, at(5));
      await review(stores.A, 4, at(60 * 24 * 2));
      await review(stores.B, 2, at(60 * 24 * 5));

      for (const name of order) await sync(stores[name], server.remote);

      expect(await scheduleOf(stores.A)).toEqual(await scheduleOf(stores.B));
      expect((await scheduleOf(stores.A)).reps).toBe(4);
      expect(await historyOf(stores.A)).toHaveLength(4);
      expect(await historyOf(stores.A)).toEqual(await historyOf(stores.B));
      // Thẻ trên máy chủ cũng đã tính đủ 4 lần ôn
      expect(server.cards.get('vocab:1')).toMatchObject({ reps: 4 });
    },
  );

  it('giữ nguồn nạp của thẻ đã có, tạo thẻ chưa có', async () => {
    const server = fakeServer();
    const [a, b] = [createMemoryStore(), createMemoryStore()];
    const kanji: CardKey = { cardType: 'kanji', itemId: 'k' };
    await review(a, 3, at(0));
    await review(a, 3, at(1), kanji);
    await b.putCards([srsEngine.createCard(WORD, ['mistake'], at(0))]);
    await sync(a, server.remote);
    await sync(b, server.remote);
    expect(await b.getCard(WORD)).toMatchObject({ reps: 1, sources: ['mistake'] });
    expect(await b.getCard(kanji)).toMatchObject({ reps: 1, addedAt: at(1).toISOString() });
  });

  it('kéo đủ nhiều trang khi cả lô có cùng created_at', async () => {
    const server = fakeServer();
    const [a, b] = [createMemoryStore(), createMemoryStore()];
    const total = PULL_PAGE * 2 + 30;
    await a.appendLogs(Array.from({ length: total }, (_, n) => makeLog(n, String(n % 40))));
    await push(a, server.remote);
    expect(await pullLogs(b, server.remote)).toBe(total);
    expect(await b.unsyncedLogs()).toHaveLength(0);
    expect(await pullLogs(b, server.remote)).toBe(0);
  });

  it('nhận cả log ghi xong muộn, nằm ngay trước con trỏ', async () => {
    const server = fakeServer();
    const store = createMemoryStore();
    await server.remote.submit([toLogPayload(makeLog(1, '1'))], []);
    await pullLogs(store, server.remote);
    server.advance(-30_000);
    await server.remote.submit([toLogPayload(makeLog(2, '1'))], []);
    expect(await pullLogs(store, server.remote)).toBe(1);
  });

  it('bị tắt sau khi ghi log, trước khi ghi thẻ → lần sau dựng lại thẻ', async () => {
    const server = fakeServer();
    const store = createMemoryStore();
    await server.remote.submit([toLogPayload(makeLog(1, '1'))], []);
    vi.spyOn(store, 'putCards').mockRejectedValueOnce(new Error('tắt app'));
    await expect(pullLogs(store, server.remote)).rejects.toThrow('tắt app');
    expect(await store.getCursor()).toBeNull();
    await pullLogs(store, server.remote);
    expect(await store.getCard(WORD)).toMatchObject({ reps: 1 });
  });

  it('đổi tài khoản trong lúc kéo → không ghi vào kho', async () => {
    const server = fakeServer();
    const store = createMemoryStore();
    await server.remote.submit([toLogPayload(makeLog(1, '1'))], []);
    const stop = () => {
      throw new SrsSyncStoppedError();
    };
    await expect(pullLogs(store, server.remote, stop)).rejects.toThrow(SrsSyncStoppedError);
    expect(await store.listLogs()).toHaveLength(0);
  });
});

describe('đẩy lên', () => {
  it('1.200 log chờ → 3 lô', async () => {
    const server = fakeServer();
    const store = createMemoryStore();
    await store.appendLogs(makeLogs(1200));
    expect(await push(store, server.remote)).toBe(1200);
    expect(server.batches).toEqual([500, 500, 200]);
    expect(await store.unsyncedLogs()).toHaveLength(0);
    expect(await push(store, server.remote)).toBe(0);
    expect(server.batches).toHaveLength(3);
  });

  it('lỗi mạng giữa chừng → giữ log chưa gửi, gửi tiếp được', async () => {
    const server = fakeServer();
    const store = createMemoryStore();
    await store.appendLogs(makeLogs(1200));
    server.state.failAfterBatches = 1;
    await expect(push(store, server.remote)).rejects.toThrow('mất mạng');
    expect(await store.unsyncedLogs()).toHaveLength(700);
    expect(await store.listLogs()).toHaveLength(1200);
    server.state.failAfterBatches = Infinity;
    await push(store, server.remote);
    expect(server.rows.size).toBe(1200);
  });

  it('máy chủ đã ghi nhưng mất phản hồi → gửi lại không trùng', async () => {
    const server = fakeServer();
    const store = createMemoryStore();
    await review(store, 3, at(0));
    server.state.loseResponse = true;
    await expect(push(store, server.remote)).rejects.toThrow('mất phản hồi');
    expect(await store.unsyncedLogs()).toHaveLength(1);
    await sync(store, server.remote);
    expect(server.batches).toEqual([1, 1]);
    expect(server.rows.size).toBe(1);
    expect(await store.listLogs()).toHaveLength(1);
    expect(await store.unsyncedLogs()).toHaveLength(0);
  });

  it('một log hỏng không chặn các log khác', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const server = fakeServer({ invalidId: uuid(7) });
    const store = createMemoryStore();
    await store.appendLogs(makeLogs(20));
    const rejected = new Set<string>();
    expect(await pushLogs(store, server.remote, rejected)).toBe(19);
    expect([...rejected]).toEqual([uuid(7)]);
    expect((await store.unsyncedLogs()).map((log) => log.id)).toEqual([uuid(7)]);
    warn.mockRestore();
  });

  it('thẻ không hợp lệ → vẫn gửi được log', async () => {
    const server = fakeServer({ rejectCards: true });
    const store = createMemoryStore();
    await review(store, 3, at(0));
    expect(await push(store, server.remote)).toBe(1);
    expect(server.rows.size).toBe(1);
  });

  it('đổi tài khoản giữa chừng → không gửi lô kế tiếp', async () => {
    const server = fakeServer();
    const store = createMemoryStore();
    await store.appendLogs(makeLogs(900));
    const assertActive = () => {
      if (server.batches.length > 0) throw new SrsSyncStoppedError();
    };
    await expect(pushLogs(store, server.remote, new Set(), assertActive)).rejects.toThrow(SrsSyncStoppedError);
    expect(server.rows.size).toBe(500);
    expect(await store.unsyncedLogs()).toHaveLength(400);
  });
});

it('cùng lần ôn cuối thì bản thẻ tính nhiều lần ôn hơn thắng', async () => {
  const store = createMemoryStore();
  await review(store, 3, at(0));
  const { card: full } = await review(store, 3, at(10));
  await store.putCards([{ ...full, reps: 1, stability: 0.1 }]);
  expect(await store.getCard(WORD)).toEqual(full);
});

it('chờ lâu dần giữa các lần thử lại, tối đa 5 phút', () => {
  expect([1, 2, 3, 7, 50].map(retryDelayMs)).toEqual([5_000, 10_000, 20_000, 300_000, 300_000]);
});

it('phân biệt dữ liệu hỏng với lỗi tạm thời', () => {
  expect(isRejection({ code: '22023', message: 'invalid review log in batch' })).toBe(true);
  expect(isRejection({ code: '54000', message: 'card limit exceeded (max 20000 cards)' })).toBe(true);
  expect(isRejection({ code: '54000', message: 'rate limit exceeded (max 5000 review logs per 24 hours)' })).toBe(false);
  expect(isRejection({ code: 'PGRST202', message: 'function not found' })).toBe(false);
  expect(isRejection({ message: 'TypeError: Failed to fetch' })).toBe(false);
});
