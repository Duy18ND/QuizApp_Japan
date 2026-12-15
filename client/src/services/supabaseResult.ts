/**
 * supabase-js trả lỗi trong `{ error }` thay vì ném ra, nên try/catch không bắt được.
 * File này gom việc đọc `error` lại một chỗ.
 */

export interface SupabaseResultLike<T = unknown> {
  data?: T | null;
  error: { message: string; code?: string } | null;
}

export class SupabaseWriteError extends Error {
  readonly context: string;
  readonly code?: string;

  constructor(context: string, message: string, code?: string) {
    super(`${context}: ${message}`);
    this.name = 'SupabaseWriteError';
    this.context = context;
    this.code = code;
  }
}

/** Ném lỗi kèm ngữ cảnh khi Supabase trả `error`; nếu không thì trả `data`. */
export function throwIfError<T>(result: SupabaseResultLike<T>, context: string): T | null {
  if (result.error) {
    throw new SupabaseWriteError(context, result.error.message, result.error.code);
  }
  return result.data ?? null;
}

/** Sự kiện trên window khi một lần lưu tiến độ lên cloud thất bại hẳn. */
export const CLOUD_SAVE_FAILED_EVENT = 'nihongo:cloud-save-failed';

export interface CloudWriteOptions {
  /** Số lần thử lại sau lần đầu. Mặc định 1. */
  retries?: number;
  /** Thời gian chờ trước mỗi lần thử lại (ms). Mặc định 3000. */
  retryDelayMs?: number;
  /** Có báo người dùng khi thất bại hẳn hay không. Mặc định true. */
  notify?: boolean;
  /** Dùng trong test để không phải chờ thật. */
  sleep?: (ms: number) => Promise<void>;
  /**
   * Khóa của dòng dữ liệu đang ghi (`<userId>|<loại>:<id>`). Có khóa thì lần ghi lỗi
   * được giữ lại để `flushPendingCloudWrites` ghi lại, và lần ghi mới hơn thay thế lần cũ.
   */
  key?: string;
  /** Coi lỗi trùng khóa chính là thành công (insert đã tới server nhưng mất phản hồi). */
  duplicateIsSuccess?: boolean;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const UNIQUE_VIOLATION = '23505';

interface PendingWrite {
  context: string;
  write: () => PromiseLike<SupabaseResultLike>;
  duplicateIsSuccess: boolean;
}

/** Chỉ nằm trong RAM: còn mở trang thì còn ghi lại được. */
const pendingWrites = new Map<string, PendingWrite>();
/** Số thứ tự lần ghi mới nhất của mỗi khóa, để lần thử lại cũ không đè lần mới. */
const latestSeq = new Map<string, number>();
let nextSeq = 0;

export function getPendingCloudWriteCount(): number {
  return pendingWrites.size;
}

/** Bỏ các lần ghi đang chờ có khóa bắt đầu bằng `prefix` (khi xóa dữ liệu hoặc đăng xuất). */
export function dropPendingCloudWrites(prefix: string): void {
  for (const map of [pendingWrites, latestSeq]) {
    for (const key of [...map.keys()]) {
      if (key.startsWith(prefix)) map.delete(key);
    }
  }
}

/** Ghi lại các lần lỗi của một tài khoản. Gọi TRƯỚC khi tải dữ liệu cloud về. */
export async function flushPendingCloudWrites(userId: string): Promise<void> {
  const prefix = `${userId}|`;
  for (const [key, entry] of [...pendingWrites]) {
    if (!key.startsWith(prefix) || pendingWrites.get(key) !== entry) continue;
    await runCloudWrite(entry.context, entry.write, {
      key,
      duplicateIsSuccess: entry.duplicateIsSuccess,
      retries: 0,
      notify: false,
    });
  }
}

/** Mất mạng thì nhiều lệnh ghi cùng lỗi: chỉ báo một lần trong khoảng này. */
const NOTIFY_THROTTLE_MS = 60_000;
let lastNotifyMs = Number.NEGATIVE_INFINITY;

/** Chỉ dùng trong test. */
export function resetCloudSaveNotifyThrottle(): void {
  lastNotifyMs = Number.NEGATIVE_INFINITY;
}

function notifyCloudSaveFailed(context: string, queued: boolean): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  const now = Date.now();
  if (now - lastNotifyMs < NOTIFY_THROTTLE_MS) return;
  lastNotifyMs = now;
  window.dispatchEvent(new CustomEvent(CLOUD_SAVE_FAILED_EVENT, { detail: { context, queued } }));
}

/**
 * Chạy một lệnh ghi Supabase, thử lại khi lỗi. Không ném lỗi: thất bại hẳn thì ghi log,
 * giữ lại để ghi sau (nếu có `key`) và báo người dùng. Trả về true nếu ghi thành công.
 */
export async function runCloudWrite(
  context: string,
  write: () => PromiseLike<SupabaseResultLike>,
  options: CloudWriteOptions = {},
): Promise<boolean> {
  const retries = Math.max(0, options.retries ?? 1);
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 3000);
  const sleep = options.sleep ?? defaultSleep;
  const duplicateIsSuccess = options.duplicateIsSuccess ?? false;
  const { key } = options;

  const seq = ++nextSeq;
  if (key) latestSeq.set(key, seq);
  const superseded = () => key !== undefined && latestSeq.get(key) !== seq;

  let lastError: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (attempt > 0) await sleep(retryDelayMs);
    if (superseded()) return false;
    try {
      const result = await write();
      if (!(duplicateIsSuccess && result.error?.code === UNIQUE_VIOLATION)) {
        throwIfError(result, context);
      }
      if (key && !superseded()) pendingWrites.delete(key);
      return true;
    } catch (err) {
      lastError = err;
    }
  }

  console.warn(`Cloud write failed (${context}):`, lastError);
  if (superseded()) return false;
  if (key) pendingWrites.set(key, { context, write, duplicateIsSuccess });
  if (options.notify !== false) notifyCloudSaveFailed(context, key !== undefined);
  return false;
}
