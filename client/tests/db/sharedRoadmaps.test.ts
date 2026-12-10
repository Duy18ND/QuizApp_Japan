import { describe, expect, it } from 'vitest';
import { A, ADMIN, B, SHORT_CODE, createDatabase, session } from './stub';

const payload = (id: string, at: number, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ v: 2, i: id, at, n: 'Lop', ...extra });

describe('short share codes (add_shared_roadmaps.sql)', async () => {
  const db = await createDatabase(['migrations_manual/add_shared_roadmaps.sql']);
  // Supabase grants table rights to both roles by default; RLS is what protects the rows
  await db.exec('grant select, insert, update, delete on public.shared_roadmaps to anon, authenticated;');
  const { as, asOwner, rows, error } = session(db);
  const publish = async (id: string, at: number, extra: Record<string, unknown> = {}) =>
    (await rows<{ c: string }>('select public.publish_shared_roadmap($1::jsonb) as c', [payload(id, at, extra)]))[0].c;
  const count = async (where = 'true') =>
    (await rows<{ n: number }>(`select count(*)::int as n from public.shared_roadmaps where ${where}`))[0].n;

  let first = '';

  it('gives a roadmap one code that survives republishing', async () => {
    await as('authenticated', A);
    first = await publish('custom-1', 1);
    expect(first).toMatch(SHORT_CODE);
    expect(await publish('custom-1', 2, { n: 'Moi' })).toBe(first);
    expect(await count()).toBe(1);
    expect(await publish('custom-2', 1)).not.toBe(first);
  });

  it.each([
    ['null', null],
    ['an array', '[]'],
    ['version 1', JSON.stringify({ v: 1, i: 'x', at: 1, n: 'a' })],
    ['no id', JSON.stringify({ v: 2, at: 1, n: 'a' })],
    ['a bad id', payload('a b', 1)],
    ['no time', JSON.stringify({ v: 2, i: 'x', n: 'a' })],
    ['more than 1 MB', payload('big', 1, { x: 'a'.repeat(1_100_000) })],
  ])('rejects a payload with %s', async (_name, body) => {
    await as('authenticated', A);
    expect(await error('select public.publish_shared_roadmap($1::jsonb)', [body])).not.toBeNull();
  });

  it('lets another account read by code, but not list, change or delete', async () => {
    await as('authenticated', B);
    const typed = first.slice(0, 4).toLowerCase() + '-' + first.slice(4);
    const [{ g }] = await rows<{ g: { code: string; payload: { n: string } } | null }>(
      'select public.get_shared_roadmap($1) as g',
      [typed],
    );
    expect(g?.code).toBe(first);
    expect(g?.payload.n).toBe('Moi');
    expect((await rows<{ g: unknown }>(`select public.get_shared_roadmap('ZZZZZZZZ') as g`))[0].g).toBeNull();
    expect(await rows('select * from public.shared_roadmaps')).toHaveLength(0);
    expect(await error(`insert into public.shared_roadmaps values ('ABCDEFGH', $1, 'x', '{}')`, [B])).not.toBeNull();
    await rows(`update public.shared_roadmaps set payload = '{}'`);
    await rows('delete from public.shared_roadmaps');
    await publish('custom-1', 1);
    await as('authenticated', A);
    expect(await count()).toBe(2);
  });

  it('refuses visitors who are not signed in', async () => {
    await as('anon');
    expect(await error('select public.get_shared_roadmap($1)', [first])).not.toBeNull();
    expect(await error('select public.publish_shared_roadmap($1::jsonb)', [payload('x', 1)])).not.toBeNull();
    expect(await rows('select * from public.shared_roadmaps')).toHaveLength(0);
  });

  it('lets the author delete and an admin see every code', async () => {
    await as('authenticated', A);
    const [second] = (await rows<{ code: string }>('select code from public.shared_roadmaps where code <> $1', [first])).map(
      (r) => r.code,
    );
    await rows('delete from public.shared_roadmaps where code = $1', [second]);
    expect(await count('owner_id = auth.uid()')).toBe(1);
    await as('authenticated', ADMIN);
    expect(await count()).toBe(2);
  });

  it('limits an account to 50 codes but still allows updates', async () => {
    await as('authenticated', ADMIN);
    for (let i = 0; i < 50; i += 1) await publish('bulk-' + i, 1);
    expect(await error('select public.publish_shared_roadmap($1::jsonb)', [payload('bulk-x', 1)])).not.toBeNull();
    expect(await publish('bulk-3', 9)).toMatch(SHORT_CODE);
    const codes = (await rows<{ code: string }>('select code from public.shared_roadmaps')).map((r) => r.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('removes the codes when the account is deleted', async () => {
    await asOwner();
    await db.exec(`delete from auth.users where id = '${ADMIN}'`);
    expect(await count(`owner_id = '${ADMIN}'`)).toBe(0);
  });
});
