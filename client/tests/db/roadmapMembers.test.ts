import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { A, ADMIN, B, C, createDatabase, readSql, session } from './stub';

describe('learner reports and tutor notes (add_roadmap_members.sql)', async () => {
  const db = await createDatabase(['migrations_manual/add_shared_roadmaps.sql', 'migrations_manual/add_roadmap_members.sql']);
  await db.exec(
    'grant select, insert, update, delete on public.shared_roadmaps, public.shared_roadmap_members to anon, authenticated;',
  );
  const { as, asOwner, rows, error } = session(db);
  const publish = async (id: string, at: number, name = 'Lop') =>
    (await rows<{ c: string }>('select public.publish_shared_roadmap($1::jsonb) as c', [JSON.stringify({ v: 2, i: id, at, n: name })]))[0]
      .c;
  const save = async (code: string, report: unknown, join: boolean) =>
    (await rows<{ r: boolean }>('select public.save_roadmap_report($1, $2::jsonb, $3) as r', [code, JSON.stringify(report), join]))[0].r;
  const versionOf = async (code: string) =>
    (await rows<{ a: number }>(`select (payload->>'at')::int as a from public.shared_roadmaps where code = $1`, [code]))[0].a;
  const members = () => rows<{ user_id: string; display_name: string; report: Record<string, number> }>(
    'select * from public.shared_roadmap_members',
  );

  let code = '';

  it('bumps the version only when the roadmap changed', async () => {
    await as('authenticated', A);
    code = await publish('custom-1', 1);
    expect(await publish('custom-1', 2)).toBe(code);
    expect(await versionOf(code)).toBe(1);
    await publish('custom-1', 3, 'Moi');
    expect(await versionOf(code)).toBe(3);
    expect(await error(`select public.save_roadmap_report($1, '{}'::jsonb, true)`, [code])).not.toBeNull();
  });

  it('lets a learner join once, then update, with the name from their profile', async () => {
    await as('authenticated', B);
    expect(await save(code, { x: 1 }, false)).toBe(false);
    expect(await save(code, { x: 2 }, true)).toBe(true);
    expect(await save(code, { x: 3 }, false)).toBe(true);
    const mine = await members();
    expect(mine).toHaveLength(1);
    expect(mine[0].display_name).toBe('Binh');
    expect(mine[0].report.x).toBe(3);
  });

  it('rejects unknown codes, bad reports and direct writes', async () => {
    await as('authenticated', B);
    expect(await error(`select public.save_roadmap_report('ZZZZZZZZ', '{}'::jsonb, true)`)).not.toBeNull();
    expect(await error(`select public.save_roadmap_report($1, '[1]'::jsonb, true)`, [code])).not.toBeNull();
    expect(
      await error('select public.save_roadmap_report($1, $2::jsonb, false)', [code, JSON.stringify({ a: 'x'.repeat(70000) })]),
    ).not.toBeNull();
    expect(
      await error(`insert into public.shared_roadmap_members (code, user_id, display_name) values ($1, $2, 'fake')`, [code, C]),
    ).not.toBeNull();
    await rows(`update public.shared_roadmap_members set display_name = 'hack'`);
    expect((await members())[0].display_name).toBe('Binh');
  });

  it('shows each learner only their own row, and no one else but the author', async () => {
    await as('authenticated', C);
    await save(code, { y: 1 }, true);
    const own = await members();
    expect(own).toHaveLength(1);
    expect(own[0].user_id).toBe(C);
    expect(own[0].display_name).toBe('Học viên');
    await rows('delete from public.shared_roadmap_members where user_id = $1', [B]);
    await as('authenticated', ADMIN);
    expect(await members()).toHaveLength(0);
    await rows('delete from public.shared_roadmap_members');
    await as('anon');
    expect(await members()).toHaveLength(0);
    expect(await error(`select public.save_roadmap_report($1, '{}'::jsonb, true)`, [code])).not.toBeNull();
    await as('authenticated', A);
    expect(await members()).toHaveLength(2);
  });

  it('keeps a removed learner out, lets a learner leave, and clears reports when sharing stops', async () => {
    await as('authenticated', A);
    await rows('delete from public.shared_roadmap_members where user_id = $1', [C]);
    await as('authenticated', C);
    expect(await save(code, { y: 2 }, false)).toBe(false);
    await as('authenticated', B);
    await rows('delete from public.shared_roadmap_members where user_id = auth.uid()');
    expect(await members()).toHaveLength(0);
    await save(code, {}, true);
    await as('authenticated', A);
    await rows('delete from public.shared_roadmaps where code = $1', [code]);
    await asOwner();
    expect(await members()).toHaveLength(0);
  });

  it('lets only the author write a note, which the learner reads but cannot change', async () => {
    const note = async (target: string, text: string) =>
      (await rows<{ r: boolean }>('select public.set_roadmap_member_note($1, $2, $3) as r', [noteCode, target, text]))[0].r;
    await as('authenticated', A);
    const noteCode = await publish('custom-n', 1);
    await as('authenticated', B);
    await save(noteCode, { z: 1 }, true);
    expect(await note(B, 'tu hack')).toBe(false);
    await as('authenticated', C);
    expect(await note(B, 'la')).toBe(false);
    await as('authenticated', A);
    expect(await note(B, '  Lam tot  ')).toBe(true);
    expect(await error('select public.set_roadmap_member_note($1, $2, $3)', [noteCode, B, 'x'.repeat(501)])).not.toBeNull();
    expect(await note(C, 'khong co')).toBe(false);

    await as('authenticated', B);
    const read = () =>
      rows<{ tutor_note: string; tutor_note_at: string | null }>(
        'select tutor_note, tutor_note_at from public.shared_roadmap_members where code = $1',
        [noteCode],
      );
    expect((await read())[0].tutor_note).toBe('Lam tot');
    expect((await read())[0].tutor_note_at).not.toBeNull();
    await save(noteCode, { z: 2 }, false);
    expect((await read())[0].tutor_note).toBe('Lam tot');
    await rows(`update public.shared_roadmap_members set tutor_note = 'sua' where code = $1`, [noteCode]);
    expect((await read())[0].tutor_note).toBe('Lam tot');
    await as('anon');
    expect(await error('select public.set_roadmap_member_note($1, $2, $3)', [noteCode, B, 'x'])).not.toBeNull();
  });
});

describe('schema.sql', () => {
  it('applies the sharing sections on a fresh database', async () => {
    const schema = readSql('schema.sql');
    const fresh = new PGlite();
    await fresh.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
      create function public.is_admin_or_super() returns boolean language sql as $$ select false $$;
      create table public.profiles (id uuid, display_name text);
    `);
    await expect(fresh.exec(schema.slice(schema.indexOf('-- 12. SHORT')))).resolves.toBeDefined();
  });
});
