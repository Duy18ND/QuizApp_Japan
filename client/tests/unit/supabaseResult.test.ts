import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CLOUD_SAVE_FAILED_EVENT,
  SupabaseWriteError,
  dropPendingCloudWrites,
  flushPendingCloudWrites,
  getPendingCloudWriteCount,
  resetCloudSaveNotifyThrottle,
  runCloudWrite,
  throwIfError,
} from '../../src/services/supabaseResult';

const ok = { data: [{ id: 1 }], error: null };
const fail = { data: null, error: { message: 'permission denied', code: '42501' } };
const noSleep = () => Promise.resolve();

describe('throwIfError', () => {
  it('trả data khi không có lỗi', () => {
    expect(throwIfError(ok, 'test')).toEqual([{ id: 1 }]);
  });

  it('trả null khi không có data', () => {
    expect(throwIfError({ error: null }, 'test')).toBeNull();
  });

  it('ném lỗi kèm ngữ cảnh và mã lỗi', () => {
    try {
      throwIfError(fail, 'lưu từ vựng');
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(SupabaseWriteError);
      expect((err as SupabaseWriteError).message).toBe('lưu từ vựng: permission denied');
      expect((err as SupabaseWriteError).code).toBe('42501');
      expect((err as SupabaseWriteError).context).toBe('lưu từ vựng');
    }
  });
});

describe('runCloudWrite', () => {
  afterEach(() => {
    resetCloudSaveNotifyThrottle();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function stubWindow() {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', { dispatchEvent });
    vi.stubGlobal(
      'CustomEvent',
      class {
        type: string;
        detail: unknown;
        constructor(type: string, init?: { detail?: unknown }) {
          this.type = type;
          this.detail = init?.detail;
        }
      },
    );
    return dispatchEvent;
  }

  it('ghi được ngay thì không thử lại, không báo', async () => {
    const dispatchEvent = stubWindow();
    const write = vi.fn().mockResolvedValue(ok);
    await expect(runCloudWrite('x', write, { sleep: noSleep })).resolves.toBe(true);
    expect(write).toHaveBeenCalledTimes(1);
    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it('lỗi lần đầu, thử lại thành công', async () => {
    const dispatchEvent = stubWindow();
    const sleep = vi.fn(noSleep);
    const write = vi.fn().mockResolvedValueOnce(fail).mockResolvedValueOnce(ok);
    await expect(runCloudWrite('x', write, { sleep, retryDelayMs: 2000 })).resolves.toBe(true);
    expect(write).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(2000);
    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it('lỗi cả hai lần thì trả false và phát sự kiện báo người dùng', async () => {
    const dispatchEvent = stubWindow();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = vi.fn().mockResolvedValue(fail);
    await expect(runCloudWrite('lưu kanji', write, { sleep: noSleep })).resolves.toBe(false);
    expect(write).toHaveBeenCalledTimes(2);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    const event = dispatchEvent.mock.calls[0][0] as { type: string; detail: { context: string } };
    expect(event.type).toBe(CLOUD_SAVE_FAILED_EVENT);
    expect(event.detail.context).toBe('lưu kanji');
  });

  it('bắt cả lỗi ném ra (mất mạng)', async () => {
    stubWindow();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(runCloudWrite('x', write, { sleep: noSleep, retries: 0 })).resolves.toBe(false);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('notify: false thì không phát sự kiện', async () => {
    const dispatchEvent = stubWindow();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = vi.fn().mockResolvedValue(fail);
    await runCloudWrite('x', write, { sleep: noSleep, notify: false });
    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it('nhiều lần lỗi liên tiếp chỉ báo một lần', async () => {
    const dispatchEvent = stubWindow();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = vi.fn().mockResolvedValue(fail);
    await runCloudWrite('a', write, { sleep: noSleep, retries: 0 });
    await runCloudWrite('b', write, { sleep: noSleep, retries: 0 });
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
  });

  it('chạy được khi không có window (node)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = vi.fn().mockResolvedValue(fail);
    await expect(runCloudWrite('x', write, { sleep: noSleep })).resolves.toBe(false);
  });
});

describe('hàng đợi ghi lại', () => {
  afterEach(() => {
    dropPendingCloudWrites('');
    vi.restoreAllMocks();
  });

  const silent = { sleep: noSleep, retries: 0, notify: false };

  it('lỗi có khóa thì được giữ lại và ghi được khi flush', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = vi.fn().mockResolvedValueOnce(fail).mockResolvedValueOnce(ok);
    await runCloudWrite('x', write, { ...silent, key: 'u1|vocab:1' });
    expect(getPendingCloudWriteCount()).toBe(1);
    await flushPendingCloudWrites('u1');
    expect(write).toHaveBeenCalledTimes(2);
    expect(getPendingCloudWriteCount()).toBe(0);
  });

  it('flush chỉ ghi của đúng tài khoản', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = vi.fn().mockResolvedValue(fail);
    await runCloudWrite('x', write, { ...silent, key: 'u1|vocab:1' });
    await flushPendingCloudWrites('u2');
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('lần ghi mới thành công thì bỏ lần cũ đang chờ', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await runCloudWrite('x', () => Promise.resolve(fail), { ...silent, key: 'u1|vocab:1' });
    await runCloudWrite('x', () => Promise.resolve(ok), { ...silent, key: 'u1|vocab:1' });
    expect(getPendingCloudWriteCount()).toBe(0);
  });

  it('lần thử lại cũ không đè lần ghi mới hơn', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const oldWrite = vi.fn().mockResolvedValue(fail);
    let release = () => {};
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = runCloudWrite('x', oldWrite, {
      sleep: () => waiting,
      notify: false,
      key: 'u1|vocab:1',
    });
    await runCloudWrite('x', () => Promise.resolve(ok), { ...silent, key: 'u1|vocab:1' });
    release();
    await first;
    expect(oldWrite).toHaveBeenCalledTimes(1);
    expect(getPendingCloudWriteCount()).toBe(0);
  });

  it('xóa dữ liệu thì bỏ các lần ghi đang chờ cùng loại', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = () => Promise.resolve(fail);
    await runCloudWrite('x', write, { ...silent, key: 'u1|vocab:1' });
    await runCloudWrite('x', write, { ...silent, key: 'u1|kanji:a' });
    dropPendingCloudWrites('u1|vocab:');
    expect(getPendingCloudWriteCount()).toBe(1);
  });

  it('insert trùng khóa được coi là thành công khi yêu cầu', async () => {
    const duplicate = { error: { message: 'duplicate key', code: '23505' } };
    await expect(
      runCloudWrite('x', () => Promise.resolve(duplicate), { ...silent, duplicateIsSuccess: true }),
    ).resolves.toBe(true);
  });
});
