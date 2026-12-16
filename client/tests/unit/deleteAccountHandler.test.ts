import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  classifySessionError,
  handleDeleteAccount,
  type DeleteAccountDeps,
  type SessionCheck,
} from '../../../supabase/functions/delete-account/handler.ts';

const ME = 'user-me';
const OTHER = 'user-other';

function setup({
  session = { status: 'valid', uid: ME } as SessionCheck,
  lastSuperAdmin = false,
  deleteError = null as Error | null,
} = {}) {
  const deleted: string[] = [];
  const deps: DeleteAccountDeps = {
    checkSession: async (jwt) => (jwt === 'good-token' ? session : { status: 'invalid' }),
    isLastSuperAdmin: async () => lastSuperAdmin,
    deleteUser: async (uid) => {
      if (deleteError) throw deleteError;
      deleted.push(uid);
    },
  };
  const call = async (body: unknown, { token = 'good-token' as string | null, method = 'POST', url = '' } = {}) => {
    const res = await handleDeleteAccount(
      new Request(`https://fn.example/delete-account${url}`, {
        method,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      }),
      deps,
    );
    return { status: res.status, headers: res.headers, text: await res.text() };
  };
  return { call, deleted };
}

afterEach(() => vi.restoreAllMocks());

describe('Edge Function delete-account', () => {
  it('xóa đúng chủ của token khi có xác nhận', async () => {
    const { call, deleted } = setup();
    expect(await call({ confirm: 'XÓA' })).toMatchObject({ status: 200, text: '{"ok":true}' });
    expect(deleted).toEqual([ME]);
  });

  it('bỏ qua mọi id người khác gửi kèm', async () => {
    const { call, deleted } = setup();
    await call({ confirm: 'XÓA', uid: OTHER, user_id: OTHER, userId: OTHER, id: OTHER }, { url: `?uid=${OTHER}` });
    expect(deleted).toEqual([ME]);
  });

  it.each([{}, { confirm: 'xóa' }, { confirm: true }, { confirm: ['XÓA'] }, null, 'không phải JSON'])(
    'thiếu hoặc sai xác nhận %j thì không xóa',
    async (body) => {
      const { call, deleted } = setup();
      expect((await call(body)).status).toBe(400);
      expect(deleted).toEqual([]);
    },
  );

  it.each([null, 'forged-token'])('token %s bị từ chối', async (token) => {
    const { call, deleted } = setup();
    expect((await call({ confirm: 'XÓA' }, { token })).status).toBe(401);
    expect(deleted).toEqual([]);
  });

  it('không kiểm tra được token thì báo tạm gián đoạn, không bắt đăng nhập lại', async () => {
    const { call, deleted } = setup({ session: { status: 'unavailable' } });
    expect((await call({ confirm: 'XÓA' })).status).toBe(503);
    expect(deleted).toEqual([]);
  });

  it('gọi lại sau khi đã xóa xong vẫn báo thành công', async () => {
    const { call, deleted } = setup({ session: { status: 'user-gone' } });
    expect((await call({ confirm: 'XÓA' })).status).toBe(200);
    expect(deleted).toEqual([]);
  });

  it('SUPER_ADMIN cuối cùng không tự xóa được', async () => {
    const { call, deleted } = setup({ lastSuperAdmin: true });
    expect(await call({ confirm: 'XÓA' })).toMatchObject({ status: 409, text: expect.stringContaining('last-super-admin') });
    expect(deleted).toEqual([]);
  });

  it('lỗi database không lộ chi tiết ra ngoài', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { call } = setup({ deleteError: new Error('relation "secret_table" is broken') });
    const res = await call({ confirm: 'XÓA' });
    expect(res).toMatchObject({ status: 500, text: '{"ok":false,"reason":"delete-failed"}' });
    expect(log).toHaveBeenCalledOnce();
  });

  it('chỉ nhận POST, và trả CORS cả khi lỗi', async () => {
    const { call, deleted } = setup();
    expect((await call(null, { method: 'OPTIONS' })).status).toBe(200);
    const get = await call(null, { method: 'GET' });
    expect(get.status).toBe(405);
    expect(get.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(deleted).toEqual([]);
  });
});

describe('lỗi khi kiểm tra phiên', () => {
  it.each([
    ['tài khoản đã xóa', { code: 'user_not_found', status: 404 }, 'user-gone'],
    ['phiên đã bị thu hồi (đăng xuất ở máy khác)', { name: 'AuthSessionMissingError', status: 400 }, 'invalid'],
    ['token hết hạn', { status: 401 }, 'invalid'],
    ['token sai chữ ký', { status: 403 }, 'invalid'],
    ['máy chủ Auth lỗi', { status: 500 }, 'unavailable'],
    ['mất mạng', null, 'unavailable'],
  ])('%s', (_name, error, status) => {
    expect(classifySessionError(error)).toEqual({ status });
  });
});
