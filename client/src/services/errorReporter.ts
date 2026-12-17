/**
 * Gửi lỗi của app về máy chủ để Admin xem (FR-77b). Chỉ gửi cho tài khoản đã đăng nhập; dùng thử và khách thì không.
 * Không bao giờ ném lỗi và không bao giờ tự báo lỗi của chính nó. Máy chủ xóa email và cắt độ dài (log_client_error).
 */
import pkg from '../../package.json';
import { getActiveAuthenticatedUserId, isSupabaseAccountUuid } from './sessionScope';
import { supabase } from './supabaseClient';

/** Mỗi phiên (một lần mở tab) gửi tối đa chừng này lỗi. */
export const MAX_REPORTS_PER_SESSION = 5;
/** Máy chủ giữ 500 và 2.000 ký tự. Gửi dư để email nằm ở chỗ cắt vẫn còn nguyên cho máy chủ xóa. */
const SEND_MESSAGE = 2000;
const SEND_STACK = 4000;
/** Hai lỗi giống nhau ở ngần này ký tự đầu là một */
const DEDUPE_LENGTH = 500;
// Trình duyệt tự báo, vô hại và rất nhiều: không đáng ghi
const IGNORED = [/ResizeObserver loop/i, /^Script error\.?$/i];

const sent = new Set<string>();
let reporting = false;
let installed = false;

export function toErrorParts(value: unknown): { message: string; stack: string } {
  if (value instanceof Error) return { message: value.message || value.name, stack: value.stack ?? '' };
  if (typeof value === 'string') return { message: value, stack: '' };
  try {
    return { message: JSON.stringify(value) ?? String(value), stack: '' };
  } catch {
    return { message: String(value), stack: '' };
  }
}

/** Chỉ phần đường dẫn của hash, không kèm chuỗi truy vấn. */
export function currentRoute(): string {
  const hash = typeof window === 'undefined' ? '' : window.location.hash;
  return (hash.replace(/^#/, '') || '/').split('?')[0].slice(0, 200);
}

export function shouldReport(message: string): boolean {
  if (!message.trim() || IGNORED.some((pattern) => pattern.test(message))) return false;
  const key = message.slice(0, DEDUPE_LENGTH);
  return !sent.has(key) && sent.size < MAX_REPORTS_PER_SESSION;
}

/** Chỉ dùng trong test. */
export function resetErrorReporterForTests() {
  sent.clear();
  reporting = false;
}

export async function reportError(error: unknown): Promise<void> {
  // Đang gửi một lỗi thì bỏ qua lỗi mới. Kiểm tra ở ngoài try để `finally` của lời gọi bị bỏ không hạ cờ.
  if (reporting) return;
  try {
    const userId = getActiveAuthenticatedUserId();
    // Dùng thử không phải UUID tài khoản: không gửi
    if (!supabase || !userId || !isSupabaseAccountUuid(userId)) return;
    const { message, stack } = toErrorParts(error);
    if (!shouldReport(message)) return;
    sent.add(message.slice(0, DEDUPE_LENGTH));
    reporting = true;
    await supabase.rpc('log_client_error', {
      p_message: message.slice(0, SEND_MESSAGE),
      p_stack: stack.slice(0, SEND_STACK),
      p_route: currentRoute(),
      p_version: pkg.version,
    });
  } catch {
    // Báo lỗi không được tự gây lỗi
  } finally {
    reporting = false;
  }
}

/** Gọi một lần khi mở app. */
export function installErrorReporter(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (event) => {
    void reportError(event.error ?? event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    void reportError(event.reason);
  });
}
