/**
 * Lõi đồng bộ lịch sử ôn (FR-68). Không biết Supabase, đồng hồ hay sự kiện trình duyệt: nhận kho và máy chủ qua
 * tham số để test được. Phần nối với app nằm ở srsSyncService.ts.
 *
 * Log là dữ liệu gốc nên chỉ cần mọi máy có đủ log là lịch thẻ giống nhau. Thẻ gửi lên chỉ là bản lưu tạm.
 */
import type { CardKey, CardType, Rating, SrsCardState, SrsReviewLog } from '../../types/srs';
import { cardKeyToString, srsEngine } from './srsEngine';
import type { SrsSyncStore, SyncCursor } from './srsLocalStore';

/** Giới hạn của submit_srs_reviews */
export const PUSH_BATCH = 500;
/** Dưới giới hạn 1.000 dòng mỗi lần đọc của Supabase, nên trang chưa đầy nghĩa là đã hết. */
export const PULL_PAGE = 500;
/** Giao dịch bắt đầu sớm nhưng ghi xong muộn hiện ra sau con trỏ, nên mỗi lần kéo lùi lại một chút. */
const CURSOR_OVERLAP_MS = 60_000;
const NIL_UUID = '00000000-0000-0000-0000-000000000000';

const RETRY_BASE_MS = 5_000;
const RETRY_MAX_MS = 300_000;

// ---------------------------------------------------------------- Dữ liệu trao đổi với máy chủ

/** Một dòng đọc từ srs_review_logs */
export interface RemoteLogRow {
  id: string;
  card_type: string;
  item_id: string;
  rating: number;
  review_duration_ms: number | null;
  reviewed_at: string;
  created_at: string;
}

export const toLogPayload = (log: SrsReviewLog) => ({
  id: log.id,
  card_type: log.cardType,
  item_id: log.itemId,
  rating: log.rating,
  duration_ms: log.durationMs,
  reviewed_at: log.reviewedAt,
});

export const toCardPayload = (card: SrsCardState) => ({
  card_type: card.key.cardType,
  item_id: card.key.itemId,
  state: card.state,
  stability: card.stability,
  difficulty: card.difficulty,
  learning_step: card.learningStep,
  scheduled_days: card.scheduledDays,
  reps: card.reps,
  lapses: card.lapses,
  first_review_at: card.firstReview,
  due_at: card.due,
  last_review_at: card.lastReview,
});

export interface SrsRemote {
  /** Ghi cả lô hoặc không gì cả. Trả giờ máy chủ. Máy chủ chê dữ liệu thì ném SrsRejectedError. */
  submit(
    logs: ReturnType<typeof toLogPayload>[],
    cards: ReturnType<typeof toCardPayload>[],
  ): Promise<string>;
  /** Log có (created_at, id) lớn hơn con trỏ, xếp tăng dần. */
  fetchLogs(after: SyncCursor | null, limit: number): Promise<RemoteLogRow[]>;
}

/** Dữ liệu trong lô không hợp lệ: gửi lại y nguyên cũng vô ích. Mọi lỗi khác coi là tạm thời. */
export class SrsRejectedError extends Error {}

/** Tài khoản đã đổi trong lúc đồng bộ: dừng, không ghi gì thêm. */
export class SrsSyncStoppedError extends Error {}

/** Postgres trả giờ dạng '+00:00'; trong app mọi mốc phải có dạng toISOString() vì được so sánh như chuỗi. */
export const fromRemoteLog = (row: RemoteLogRow): SrsReviewLog => ({
  id: row.id,
  cardType: row.card_type as CardType,
  itemId: row.item_id,
  rating: row.rating as Rating,
  reviewedAt: new Date(row.reviewed_at).toISOString(),
  durationMs: row.review_duration_ms,
  syncedAt: new Date(row.created_at).toISOString(),
});

export const overlapCursor = (cursor: SyncCursor | null): SyncCursor | null =>
  cursor && { createdAt: new Date(Date.parse(cursor.createdAt) - CURSOR_OVERLAP_MS).toISOString(), id: NIL_UUID };

/** 5 giây, 10, 20… tối đa 5 phút. `failures` là số lần lỗi liên tiếp, từ 1. */
export const retryDelayMs = (failures: number) => Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (failures - 1));

const distinctKeys = (logs: readonly SrsReviewLog[]): CardKey[] => [
  ...new Map(
    logs.map(({ cardType, itemId }) => [cardKeyToString({ cardType, itemId }), { cardType, itemId }]),
  ).values(),
];

// ---------------------------------------------------------------- Kéo về

/** Trả số log mới nhận từ máy khác. */
export async function pullLogs(store: SrsSyncStore, remote: SrsRemote, assertActive = () => {}): Promise<number> {
  let received = 0;
  let after = overlapCursor(await store.getCursor());
  for (;;) {
    const rows = await remote.fetchLogs(after, PULL_PAGE);
    assertActive();
    if (rows.length === 0) return received;
    const logs = rows.map(fromRemoteLog);
    received += await store.appendLogs(logs);
    // Dựng lại cả thẻ có log đã nhận từ trước: lần kéo trước có thể bị tắt giữa chừng, trước khi ghi thẻ
    await rebuildCards(store, distinctKeys(logs));
    // Con trỏ ghi sau cùng: bị tắt trước đây thì lần sau kéo lại trang này
    const last = rows[rows.length - 1];
    after = { createdAt: last.created_at, id: last.id };
    await store.setCursor(after);
    if (rows.length < PULL_PAGE) return received;
  }
}

async function rebuildCards(store: SrsSyncStore, keys: readonly CardKey[]): Promise<void> {
  const cards = await Promise.all(
    keys.map(async (key): Promise<SrsCardState[]> => {
      const [stored, logs] = await Promise.all([store.getCard(key), store.listLogs({ key })]);
      const schedule = srsEngine.replay(key, logs);
      if (!schedule) return [];
      // Máy chủ không lưu nguồn nạp. Thẻ chưa có trên máy này tạm ghi 'roadmap', lần nạp thẻ sau sẽ bổ sung.
      const owned = stored ?? { key, sources: ['roadmap' as const], addedAt: logs[0].reviewedAt };
      return [{ ...owned, ...schedule }];
    }),
  );
  await store.putCards(cards.flat());
}

// ---------------------------------------------------------------- Đẩy lên

/**
 * Gửi mọi log chưa đồng bộ, cũ trước, mỗi lô tối đa 500. Lỗi tạm thời thì ném ra; các lô đã gửi xong vẫn được
 * đánh dấu. Trả số log đã gửi.
 *
 * `rejected`: id các log máy chủ không nhận. Chúng ở lại máy và không chặn log khác; lần mở app sau sẽ thử lại
 * (VD đồng hồ máy từng chạy nhanh nên giờ ôn nằm ở tương lai).
 */
export async function pushLogs(
  store: SrsSyncStore,
  remote: SrsRemote,
  rejected: Set<string>,
  assertActive = () => {},
): Promise<number> {
  const submit = async (logs: SrsReviewLog[]): Promise<number> => {
    const found = await Promise.all(distinctKeys(logs).map((key) => store.getCard(key)));
    const cards = found.flatMap((card) => (card?.lastReview ? [toCardPayload(card)] : []));
    const payload = logs.map(toLogPayload);
    assertActive();
    let syncedAt: string;
    try {
      syncedAt = await remote.submit(payload, cards).catch((error) => {
        // Lỗi có thể do thẻ. Thẻ dựng lại được, nên thử gửi riêng log.
        if (!(error instanceof SrsRejectedError) || cards.length === 0) throw error;
        assertActive();
        return remote.submit(payload, []);
      });
    } catch (error) {
      if (!(error instanceof SrsRejectedError)) throw error;
      if (logs.length === 1) {
        rejected.add(logs[0].id);
        console.warn('Máy chủ không nhận lần ôn:', logs[0].id, error.message);
        return 0;
      }
      // Một log hỏng làm hỏng cả lô: chia đôi để tìm ra nó
      const middle = Math.ceil(logs.length / 2);
      return (await submit(logs.slice(0, middle))) + (await submit(logs.slice(middle)));
    }
    // Kho này là của đúng tài khoản vừa gửi, nên vẫn đánh dấu dù người dùng vừa đổi tài khoản
    await store.markSynced(
      logs.map((log) => log.id),
      new Date(syncedAt).toISOString(),
    );
    return logs.length;
  };

  const pending = (await store.unsyncedLogs()).filter((log) => !rejected.has(log.id));
  let sent = 0;
  for (let start = 0; start < pending.length; start += PUSH_BATCH) {
    sent += await submit(pending.slice(start, start + PUSH_BATCH));
  }
  return sent;
}
