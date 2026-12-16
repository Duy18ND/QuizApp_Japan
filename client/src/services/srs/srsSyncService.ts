/**
 * Đồng bộ lịch sử ôn với Supabase (FR-68): chạy khi vào tài khoản, có mạng lại, ẩn hoặc mở lại app, kết thúc phiên
 * ôn, và mỗi 60 giây khi đang mở. Dùng thử và chưa đăng nhập thì không đồng bộ.
 */
import { getActiveAuthenticatedUserId, isSupabaseAccountUuid, onActiveSessionUserChange } from '../sessionScope';
import { supabase } from '../supabaseClient';
import { throwIfError } from '../supabaseResult';
import { openSrsStore } from './srsLocalStore';
import {
  pullLogs,
  pushLogs,
  retryDelayMs,
  SrsRejectedError,
  SrsSyncStoppedError,
  type RemoteLogRow,
  type SrsRemote,
} from './srsSyncCore';

const INTERVAL_MS = 60_000;

/** Sự kiện trên window khi vừa nhận lần ôn từ máy khác. */
export const SRS_PULLED_EVENT = 'nihongo:srs-pulled';

/** Sai dữ liệu (22xxx), sai ràng buộc (23xxx) hoặc quá số thẻ. Giới hạn 5.000 log/ngày là tạm thời, sẽ hết. */
export function isRejection(error: { code?: string; message: string }): boolean {
  return /^2[23]/.test(error.code ?? '') || error.message.includes('card limit exceeded');
}

/**
 * Máy chủ của đúng một tài khoản. Mỗi lời gọi gắn thẳng token của tài khoản đó: nếu để thư viện tự lấy token thì
 * đổi tài khoản đúng lúc đang gửi sẽ ghi lần ôn của người này vào tài khoản người kia.
 */
function createRemote(userId: string): SrsRemote {
  const connect = async () => {
    if (!supabase) throw new SrsSyncStoppedError();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session?.user.id !== userId) throw new SrsSyncStoppedError();
    return { sb: supabase, authorization: `Bearer ${data.session.access_token}` };
  };
  return {
    async submit(logs, cards) {
      const { sb, authorization } = await connect();
      const result = await sb
        .rpc('submit_srs_reviews', { p_logs: logs, p_cards: cards })
        .setHeader('Authorization', authorization);
      if (result.error && isRejection(result.error)) throw new SrsRejectedError(result.error.message);
      const data = throwIfError<{ serverTime: string }>(result, 'submit_srs_reviews');
      return data?.serverTime ?? new Date().toISOString();
    },
    async fetchLogs(after, limit) {
      const { sb, authorization } = await connect();
      let query = sb
        .from('srs_review_logs')
        .select('id, card_type, item_id, rating, review_duration_ms, reviewed_at, created_at')
        .eq('user_id', userId);
      if (after) {
        query = query.or(`created_at.gt."${after.createdAt}",and(created_at.eq."${after.createdAt}",id.gt.${after.id})`);
      }
      const result = await query
        .order('created_at')
        .order('id')
        .limit(limit)
        .setHeader('Authorization', authorization);
      return throwIfError<RemoteLogRow[]>(result, 'srs_review_logs') ?? [];
    },
  };
}

// ---------------------------------------------------------------- Chạy

let running = false;
let rerun = false;
let failures = 0;
let retryAt = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
/** Log máy chủ không nhận, chỉ nhớ tới khi tải lại trang. id là UUID nên dùng chung cho mọi tài khoản. */
const rejected = new Set<string>();

function resetRetry() {
  clearTimeout(retryTimer);
  failures = 0;
  retryAt = 0;
}

/**
 * Đồng bộ ngay nếu được. Gọi bao nhiêu lần cũng được: đang chạy thì chạy thêm một lượt sau đó, đang chờ thử lại
 * thì bỏ qua.
 */
export async function requestSrsSync({ pushFirst = false } = {}): Promise<void> {
  const userId = getActiveAuthenticatedUserId();
  // Tài khoản dùng thử không phải UUID
  if (!supabase || !userId || !isSupabaseAccountUuid(userId) || !navigator.onLine || Date.now() < retryAt) return;
  if (running) {
    rerun = true;
    return;
  }
  running = true;
  const assertActive = () => {
    if (getActiveAuthenticatedUserId() !== userId) throw new SrsSyncStoppedError();
  };
  try {
    const store = await openSrsStore(userId);
    const remote = createRemote(userId);
    // App sắp bị ẩn: gửi trước vì có thể bị hệ điều hành dừng bất cứ lúc nào
    if (pushFirst) await pushLogs(store, remote, rejected, assertActive);
    // Bình thường kéo trước, để thẻ gửi lên đã tính cả lần ôn từ máy khác
    const received = await pullLogs(store, remote, assertActive);
    if (received > 0) window.dispatchEvent(new Event(SRS_PULLED_EVENT));
    await pushLogs(store, remote, rejected, assertActive);
    resetRetry();
  } catch (error) {
    if (!(error instanceof SrsSyncStoppedError) && getActiveAuthenticatedUserId() === userId) {
      failures += 1;
      if (failures === 1) console.warn('Chưa đồng bộ được lịch sử ôn, sẽ thử lại:', error);
      const delay = retryDelayMs(failures);
      retryAt = Date.now() + delay;
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => void requestSrsSync(), delay);
    }
  } finally {
    running = false;
  }
  if (rerun) {
    rerun = false;
    void requestSrsSync();
  }
}

let started = false;

/** Gọi một lần khi mở app. */
export function startSrsSync(): void {
  if (started || !supabase) return;
  started = true;
  const syncNow = () => {
    resetRetry();
    void requestSrsSync();
  };
  onActiveSessionUserChange(syncNow);
  window.addEventListener('online', syncNow);
  document.addEventListener('visibilitychange', () => {
    void requestSrsSync({ pushFirst: document.visibilityState === 'hidden' });
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') void requestSrsSync();
  }, INTERVAL_MS);
  void requestSrsSync();
}
