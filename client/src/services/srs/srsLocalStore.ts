/**
 * Kho thẻ ôn trên máy này (FR-66). Mỗi tài khoản một cơ sở dữ liệu IndexedDB riêng.
 * Dùng thử chỉ nằm trong bộ nhớ của tab và mất khi thoát dùng thử. Đồng bộ cloud ở srsSyncService.ts.
 */
import type {
  LogFilter,
  Rating,
  SrsCardState,
  SrsEngine,
  SrsReviewLog,
  SrsSettings,
  SrsStore,
} from '../../types/srs';
import { isDemoUserId, onActiveSessionUserChange } from '../sessionScope';
import { cardKeyToString, srsEngine } from './srsEngine';
import { DAY_START_HOUR, getUserTimezone } from './studyDay';

/** Vị trí log cuối cùng đã kéo về. `createdAt` giữ nguyên chuỗi máy chủ trả (chính xác tới micro giây). */
export interface SyncCursor {
  createdAt: string;
  id: string;
}

/** Con trỏ nằm chung kho với log: trình duyệt xóa kho thì con trỏ mất theo, và lịch sử được kéo lại từ đầu. */
export interface SrsSyncStore extends SrsStore {
  getCursor(): Promise<SyncCursor | null>;
  setCursor(cursor: SyncCursor): Promise<void>;
}

// ---------------------------------------------------------------- Quy tắc chung của mọi kho

/**
 * Ghi đè an toàn: bản thẻ ôn gần hơn thắng (bằng nhau thì bản tính nhiều lần ôn hơn), nguồn nạp thì gộp lại. Nhờ vậy việc nạp thẻ chạy nền,
 * hay một tab khác đang giữ bản cũ, không xóa mất lần ôn vừa chấm.
 */
function mergeCard(stored: SrsCardState | undefined, incoming: SrsCardState): SrsCardState {
  if (!stored) return incoming;
  const storedAt = stored.lastReview ?? '';
  const incomingAt = incoming.lastReview ?? '';
  const keepStored = storedAt > incomingAt || (storedAt === incomingAt && stored.reps > incoming.reps);
  const latest = keepStored ? stored : incoming;
  return {
    ...latest,
    sources: [...new Set([...stored.sources, ...incoming.sources])],
    addedAt: stored.addedAt < incoming.addedAt ? stored.addedAt : incoming.addedAt,
  };
}

function matchesFilter(log: SrsReviewLog, { since, key }: LogFilter): boolean {
  return (
    (!since || log.reviewedAt >= since) &&
    (!key || (log.cardType === key.cardType && log.itemId === key.itemId))
  );
}

const byReviewedAt = (a: SrsReviewLog, b: SrsReviewLog) =>
  a.reviewedAt < b.reviewedAt ? -1 : a.reviewedAt > b.reviewedAt ? 1 : a.id < b.id ? -1 : 1;

// ---------------------------------------------------------------- Trong bộ nhớ

export function createMemoryStore(): SrsSyncStore {
  const cards = new Map<string, SrsCardState>();
  const logs = new Map<string, SrsReviewLog>();
  let cursor: SyncCursor | null = null;
  const sortedLogs = () => [...logs.values()].sort(byReviewedAt);

  // structuredClone: như IndexedDB, sửa vật đã đọc ra không làm đổi kho
  return {
    async getCard(key) {
      return structuredClone(cards.get(cardKeyToString(key)) ?? null);
    },
    async listCards() {
      return structuredClone([...cards.values()]);
    },
    async putCards(next) {
      for (const card of structuredClone(next)) {
        const id = cardKeyToString(card.key);
        cards.set(id, mergeCard(cards.get(id), card));
      }
    },
    async appendLogs(next) {
      let added = 0;
      for (const log of structuredClone(next)) {
        if (logs.has(log.id)) continue;
        logs.set(log.id, log);
        added++;
      }
      return added;
    },
    async listLogs(filter = {}) {
      return structuredClone(sortedLogs().filter((log) => matchesFilter(log, filter)));
    },
    async unsyncedLogs(limit) {
      return structuredClone(sortedLogs().filter((log) => log.syncedAt === null).slice(0, limit));
    },
    async markSynced(ids, syncedAt) {
      for (const id of ids) {
        const log = logs.get(id);
        if (log) log.syncedAt = syncedAt;
      }
    },
    async getCursor() {
      return cursor;
    },
    async setCursor(next) {
      cursor = next;
    },
  };
}

// ---------------------------------------------------------------- IndexedDB

const DB_PREFIX = 'nihongo_srs_v1:';
/** 2: thêm kho 'meta' giữ con trỏ đồng bộ */
const DB_VERSION = 2;
const CURSOR_KEY = 'cursor';

/** IndexedDB không lập chỉ mục được giá trị null, nên log chưa gửi mang thêm cờ này. */
type StoredLog = SrsReviewLog & { unsynced?: 1 };

const toStored = (log: SrsReviewLog): StoredLog => (log.syncedAt === null ? { ...log, unsynced: 1 } : log);
const fromStored = ({ unsynced: _unsynced, ...log }: StoredLog): SrsReviewLog => log;

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB: giao dịch bị hủy'));
  });

async function openIndexedDbStore(userId: string): Promise<SrsSyncStore> {
  let connection: Promise<IDBDatabase> | null = null;

  const connect = () => {
    connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(`${DB_PREFIX}${userId}`, DB_VERSION);
      request.onupgradeneeded = (event) => {
        const db = request.result;
        if (event.oldVersion < 1) {
          db.createObjectStore('cards');
          const logs = db.createObjectStore('logs', { keyPath: 'id' });
          logs.createIndex('reviewedAt', 'reviewedAt');
          logs.createIndex('card', ['cardType', 'itemId']);
          logs.createIndex('unsynced', ['unsynced', 'reviewedAt']);
        }
        db.createObjectStore('meta');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        // Trình duyệt tự đóng (iOS) hoặc tab khác cần nâng cấp: lần dùng sau mở lại
        db.onclose = () => {
          connection = null;
        };
        db.onversionchange = () => {
          db.close();
          connection = null;
        };
        resolve(db);
      };
    });
    connection.catch(() => {
      connection = null;
    });
    return connection;
  };

  /** Chỉ trả kết quả khi giao dịch đã ghi xong. `work` chỉ được chờ các yêu cầu của chính giao dịch này. */
  async function run<T>(
    store: 'cards' | 'logs' | 'meta',
    mode: IDBTransactionMode,
    work: (s: IDBObjectStore) => Promise<T>,
  ) {
    const tx = (await connect()).transaction(store, mode);
    const [value] = await Promise.all([work(tx.objectStore(store)), finished(tx)]);
    return value;
  }

  const readLogs = async (read: (s: IDBObjectStore) => IDBRequest<StoredLog[]>) =>
    (await run('logs', 'readonly', (s) => result(read(s)))).map(fromStored);

  await connect();

  return {
    async getCard(key) {
      return (await run('cards', 'readonly', (s) => result<SrsCardState | undefined>(s.get(cardKeyToString(key))))) ?? null;
    },
    listCards() {
      return run('cards', 'readonly', (s) => result<SrsCardState[]>(s.getAll()));
    },
    async putCards(next) {
      const incoming = new Map<string, SrsCardState>();
      for (const card of next) {
        const id = cardKeyToString(card.key);
        incoming.set(id, mergeCard(incoming.get(id), card));
      }
      if (incoming.size === 0) return;
      await run('cards', 'readwrite', (s) =>
        Promise.all(
          [...incoming].map(async ([id, card]) => {
            const stored = await result<SrsCardState | undefined>(s.get(id));
            await result(s.put(mergeCard(stored, card), id));
          }),
        ),
      );
    },
    async appendLogs(next) {
      const incoming = new Map(next.map((log) => [log.id, log]));
      if (incoming.size === 0) return 0;
      const added = await run('logs', 'readwrite', (s) =>
        Promise.all(
          [...incoming.values()].map(async (log) => {
            if ((await result(s.getKey(log.id))) !== undefined) return false;
            await result(s.add(toStored(log)));
            return true;
          }),
        ),
      );
      return added.filter(Boolean).length;
    },
    async listLogs(filter = {}) {
      const { since, key } = filter;
      const logs = await readLogs((s) =>
        key
          ? s.index('card').getAll([key.cardType, key.itemId])
          : s.index('reviewedAt').getAll(since ? IDBKeyRange.lowerBound(since) : null),
      );
      return logs.filter((log) => matchesFilter(log, filter)).sort(byReviewedAt);
    },
    unsyncedLogs(limit) {
      return readLogs((s) => s.index('unsynced').getAll(null, limit));
    },
    async markSynced(ids, syncedAt) {
      if (ids.length === 0) return;
      await run('logs', 'readwrite', (s) =>
        Promise.all(
          ids.map(async (id) => {
            const log = await result<StoredLog | undefined>(s.get(id));
            if (log) await result(s.put(toStored({ ...fromStored(log), syncedAt })));
          }),
        ),
      );
    },
    async getCursor() {
      return (await run('meta', 'readonly', (s) => result<SyncCursor | undefined>(s.get(CURSOR_KEY)))) ?? null;
    },
    async setCursor(cursor) {
      await run('meta', 'readwrite', (s) => result(s.put(cursor, CURSOR_KEY)));
    },
  };
}

// ---------------------------------------------------------------- Mở kho

const openStores = new Map<string, Promise<SrsSyncStore>>();

onActiveSessionUserChange((userId) => {
  // Thoát dùng thử: bỏ dữ liệu dùng thử. Kho của tài khoản thật vẫn nằm trong IndexedDB.
  for (const openId of openStores.keys()) if (openId !== userId) openStores.delete(openId);
});

/** Cùng một người dùng luôn nhận cùng một kho. Trình duyệt chặn IndexedDB thì dùng tạm bộ nhớ của tab. */
export function openSrsStore(userId: string): Promise<SrsSyncStore> {
  let store = openStores.get(userId);
  if (!store) {
    store = isDemoUserId(userId)
      ? Promise.resolve(createMemoryStore())
      : openIndexedDbStore(userId).catch((error) => {
          console.warn('Không mở được kho thẻ ôn, dùng tạm bộ nhớ của tab:', error);
          return createMemoryStore();
        });
    openStores.set(userId, store);
  }
  return store;
}

/** Xóa hẳn kho thẻ của một tài khoản trên máy này. Tab khác đang mở kho sẽ tự đóng (onversionchange). */
export async function deleteSrsStore(userId: string): Promise<void> {
  openStores.delete(userId);
  if (typeof indexedDB === 'undefined') return;
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(`${DB_PREFIX}${userId}`);
    // onblocked: trình duyệt tự xóa nốt khi kết nối cuối cùng đóng
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
}

// ---------------------------------------------------------------- Chấm thẻ

/**
 * Chấm một thẻ và lưu lại. Ghi lịch sử trước, rồi dựng lịch mới từ toàn bộ lịch sử của thẻ, nên dù app bị
 * tắt giữa chừng hay `card` là bản cũ (hai tab cùng mở) thì lịch vẫn đúng.
 */
export async function reviewCard(
  store: SrsStore,
  card: SrsCardState,
  rating: Rating,
  now: Date,
  durationMs: number | null = null,
  engine: SrsEngine = srsEngine,
): Promise<{ card: SrsCardState; log: SrsReviewLog }> {
  const { log, card: scheduled } = engine.schedule(card, rating, now, durationMs);
  await store.appendLogs([log]);
  const schedule = engine.replay(card.key, await store.listLogs({ key: card.key }));
  const next: SrsCardState = { ...scheduled, ...schedule };
  await store.putCards([next]);
  return { card: next, log };
}

// ---------------------------------------------------------------- Cài đặt

type SavedSettings = Pick<SrsSettings, 'newPerDay' | 'maxReviewsPerDay'>;

const settingsKey = (userId: string) => `nihongo_srs_settings_v1:${userId}`;

/** Múi giờ lấy từ phần Lịch nhắc học, không lưu riêng ở đây. */
export function loadSrsSettings(userId: string): SrsSettings {
  let saved: Partial<SavedSettings> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(settingsKey(userId)) ?? 'null') as Partial<SavedSettings> | null;
  } catch {
    // Dùng mặc định
  }
  return {
    newPerDay: ([10, 20, 30] as const).find((n) => n === saved?.newPerDay) ?? 10,
    maxReviewsPerDay: ([50, 100, 150] as const).find((n) => n === saved?.maxReviewsPerDay) ?? 100,
    timezone: getUserTimezone(),
    dayStartHour: DAY_START_HOUR,
  };
}

export function saveSrsSettings(userId: string, patch: Partial<SavedSettings>): SrsSettings {
  const { newPerDay, maxReviewsPerDay } = { ...loadSrsSettings(userId), ...patch };
  try {
    localStorage.setItem(settingsKey(userId), JSON.stringify({ newPerDay, maxReviewsPerDay }));
  } catch {
    // Bộ nhớ đầy hoặc bị chặn
  }
  return loadSrsSettings(userId);
}

