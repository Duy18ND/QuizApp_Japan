import { describe, expect, it } from 'vitest';
import { A, ADMIN, B, createDatabase, session } from './stub';

const MIGRATION = 'migrations_manual/add_client_errors.sql';
const SETUP = `
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`;

describe('client_errors (add_client_errors.sql)', async () => {
  const db = await createDatabase([MIGRATION], SETUP);
  const { as, asOwner, rows, error } = session(db);

  const log = (message: string, stack: string | null = null, route: string | null = null, version: string | null = '1.2.0') =>
    error('select public.log_client_error($1, $2, $3, $4)', [message, stack, route, version]);
  const stored = async () =>
    rows<{ user_id: string; message: string; stack: string | null; route: string | null; app_version: string }>(
      'select user_id, message, stack, route, app_version from public.client_errors order by id',
    );
  const clear = async () => {
    await asOwner();
    await db.exec('delete from public.client_errors');
  };

  it('người đã đăng nhập ghi được lỗi của mình', async () => {
    await clear();
    await as('authenticated', A);
    expect(await log('TypeError: x is undefined', 'at f (app.js:1)', '/review', '1.2.0')).toBeNull();
    await asOwner();
    expect(await stored()).toEqual([
      { user_id: A, message: 'TypeError: x is undefined', stack: 'at f (app.js:1)', route: '/review', app_version: '1.2.0' },
    ]);
  });

  it('khách không ghi được', async () => {
    await clear();
    await as('anon', B);
    expect(await log('x')).toMatch(/permission denied/);
    await as('authenticated', B);
    await db.exec(`select set_config('test.uid', '', false)`);
    expect(await log('x')).toMatch(/not authenticated/);
  });

  it('user thường không đọc được lỗi, kể cả của chính mình; Admin đọc được', async () => {
    await clear();
    await as('authenticated', A);
    await log('lỗi của A');
    expect(await rows('select * from public.client_errors')).toEqual([]);
    await as('authenticated', B);
    expect(await rows('select * from public.client_errors')).toEqual([]);
    await as('authenticated', ADMIN);
    expect(await rows('select message from public.client_errors')).toEqual([{ message: 'lỗi của A' }]);
  });

  it('không ai ghi, sửa, xóa thẳng vào bảng, kể cả Admin', async () => {
    await clear();
    await as('authenticated', A);
    await log('có sẵn');
    for (const who of [A, ADMIN]) {
      await as('authenticated', who);
      expect(await error(`insert into public.client_errors (message) values ('giả')`)).toMatch(/permission denied/);
      expect(await error(`update public.client_errors set message = 'sửa'`)).toMatch(/permission denied/);
      expect(await error(`delete from public.client_errors`)).toMatch(/permission denied/);
    }
    await as('anon', null);
    expect(await error('select * from public.client_errors')).toMatch(/permission denied/);
  });

  it('vượt 20 lỗi mỗi giờ bị từ chối; người khác không bị ảnh hưởng', async () => {
    await clear();
    await as('authenticated', A);
    for (let n = 0; n < 20; n += 1) expect(await log(`lỗi ${n}`)).toBeNull();
    expect(await log('lỗi 21')).toMatch(/rate limit exceeded/);
    await as('authenticated', B);
    expect(await log('lỗi của B')).toBeNull();
    await asOwner();
    expect(await rows('select count(*)::int as n from public.client_errors where user_id = $1', [A])).toEqual([{ n: 20 }]);
  });

  it('lỗi của hơn 1 giờ trước không tính vào giới hạn', async () => {
    await clear();
    await as('authenticated', A);
    for (let n = 0; n < 20; n += 1) await log(`lỗi ${n}`);
    await asOwner();
    await db.exec(`update public.client_errors set created_at = now() - interval '61 minutes' where user_id = '${A}'`);
    await as('authenticated', A);
    expect(await log('lỗi mới')).toBeNull();
  });

  it('xóa email khỏi message, stack và route', async () => {
    await clear();
    await as('authenticated', A);
    await log(
      'Không gửi được tới an.nguyen+test@mail.example.co.uk và b@c.vn',
      'at send (https://x/y?email=duy@gmail.com)',
      '/profile/duy@gmail.com',
    );
    await asOwner();
    const [row] = await stored();
    expect(row.message).toBe('Không gửi được tới [email] và [email]');
    expect(row.stack).toBe('at send (https://x/y)');
    expect(row.route).toBe('/profile/[email]');
    expect(JSON.stringify(row)).not.toMatch(/@/);
  });

  it('email nằm sát chỗ cắt không để lại nửa địa chỉ', async () => {
    await clear();
    await as('authenticated', A);
    // Email bắt đầu ở ký tự 495 của message: nếu cắt trước khi làm sạch thì còn lại "name@exa"
    await log(`${'x'.repeat(494)} name@example.com`);
    await asOwner();
    const [row] = await stored();
    expect(row.message).not.toMatch(/@/);
    expect(row.message.length).toBeLessThanOrEqual(500);
  });

  it('xóa token, mật khẩu, email mã hóa và phần sau ? của URL, giữ số dòng', async () => {
    await clear();
    await as('authenticated', A);
    await log(
      'fetch failed eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc password=hunter2 & user a%40b.com',
      'at f (https://x.io/a.js?apikey=SECRET123:10:5)\n at g (https://x.io/#access_token=SECRET456) refresh_token=SECRET789',
    );
    await asOwner();
    const [row] = await stored();
    expect(row.message).toBe('fetch failed [token] password=[token] & user [email]');
    expect(row.stack).toBe('at f (https://x.io/a.js:10:5)\n at g (https://x.io/) refresh_token=[token]');
    expect(JSON.stringify(row)).not.toMatch(/SECRET|hunter2|eyJ/);
  });

  it('người dùng không gọi thẳng được hàm làm sạch', async () => {
    await as('authenticated', A);
    expect(await error(`select public.scrub_client_text('x')`)).toMatch(/permission denied/);
  });

  it('toàn hệ thống tối đa 500 lỗi mỗi giờ; lỗi quá 30 ngày bị xóa', async () => {
    await clear();
    await db.exec(
      `insert into public.client_errors (message, created_at) select 'cũ ' || n, now() - interval '31 days' from generate_series(1, 3) n;
       insert into public.client_errors (message) select 'đầy ' || n from generate_series(1, 499) n;`,
    );
    await as('authenticated', A);
    expect(await log('thứ 500')).toBeNull();
    expect(await log('thứ 501')).toMatch(/error log is full/);
    await asOwner();
    expect(await rows('select count(*)::int as n from public.client_errors')).toEqual([{ n: 500 }]);
  });

  it('cắt độ dài và bỏ phần sau dấu ? của route', async () => {
    await clear();
    await as('authenticated', A);
    await log('m'.repeat(900), 's'.repeat(5000), `/review?token=abc&x=${'y'.repeat(500)}`, 'v'.repeat(50));
    await log('ok', null, `/${'r'.repeat(600)}`);
    await asOwner();
    const [first, second] = await stored();
    expect(first.message).toHaveLength(500);
    expect(first.stack).toHaveLength(2000);
    expect(first.route).toBe('/review');
    expect(first.app_version).toHaveLength(20);
    expect(second.route).toHaveLength(200);
  });

  it('message rỗng bị từ chối', async () => {
    await clear();
    await as('authenticated', A);
    expect(await log('')).toMatch(/message required/);
    expect(await log('   ')).toMatch(/message required/);
    expect(await error('select public.log_client_error(null)')).toMatch(/message required/);
  });

  it('xóa tài khoản giữ lại lỗi nhưng bỏ user_id', async () => {
    await clear();
    await asOwner();
    await db.exec(`insert into auth.users values ('00000000-0000-0000-0000-0000000000ee')`);
    await as('authenticated', '00000000-0000-0000-0000-0000000000ee');
    await log('lỗi trước khi xóa');
    await asOwner();
    await db.exec(`delete from auth.users where id = '00000000-0000-0000-0000-0000000000ee'`);
    expect(await rows('select user_id, message from public.client_errors')).toEqual([
      { user_id: null, message: 'lỗi trước khi xóa' },
    ]);
  });

  it('chạy lại migration khi đã có dữ liệu thì giữ nguyên dữ liệu', async () => {
    await clear();
    await as('authenticated', A);
    await log('còn mãi');
    await asOwner();
    await db.exec((await import('./stub')).readSql(MIGRATION));
    expect(await rows('select message from public.client_errors')).toEqual([{ message: 'còn mãi' }]);
  });
});
