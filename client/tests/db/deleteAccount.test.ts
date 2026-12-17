import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { A, ADMIN, B, readSql, session } from './stub';

/** Chạy schema.sql thật rồi tới mọi migration, để test đúng các khóa ngoại và trigger đang dùng. */
const FILES = [
  'schema.sql',
  'migrations_manual/add_user_reminders_columns.sql',
  'migrations_manual/add_site_visits_stats.sql',
  'migrations_manual/allow_review_without_attempts.sql',
  'migrations_manual/add_shared_roadmaps.sql',
  'migrations_manual/add_roadmap_members.sql',
  'migrations_manual/add_roadmap_level_counts.sql',
  'migrations_manual/add_community_counters.sql',
  'migrations_manual/add_srs_tables.sql',
  'migrations_manual/add_smart_reminder_columns.sql',
  'migrations_manual/add_client_errors.sql',
  'migrations_manual/add_tutor_nudges.sql',
];

const CODE_A = 'AAAAAAAA';
const CODE_B = 'BBBBBBBB';

/** Mỗi bảng có dữ liệu cá nhân: một dòng của người `uid`. Thêm bảng mới thì thêm vào đây. */
const seedFor = (uid: string, code: string): Record<string, string> => ({
  user_progress: `insert into user_progress (user_id, item_type, item_id) values ('${uid}', 'vocab', 'v1')`,
  quiz_attempts: `insert into quiz_attempts (user_id, quiz_type, level) values ('${uid}', 'vocab', 'N5')`,
  audit_logs: `insert into audit_logs (actor_id, action, entity_type, entity_id) values ('${uid}', 'X', 'unit', 'u1')`,
  user_reminders: `insert into user_reminders (user_id) values ('${uid}')`,
  user_push_subscriptions: `insert into user_push_subscriptions (user_id, endpoint, p256dh, auth)
    values ('${uid}', 'https://push.example/${code}', 'k', 'a')`,
  app_reviews: `insert into app_reviews (user_id, author_name, rating, comment) values ('${uid}', 'Ten', 5, 'Hay')`,
  shared_roadmaps: `insert into shared_roadmaps (code, owner_id, source_id, payload) values ('${code}', '${uid}', 's1', '{}')`,
  srs_cards: `insert into srs_cards (user_id, card_type, item_id, state, stability, difficulty, learning_step,
      scheduled_days, reps, lapses, due_at, last_review_at)
    values ('${uid}', 'vocab', 'v1', 'review', 1, 5, 0, 1, 1, 0, now(), now())`,
  srs_review_logs: `insert into srs_review_logs (id, user_id, card_type, item_id, rating, reviewed_at)
    values (gen_random_uuid(), '${uid}', 'vocab', 'v1', 3, now())`,
  client_errors: `insert into client_errors (user_id, message) values ('${uid}', 'loi')`,
});

async function createRealDatabase() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text,
      raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}',
      created_at timestamptz default now(), last_sign_in_at timestamptz, encrypted_password text
    );
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    -- auth.admin.deleteUser() xóa bằng vai trò này; nó không có quyền gì trên các bảng public
    create role supabase_auth_admin nologin;
    grant usage on schema auth to supabase_auth_admin;
    grant select, delete on auth.users to supabase_auth_admin;
  `);
  for (const file of FILES) await db.exec(readSql(file));
  await db.exec(`
    insert into auth.users (id, email) values
      ('${A}', 'a@example.com'), ('${B}', 'b@example.com'), ('${ADMIN}', 'admin@example.com');
    update public.profiles set role = 'SUPER_ADMIN' where id = '${ADMIN}';
  `);
  for (const [uid, code] of [[A, CODE_A], [B, CODE_B]]) {
    for (const sql of Object.values(seedFor(uid, code))) await db.exec(sql);
  }
  await db.exec(`
    -- A học lộ trình của B, B học lộ trình của A
    insert into shared_roadmap_members (code, user_id, display_name) values
      ('${CODE_B}', '${A}', 'A'), ('${CODE_A}', '${B}', 'B');
    -- mỗi gia sư nhắc học viên của mình một lần
    insert into tutor_nudges (code, learner_id, tutor_id, study_day) values
      ('${CODE_B}', '${A}', '${B}', current_date), ('${CODE_A}', '${B}', '${A}', current_date);
    -- mỗi người bấm "hữu ích" cho cả hai đánh giá, kể cả của chính mình
    insert into app_review_votes (review_id, user_id)
      select r.id, u.id from app_reviews r cross join auth.users u where u.id in ('${A}', '${B}');
  `);
  return db;
}

interface UserForeignKey {
  table_name: string;
  column_name: string;
  on_delete: 'c' | 'n' | string;
}

describe('xóa tài khoản (FR-78)', () => {
  let db: PGlite;
  let api: ReturnType<typeof session>;
  let foreignKeys: UserForeignKey[];

  const deleteUser = async (uid: string) => {
    await db.exec('set role supabase_auth_admin');
    const error = await api.error('delete from auth.users where id = $1', [uid]);
    await api.asOwner();
    return error;
  };

  const countOf = async (fk: Pick<UserForeignKey, 'table_name' | 'column_name'>, uid: string) =>
    Number(
      (await api.rows<{ n: number }>(`select count(*) as n from public.${fk.table_name} where ${fk.column_name} = $1`, [uid]))[0].n,
    );

  beforeAll(async () => {
    db = await createRealDatabase();
    api = session(db);
    foreignKeys = await api.rows<UserForeignKey>(`
      select c.conrelid::regclass::text as table_name, a.attname as column_name, c.confdeltype::text as on_delete
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
      order by 1, 2`);
  }, 60_000);

  it('mọi bảng trỏ về người dùng đều tự xóa dòng, riêng hai bảng nhật ký chỉ bỏ tên người', () => {
    const setNull = foreignKeys.filter((fk) => fk.on_delete === 'n').map((fk) => fk.table_name);
    const cascade = foreignKeys.filter((fk) => fk.on_delete === 'c').map((fk) => fk.table_name);
    expect(setNull).toEqual(['audit_logs', 'client_errors']);
    expect(cascade).toEqual([
      'app_review_votes', 'app_reviews', 'profiles', 'quiz_attempts', 'shared_roadmap_members',
      'shared_roadmaps', 'srs_cards', 'srs_review_logs', 'tutor_nudges', 'tutor_nudges', 'user_progress', 'user_push_subscriptions', 'user_reminders',
    ]);
    expect(foreignKeys).toHaveLength(setNull.length + cascade.length);
  });

  it('cột nào tên user_id, owner_id, actor_id cũng có khóa ngoại về người dùng', async () => {
    const columns = await api.rows<{ key: string }>(`
      select table_name || '.' || column_name as key from information_schema.columns
      where table_schema = 'public' and column_name in ('user_id', 'owner_id', 'actor_id') order by 1`);
    const covered = new Set(foreignKeys.map((fk) => `${fk.table_name}.${fk.column_name}`));
    expect(columns.length).toBeGreaterThan(0);
    expect(columns.map((c) => c.key).filter((key) => !covered.has(key))).toEqual([]);
  });

  it('xóa A: không bảng nào còn dòng của A, dữ liệu của B giữ nguyên', async () => {
    for (const fk of foreignKeys) expect([fk.table_name, await countOf(fk, A)]).not.toEqual([fk.table_name, 0]);
    const ofB = async () => Promise.all(foreignKeys.map(async (fk) => [fk.table_name, await countOf(fk, B)] as const));
    const before = new Map(await ofB());

    expect(await deleteUser(A)).toBeNull();

    for (const fk of foreignKeys) expect([fk.table_name, await countOf(fk, A)]).toEqual([fk.table_name, 0]);

    // B chỉ mất phần gắn với A: phiếu cho đánh giá của A, báo cáo trong lộ trình A đã chia sẻ, và lời nhắc giữa hai người
    const after = new Map(await ofB());
    expect(after.get('app_review_votes')).toBe(1);
    expect(after.get('shared_roadmap_members')).toBe(0);
    expect(after.get('tutor_nudges')).toBe(0);
    const linkedToA = new Set(['app_review_votes', 'shared_roadmap_members', 'tutor_nudges']);
    for (const [table, count] of before) {
      if (!linkedToA.has(table)) {
        expect([table, after.get(table)]).toEqual([table, count]);
      }
    }
    const [review] = await api.rows<{ helpful_count: number }>(`select helpful_count from app_reviews where user_id = '${B}'`);
    expect(review.helpful_count).toBe(1);
  });

  it('không còn email hay id của A ở bất kỳ bảng nào', async () => {
    const tables = await api.rows<{ name: string }>(
      `select table_name as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`,
    );
    const leftovers: string[] = [];
    for (const { name } of tables) {
      const hits = await api.rows(`select 1 from public.${name} t where t::text like $1 or t::text like $2 limit 1`, [
        `%${A}%`,
        '%a@example.com%',
      ]);
      if (hits.length > 0) leftovers.push(name);
    }
    expect(leftovers).toEqual([]);
  });

  it('không xóa được SUPER_ADMIN cuối cùng; có người thứ hai thì được', async () => {
    expect(await deleteUser(ADMIN)).toContain('last SUPER_ADMIN');
    await db.exec(`update public.profiles set role = 'SUPER_ADMIN' where id = '${B}'`);
    expect(await deleteUser(ADMIN)).toBeNull();
  });
});
