/** Xóa tài khoản (FR-78): gọi Edge Function `delete-account`, rồi dọn dữ liệu của tài khoản đó trên máy này. */
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { VOCAB_TEXTBOOK_PREFERENCES_KEY } from '../data/vocabTextbookMeta';
import { deleteSrsStore } from './srs/srsLocalStore';
import { supabase } from './supabaseClient';

const CONFIRM_TEXT = 'XÓA';

/** Chấp nhận cả hai kiểu bỏ dấu (XÓA, XOÁ) và dấu gõ rời, vì mỗi bộ gõ cho ra một kiểu. */
export function isDeleteConfirmed(typed: string): boolean {
  const text = typed.normalize('NFC').trim();
  return text === CONFIRM_TEXT || text === 'XOÁ';
}

const MESSAGES: Record<string, string> = {
  unauthorized: 'Phiên đăng nhập đã hết hạn. Đăng nhập lại rồi thử lại.',
  'last-super-admin': 'Đây là SUPER_ADMIN cuối cùng. Giao quyền cho người khác trước khi xóa.',
};
const DEFAULT_MESSAGE = 'Chưa xóa được tài khoản. Vui lòng thử lại sau.';

async function readReason(error: FunctionsHttpError): Promise<string> {
  try {
    const body = (await (error.context as Response).json()) as { reason?: unknown } | null;
    return String(body?.reason ?? '');
  } catch {
    return '';
  }
}

/** Trả về null khi đã xóa, hoặc câu báo lỗi cho người dùng. */
export async function requestAccountDeletion(): Promise<string | null> {
  if (!supabase) return DEFAULT_MESSAGE;
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean }>('delete-account', {
    body: { confirm: CONFIRM_TEXT },
  });
  if (!error) return data?.ok === true ? null : DEFAULT_MESSAGE;
  if (error instanceof FunctionsFetchError) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
  if (error instanceof FunctionsHttpError) return MESSAGES[await readReason(error)] ?? DEFAULT_MESSAGE;
  return DEFAULT_MESSAGE;
}

/** Bỏ khỏi một bảng ghi chung các mục của `userId`, giữ mục của tài khoản khác trên cùng máy. */
function dropSharedEntries(storage: Storage, key: string, userId: string): void {
  const entries = Object.entries(JSON.parse(storage.getItem(key) ?? '{}') as Record<string, unknown>);
  storage.setItem(key, JSON.stringify(Object.fromEntries(entries.filter(([name]) => !name.startsWith(`${userId}:`)))));
}

/**
 * Xóa mọi thứ của tài khoản còn trên máy. Gọi SAU khi đăng xuất: các bộ đếm đang chạy ghi lần cuối lúc đó.
 * Mọi khóa riêng của tài khoản đều chứa user id; phiên đăng nhập và nhật ký thao tác chứa id trong nội dung.
 */
export async function wipeLocalAccountData(userId: string): Promise<void> {
  for (const storage of [window.localStorage, window.sessionStorage]) {
    let keys: string[] = [];
    try {
      keys = Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? '');
    } catch {
      // Trình duyệt chặn bộ nhớ: không có gì để xóa
    }
    for (const key of keys) {
      try {
        if (!key.includes(userId) && !storage.getItem(key)?.includes(userId)) continue;
        if (key === VOCAB_TEXTBOOK_PREFERENCES_KEY) dropSharedEntries(storage, key, userId);
        else storage.removeItem(key);
      } catch {
        // Giá trị hỏng thì bỏ cả khóa, không để chặn các khóa sau
        storage.removeItem(key);
      }
    }
  }
  await deleteSrsStore(userId);
}
