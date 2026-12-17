import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/supabaseClient', () => ({ supabase: { functions: { invoke } } }));

const { isDeleteConfirmed, requestAccountDeletion, wipeLocalAccountData } = await import(
  '../../src/services/accountDeletion'
);

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

function fakeStorage(initial: Record<string, string>) {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    dump: () => Object.fromEntries(map),
  };
}

beforeEach(() => invoke.mockReset());
afterEach(() => vi.unstubAllGlobals());

describe('gõ XÓA để xác nhận', () => {
  it.each(['XÓA', ' XÓA ', 'XOÁ', 'XÓA'.normalize('NFD'), 'XOÁ'.normalize('NFD')])('%j bật nút', (typed) => {
    expect(isDeleteConfirmed(typed)).toBe(true);
  });

  it.each(['', 'XOA', 'xóa', 'XÓA HẾT', 'DELETE'])('%j không bật nút', (typed) => {
    expect(isDeleteConfirmed(typed)).toBe(false);
  });
});

describe('gọi Edge Function', () => {
  const httpError = (status: number, body: string) => new FunctionsHttpError(new Response(body, { status }));

  it('chỉ gửi chữ xác nhận, không gửi id tài khoản', async () => {
    invoke.mockResolvedValue({ data: { ok: true }, error: null });
    expect(await requestAccountDeletion()).toBeNull();
    expect(invoke).toHaveBeenCalledWith('delete-account', { body: { confirm: 'XÓA' } });
  });

  it.each([
    ['hết phiên', httpError(401, '{"ok":false,"reason":"unauthorized"}'), /Đăng nhập lại/],
    ['SUPER_ADMIN cuối', httpError(409, '{"ok":false,"reason":"last-super-admin"}'), /SUPER_ADMIN cuối cùng/],
    ['lỗi máy chủ', httpError(500, '{"ok":false,"reason":"delete-failed"}'), /Chưa xóa được/],
    ['chưa deploy function', httpError(404, 'Not found'), /Chưa xóa được/],
    ['mất mạng', new FunctionsFetchError(new TypeError('Failed to fetch')), /Không kết nối được/],
  ])('%s thì báo lỗi, không coi là đã xóa', async (_name, error, message) => {
    invoke.mockResolvedValue({ data: null, error });
    expect(await requestAccountDeletion()).toMatch(message);
  });

  it('trả lời lạ không được coi là đã xóa', async () => {
    invoke.mockResolvedValue({ data: {}, error: null });
    expect(await requestAccountDeletion()).toMatch(/Chưa xóa được/);
  });
});

describe('dọn dữ liệu trên máy', () => {
  it('xóa mọi thứ của tài khoản này, giữ tài khoản khác và cài đặt chung', async () => {
    const localStorage = fakeStorage({
      [`nihonmaster_stage_roadmap_v1:${ME}`]: '{}',
      [`nihonmaster_daily_stage_metrics_v1:${ME}:2026-12-16`]: '{}',
      [`nihonmaster_stage_roadmap_v1:${OTHER}`]: '{}',
      nihonmaster_sb_auth_v1: JSON.stringify({ user: { id: ME } }),
      nihonmaster_vocab_textbook_preferences_v1: JSON.stringify({ [`${ME}:N5`]: 'a', [`${OTHER}:N5`]: 'b' }),
      nihonmaster_theme: 'dark',
    });
    const sessionStorage = fakeStorage({ draft: `của ${ME}`, other: '1' });
    const deleteDatabase = vi.fn(() => {
      const request = {} as IDBOpenDBRequest;
      queueMicrotask(() => request.onsuccess?.(new Event('success')));
      return request;
    });
    vi.stubGlobal('window', { localStorage, sessionStorage });
    vi.stubGlobal('indexedDB', { deleteDatabase });

    await wipeLocalAccountData(ME);

    expect(localStorage.dump()).toEqual({
      [`nihonmaster_stage_roadmap_v1:${OTHER}`]: '{}',
      nihonmaster_vocab_textbook_preferences_v1: JSON.stringify({ [`${OTHER}:N5`]: 'b' }),
      nihonmaster_theme: 'dark',
    });
    expect(sessionStorage.dump()).toEqual({ other: '1' });
    expect(deleteDatabase).toHaveBeenCalledWith(`nihongo_srs_v1:${ME}`);
  });

  it('một giá trị hỏng không làm sót các khóa còn lại', async () => {
    const localStorage = fakeStorage({
      nihonmaster_vocab_textbook_preferences_v1: `{hỏng ${ME}`,
      [`nihonmaster_stage_roadmap_v1:${ME}`]: '{}',
    });
    vi.stubGlobal('window', { localStorage, sessionStorage: fakeStorage({}) });
    vi.stubGlobal('indexedDB', undefined);

    await wipeLocalAccountData(ME);

    expect(localStorage.dump()).toEqual({});
  });
});
