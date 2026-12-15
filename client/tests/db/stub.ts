import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export const A = '00000000-0000-0000-0000-00000000000a';
export const B = '00000000-0000-0000-0000-00000000000b';
export const C = '00000000-0000-0000-0000-00000000000c';
export const ADMIN = '00000000-0000-0000-0000-00000000000d';

export const SHORT_CODE = /^[2-9A-HJ-NP-Z]{8}$/;

export function readSql(path: string): string {
  return readFileSync(new URL(`../../../supabase/${path}`, import.meta.url), 'utf8');
}

/**
 * A throwaway Postgres with the parts of Supabase the migrations rely on:
 * the anon/authenticated roles, auth.users and auth.uid().
 */
export async function createDatabase(migrations: string[], setup = '') {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    create table public.profiles (id uuid primary key, role text, display_name text);
    create function public.is_admin_or_super() returns boolean language sql stable security definer
      set search_path = public
      as $$ select exists (select 1 from public.profiles where id = auth.uid() and role in ('ADMIN', 'SUPER_ADMIN')) $$;
    grant usage on schema public to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}'), ('${C}'), ('${ADMIN}');
    insert into public.profiles values ('${B}', 'USER', 'Binh'), ('${C}', 'USER', ''), ('${ADMIN}', 'ADMIN', 'Admin');
  `);
  // tables from schema.sql that a migration reads, kept to the columns it needs
  if (setup) await db.exec(setup);
  // every migration must be safe to run twice
  for (let round = 0; round < 2; round += 1) {
    for (const file of migrations) await db.exec(readSql(file));
  }
  return db;
}

export function session(db: PGlite) {
  return {
    /** Switches to a Supabase role, with auth.uid() returning `uid`. */
    as: async (role: 'anon' | 'authenticated', uid: string | null = null) => {
      await db.exec(`reset role; select set_config('test.uid', '${uid ?? ''}', false); set role ${role};`);
    },
    asOwner: () => db.exec('reset role'),
    rows: async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
      (await db.query<T>(sql, params)).rows,
    /** The error message, or null when the statement succeeded. */
    error: async (sql: string, params: unknown[] = []) => {
      try {
        await db.query(sql, params);
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : String(err);
      }
    },
  };
}
