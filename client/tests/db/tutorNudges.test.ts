import { describe, expect, it } from 'vitest';
import { A, ADMIN, B, C, createDatabase, readSql, session } from './stub';

/** Gia sư nhắc học viên (FR-76): A là gia sư, B và C là học viên. */
describe('tutor nudges (add_tutor_nudges.sql)', async () => {
  const db = await createDatabase(
    [
      'migrations_manual/add_shared_roadmaps.sql',
      'migrations_manual/add_roadmap_members.sql',
      'migrations_manual/add_tutor_nudges.sql',
    ],
    // chỉ các cột của user_reminders mà migration đọc
    'create table public.user_reminders (user_id uuid primary key, timezone text);',
  );
  await db.exec(`
    grant select, insert, update, delete on public.shared_roadmaps, public.shared_roadmap_members, public.tutor_nudges
      to anon, authenticated;
  `);
  const { as, asOwner, rows, error } = session(db);

  const publish = async (id: string) =>
    (await rows<{ c: string }>('select public.publish_shared_roadmap($1::jsonb) as c', [JSON.stringify({ v: 2, i: id, at: 1, n: 'Lop' })]))[0]
      .c;
  const join = (code: string) => rows('select public.save_roadmap_report($1, $2::jsonb, true)', [code, '{}']);
  const nudge = (code: string, learner: string) => error('select public.send_tutor_nudge($1, $2)', [code, learner]);
  const allow = async (code: string, value: boolean | null) =>
    (await rows<{ r: boolean }>('select public.set_tutor_nudges($1, $2) as r', [code, value]))[0].r;
  const nudgesOf = (learner: string) =>
    rows<{ code: string; tutor_id: string; study_day: string; pushed_at: string | null }>(
      'select code, tutor_id, study_day::text as study_day, pushed_at from public.tutor_nudges where learner_id = $1',
      [learner],
    );

  await as('authenticated', A);
  const code = await publish('custom-1');
  await as('authenticated', C);
  const otherCode = await publish('custom-c');
  await as('authenticated', B);
  await join(code);

  it('lets the owner nudge a member once per study day', async () => {
    await as('authenticated', A);
    expect(await nudge(code, B)).toBeNull();
    expect(await nudge(code, B)).toContain('already nudged today');
    await asOwner();
    const saved = await nudgesOf(B);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ code, tutor_id: A, pushed_at: null });
  });

  it('uses the learner study day: 4:00 in their own time zone', async () => {
    await asOwner();
    await db.exec(`insert into public.user_reminders values ('${B}', 'Pacific/Kiritimati')`);
    const [{ expected }] = await rows<{ expected: string }>(
      `select (((now() at time zone 'Pacific/Kiritimati') - interval '4 hours')::date)::text as expected`,
    );
    await rows('delete from public.tutor_nudges');
    await as('authenticated', A);
    expect(await nudge(code, B)).toBeNull();
    await asOwner();
    expect((await nudgesOf(B))[0].study_day).toBe(expected);
    await db.exec(`update public.user_reminders set timezone = 'Not/AZone' where user_id = '${B}'`);
    const [{ fallback }] = await rows<{ fallback: string }>(
      `select (((now() at time zone 'Asia/Ho_Chi_Minh') - interval '4 hours')::date)::text as fallback`,
    );
    await rows('delete from public.tutor_nudges');
    await as('authenticated', A);
    expect(await nudge(code, B)).toBeNull();
    await asOwner();
    expect((await nudgesOf(B))[0].study_day).toBe(fallback);
  });

  it('refuses another code owner, a non-member, the learner and anon', async () => {
    await asOwner();
    await rows('delete from public.tutor_nudges');
    await as('authenticated', C);
    expect(await nudge(code, B)).toContain('not roadmap owner');
    expect(await nudge(otherCode, B)).toContain('not a member');
    await as('authenticated', A);
    expect(await nudge(code, C)).toContain('not a member');
    expect(await nudge('ZZZZZZZZ', B)).toContain('not roadmap owner');
    await as('authenticated', B);
    expect(await nudge(code, B)).toContain('not roadmap owner');
    await as('authenticated', ADMIN);
    expect(await nudge(code, B)).toContain('not roadmap owner');
    await as('anon');
    expect(await nudge(code, B)).not.toBeNull();
    await asOwner();
    expect(await nudgesOf(B)).toHaveLength(0);
  });

  it('lets only the learner turn nudges off, and then refuses them', async () => {
    await as('authenticated', A);
    expect(await allow(code, false)).toBe(false);
    await as('authenticated', C);
    expect(await allow(code, false)).toBe(false);
    await as('authenticated', B);
    expect(await error('select public.set_tutor_nudges($1, null)', [code])).toContain('invalid value');
    expect(await allow(code, false)).toBe(true);
    await rows('update public.shared_roadmap_members set allow_tutor_nudges = true where code = $1', [code]);

    await as('authenticated', A);
    expect(await nudge(code, B)).toContain('nudges disabled');
    await as('authenticated', B);
    expect(await allow(code, true)).toBe(true);
    await as('authenticated', A);
    expect(await nudge(code, B)).toBeNull();
    await as('anon');
    expect(await error('select public.set_tutor_nudges($1, true)', [code])).not.toBeNull();
  });

  it('shows nudges only to their learner, and nobody writes them directly', async () => {
    await as('authenticated', B);
    expect(await nudgesOf(B)).toHaveLength(1);
    await rows('update public.tutor_nudges set pushed_at = now()');
    await rows('delete from public.tutor_nudges');
    expect(
      await error('insert into public.tutor_nudges (code, learner_id, tutor_id, study_day) values ($1, $2, $3, current_date + 1)', [
        code,
        B,
        A,
      ]),
    ).not.toBeNull();
    for (const who of [A, C, ADMIN]) {
      await as('authenticated', who);
      expect(await rows('select * from public.tutor_nudges')).toHaveLength(0);
    }
    await as('anon');
    expect(await rows('select * from public.tutor_nudges')).toHaveLength(0);
    await asOwner();
    const [saved] = await nudgesOf(B);
    expect(saved.pushed_at).toBeNull();
  });

  it('drops nudges when the learner leaves or the code stops being shared', async () => {
    await as('authenticated', B);
    await rows('delete from public.shared_roadmap_members where user_id = auth.uid()');
    await asOwner();
    expect(await nudgesOf(B)).toHaveLength(0);

    await as('authenticated', B);
    await join(code);
    const [{ allowed }] = await rows<{ allowed: boolean }>(
      'select allow_tutor_nudges as allowed from public.shared_roadmap_members where code = $1',
      [code],
    );
    expect(allowed).toBe(true);
    await as('authenticated', A);
    expect(await nudge(code, B)).toBeNull();
    await rows('delete from public.shared_roadmaps where code = $1', [code]);
    await asOwner();
    expect(await nudgesOf(B)).toHaveLength(0);
  });

  it('hides existing nudges after opting out, keeps once-per-day on opt-back-in, and is idempotent', async () => {
    await as('authenticated', A);
    const freshCode = await publish('custom-2');
    await as('authenticated', B);
    await join(freshCode);
    await as('authenticated', A);
    expect(await nudge(freshCode, B)).toBeNull();

    // Tắt nhắc sau khi đã bị nhắc -> RLS ẩn nhắc với học viên, nhưng bật lại vẫn giữ giới hạn 1 lần/ngày
    await as('authenticated', B);
    expect(await nudgesOf(B)).toHaveLength(1);
    expect(await allow(freshCode, false)).toBe(true);
    expect(await nudgesOf(B)).toHaveLength(0);
    expect(await allow(freshCode, true)).toBe(true);
    expect(await nudgesOf(B)).toHaveLength(1);
    await as('authenticated', A);
    expect(await nudge(freshCode, B)).toContain('already nudged today');

    // Chạy lại migration lần 2 không lỗi (tiêu chí nghiệm thu SRS)
    await asOwner();
    await expect(db.exec(readSql('migrations_manual/add_tutor_nudges.sql'))).resolves.toBeDefined();
  });
});
