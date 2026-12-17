import { beforeEach, describe, expect, it, vi } from 'vitest';

const UUID = '11111111-1111-4111-8111-111111111111';
const rpc = vi.fn(async (..._args: unknown[]) => ({ error: null }));
let activeUser: string | null = UUID;

vi.mock('../../src/services/supabaseClient', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));
vi.mock('../../src/services/sessionScope', () => ({
  getActiveAuthenticatedUserId: () => activeUser,
  isSupabaseAccountUuid: (value: unknown) => typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value),
}));

const loadModule = () => import('../../src/services/errorReporter');

beforeEach(async () => {
  rpc.mockClear();
  activeUser = UUID;
  vi.stubGlobal('window', { location: { hash: '#/review?session=today&token=abc' } });
  (await loadModule()).resetErrorReporterForTests();
});

describe('reportError', () => {
  it('gửi message, stack, route (bỏ chuỗi truy vấn) và phiên bản', async () => {
    const { reportError } = await loadModule();
    const error = new Error('boom');
    await reportError(error);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('log_client_error', {
      p_message: 'boom',
      p_stack: expect.stringContaining('boom'),
      p_route: '/review',
      p_version: expect.stringMatching(/^\d+\.\d+\.\d+/),
    });
  });

  it('cùng một thông điệp trong một phiên chỉ gửi một lần', async () => {
    const { reportError } = await loadModule();
    await reportError(new Error('lặp'));
    await reportError(new Error('lặp'));
    await reportError('lặp');
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('tối đa 5 lỗi khác nhau mỗi phiên', async () => {
    const { reportError, MAX_REPORTS_PER_SESSION } = await loadModule();
    for (let n = 0; n < 12; n += 1) await reportError(new Error(`lỗi ${n}`));
    expect(MAX_REPORTS_PER_SESSION).toBe(5);
    expect(rpc).toHaveBeenCalledTimes(5);
  });

  it.each([null, 'demo-trial', 'not-a-uuid'])('tài khoản %s (khách hoặc dùng thử) không gửi', async (user) => {
    activeUser = user;
    const { reportError } = await loadModule();
    await reportError(new Error('x'));
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(['ResizeObserver loop completed with undelivered notifications.', 'Script error.', '', '   '])(
    'bỏ qua lỗi vô hại hoặc rỗng: %j',
    async (message) => {
      const { reportError } = await loadModule();
      await reportError(message);
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it('máy chủ lỗi hoặc mất mạng không làm ném lỗi', async () => {
    const { reportError } = await loadModule();
    rpc.mockRejectedValueOnce(new Error('mất mạng'));
    await expect(reportError(new Error('a'))).resolves.toBeUndefined();
    rpc.mockResolvedValueOnce({ error: { message: 'rate limit exceeded' } } as never);
    await expect(reportError(new Error('b'))).resolves.toBeUndefined();
  });

  it('đang gửi một lỗi thì các lỗi tới sau bị bỏ, kể cả lời gọi thứ ba', async () => {
    const { reportError } = await loadModule();
    let finish = () => {};
    rpc.mockImplementationOnce(() => new Promise((resolve) => (finish = () => resolve({ error: null }))));
    const first = reportError(new Error('một'));
    await reportError(new Error('hai'));
    await reportError(new Error('ba'));
    expect(rpc).toHaveBeenCalledTimes(1);
    finish();
    await first;
    await reportError(new Error('bốn'));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('gửi dư để máy chủ xóa email rồi mới cắt', async () => {
    const { reportError } = await loadModule();
    const error = new Error('m'.repeat(3000));
    error.stack = 's'.repeat(9000);
    await reportError(error);
    const payload = rpc.mock.calls[0][1] as { p_message: string; p_stack: string };
    expect(payload.p_message).toHaveLength(2000);
    expect(payload.p_stack).toHaveLength(4000);
  });
});

describe('toErrorParts', () => {
  it('đọc được Error, chuỗi, object và giá trị lạ', async () => {
    const { toErrorParts } = await loadModule();
    expect(toErrorParts(new Error('a')).message).toBe('a');
    expect(toErrorParts('chuỗi')).toEqual({ message: 'chuỗi', stack: '' });
    expect(toErrorParts({ code: 5 }).message).toBe('{"code":5}');
    expect(toErrorParts(undefined).message).toBe('undefined');
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(toErrorParts(circular).message).toBe('[object Object]');
  });
});

describe('currentRoute', () => {
  it.each([
    ['#/review?session=today', '/review'],
    ['#/', '/'],
    ['', '/'],
    ['#/grammar/n3-01?x=1', '/grammar/n3-01'],
  ])('%j → %j', async (hash, route) => {
    vi.stubGlobal('window', { location: { hash } });
    const { currentRoute } = await loadModule();
    expect(currentRoute()).toBe(route);
  });
});
