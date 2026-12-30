import type { BrowserContext, Route } from '@playwright/test';

export const MOCK_SUPABASE_ORIGIN = 'http://127.0.0.1:54321';
export const MOCK_APP_ORIGINS = new Set(['http://127.0.0.1:5198', 'http://localhost:5198']);
const AUTH_STORAGE_KEY = 'nihonmaster_sb_auth_v1';

export interface MockUser {
  id: string;
  email: string;
  displayName: string;
  studyLevel: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  metadata: Record<string, unknown>;
}

export interface StoredSharedRoadmap {
  code: string;
  owner_id: string;
  source_id: string;
  payload: Record<string, unknown>;
  updated_at: string;
}

export interface StoredMemberRow {
  code: string;
  user_id: string;
  display_name: string;
  report: Record<string, unknown>;
  updated_at: string;
  tutor_note: string;
  tutor_note_at: string | null;
  allow_tutor_nudges: boolean;
}

export interface StoredNudgeRow {
  code: string;
  learner_id: string;
  tutor_id: string;
  study_day: string;
  created_at: string;
}

export const TUTOR_USER: MockUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'giasu@example.test',
  displayName: 'Gia sư Lan',
  studyLevel: 'N5',
  metadata: {
    display_name: 'Gia sư Lan',
    study_level: 'N5',
  },
};

export const LEARNER_USER: MockUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'hocvien@example.test',
  displayName: 'Học viên Minh',
  studyLevel: 'N5',
  metadata: {
    display_name: 'Học viên Minh',
    study_level: 'N5',
  },
};

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const CORS_HEADERS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type, accept, prefer',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

function toBase64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function makeFakeJwt(user: MockUser): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      sub: user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email,
      iat: nowSec,
      exp: nowSec + 86_400,
    }),
  );
  return `${header}.${payload}.mock-signature`;
}

function decodeJwtSub(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+([^.\s]+)\.([^.\s]+)\.[^.\s]+$/i.exec(authHeader.trim());
  if (!match) return null;
  try {
    const padded = match[2].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as { sub?: unknown };
    return typeof json.sub === 'string' ? json.sub : null;
  } catch {
    return null;
  }
}

function buildSupabaseUser(user: MockUser): Record<string, unknown> {
  return {
    id: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: '2026-01-01T00:00:00.000Z',
    phone: '',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { ...user.metadata },
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: new Date().toISOString(),
  };
}

function buildSupabaseSession(user: MockUser): Record<string, unknown> {
  const expiresAt = Math.floor(Date.now() / 1000) + 86_400;
  return {
    access_token: makeFakeJwt(user),
    token_type: 'bearer',
    expires_in: 86_400,
    expires_at: expiresAt,
    refresh_token: `mock-refresh-${user.id}`,
    user: buildSupabaseUser(user),
  };
}

function eqFilter(value: string | null): string | null {
  if (!value) return null;
  return value.startsWith('eq.') ? value.slice(3) : null;
}

function generateShortCode(seed: number): string {
  const fixed = ['K7QM3XPA', 'N8RV4YWB', 'P9SW5ZXC', 'Q2TX6AYD'];
  if (seed < fixed.length) return fixed[seed];
  let n = seed + 100_000;
  let out = '';
  for (let i = 0; i < 8; i += 1) {
    out += CODE_ALPHABET[n % CODE_ALPHABET.length];
    n = Math.floor(n / CODE_ALPHABET.length) + i * 7 + 3;
  }
  return out;
}

function jsonReply(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({
    status,
    headers: { ...CORS_HEADERS, 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  });
}

function respondPostgrestRows(route: Route, rows: Record<string, unknown>[]): Promise<void> {
  const accept = (route.request().headers()['accept'] ?? '').toLowerCase();
  const wantsObject = accept.includes('application/vnd.pgrst.object+json');
  if (wantsObject) {
    if (rows.length === 0) {
      return jsonReply(route, 406, {
        code: 'PGRST116',
        details: 'The result contains 0 rows',
        hint: null,
        message: 'JSON object requested, multiple (or no) rows returned',
      });
    }
    return jsonReply(route, 200, rows[0]);
  }
  return jsonReply(route, 200, rows);
}

export interface MockSupabaseServer {
  readonly users: Map<string, MockUser>;
  readonly sharedRoadmaps: Map<string, StoredSharedRoadmap>;
  readonly members: Map<string, StoredMemberRow>;
  readonly nudges: StoredNudgeRow[];
  readonly blockedExternalUrls: string[];
  handleSupabaseRoute(route: Route, fallbackUser: MockUser): Promise<void>;
}

/**
 * Kho dữ liệu Supabase giả lập trong bộ nhớ dùng chung cho nhiều BrowserContext
 * (gia sư và học viên thấy cùng dữ liệu ngay lập tức, không kết nối mạng thật).
 */
export function createMockSupabaseServer(initialUsers: MockUser[] = [TUTOR_USER, LEARNER_USER]): MockSupabaseServer {
  const users = new Map<string, MockUser>();
  for (const u of initialUsers) {
    users.set(u.id, { ...u, metadata: { ...u.metadata } });
  }
  const sharedRoadmaps = new Map<string, StoredSharedRoadmap>();
  const members = new Map<string, StoredMemberRow>();
  const nudges: StoredNudgeRow[] = [];
  const blockedExternalUrls: string[] = [];
  let codeSeq = 0;

  const readJsonBody = (route: Route): Record<string, unknown> => {
    try {
      const parsed = route.request().postDataJSON();
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };

  const handleSupabaseRoute = async (route: Route, fallbackUser: MockUser): Promise<void> => {
    const req = route.request();
    const method = req.method().toUpperCase();
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS_HEADERS, body: '' });
      return;
    }

    const url = new URL(req.url());
    const pathname = url.pathname;
    const callerId = decodeJwtSub(req.headers()['authorization']) ?? fallbackUser.id;
    const caller = users.get(callerId) ?? fallbackUser;

    // --- Auth endpoints ---
    if (pathname === '/auth/v1/user') {
      if (method === 'PUT') {
        const body = readJsonBody(route);
        if (body.data && typeof body.data === 'object') {
          caller.metadata = { ...caller.metadata, ...(body.data as Record<string, unknown>) };
          if (typeof caller.metadata.study_level === 'string') {
            caller.studyLevel = caller.metadata.study_level as MockUser['studyLevel'];
          }
        }
        await jsonReply(route, 200, buildSupabaseUser(caller));
        return;
      }
      await jsonReply(route, 200, buildSupabaseUser(caller));
      return;
    }

    if (pathname === '/auth/v1/token') {
      await jsonReply(route, 200, buildSupabaseSession(caller));
      return;
    }

    if (pathname === '/auth/v1/logout') {
      await route.fulfill({ status: 204, headers: CORS_HEADERS, body: '' });
      return;
    }

    // --- RPC endpoints ---
    if (pathname.startsWith('/rest/v1/rpc/')) {
      const rpcName = pathname.slice('/rest/v1/rpc/'.length);
      const body = readJsonBody(route);

      if (rpcName === 'publish_shared_roadmap') {
        const payload = (body.p_payload ?? {}) as Record<string, unknown>;
        const sourceId = typeof payload.i === 'string' ? payload.i : '';
        const now = new Date().toISOString();

        // Tái sử dụng mã hiện có nếu cùng tác giả & cùng source_id
        let existing: StoredSharedRoadmap | undefined;
        for (const item of sharedRoadmaps.values()) {
          if (item.owner_id === caller.id && item.source_id === sourceId && sourceId) {
            existing = item;
            break;
          }
        }

        const code = existing?.code ?? generateShortCode(codeSeq++);
        sharedRoadmaps.set(code, {
          code,
          owner_id: caller.id,
          source_id: sourceId,
          payload,
          updated_at: now,
        });
        await jsonReply(route, 200, code);
        return;
      }

      if (rpcName === 'get_shared_roadmap') {
        const code = typeof body.p_code === 'string' ? body.p_code : '';
        const found = sharedRoadmaps.get(code);
        if (!found) {
          await jsonReply(route, 200, null);
          return;
        }
        await jsonReply(route, 200, {
          code: found.code,
          payload: found.payload,
          updated_at: found.updated_at,
        });
        return;
      }

      if (rpcName === 'save_roadmap_report') {
        const code = typeof body.p_code === 'string' ? body.p_code : '';
        const report = (body.p_report ?? {}) as Record<string, unknown>;
        const join = body.p_join === true;
        const roadmap = sharedRoadmaps.get(code);

        if (!roadmap) {
          await jsonReply(route, 400, { message: 'unknown code' });
          return;
        }
        if (roadmap.owner_id === caller.id) {
          await jsonReply(route, 400, { message: 'own roadmap' });
          return;
        }

        const key = `${code}:${caller.id}`;
        const prev = members.get(key);
        if (!prev && !join) {
          await jsonReply(route, 200, false);
          return;
        }

        const now = new Date().toISOString();
        members.set(key, {
          code,
          user_id: caller.id,
          display_name: caller.displayName,
          report,
          updated_at: now,
          tutor_note: prev?.tutor_note ?? '',
          tutor_note_at: prev?.tutor_note_at ?? null,
          allow_tutor_nudges: prev?.allow_tutor_nudges ?? true,
        });
        await jsonReply(route, 200, true);
        return;
      }

      if (rpcName === 'set_roadmap_member_note') {
        const code = typeof body.p_code === 'string' ? body.p_code : '';
        const targetUserId = typeof body.p_user_id === 'string' ? body.p_user_id : '';
        const noteText = typeof body.p_note === 'string' ? body.p_note : '';
        const roadmap = sharedRoadmaps.get(code);
        if (!roadmap || roadmap.owner_id !== caller.id) {
          await jsonReply(route, 200, false);
          return;
        }
        const key = `${code}:${targetUserId}`;
        const prev = members.get(key);
        if (!prev) {
          await jsonReply(route, 200, false);
          return;
        }
        prev.tutor_note = noteText;
        prev.tutor_note_at = new Date().toISOString();
        await jsonReply(route, 200, true);
        return;
      }

      // Gia sư nhắc học viên (FR-76): cùng quy tắc với add_tutor_nudges.sql
      if (rpcName === 'send_tutor_nudge') {
        const code = typeof body.p_code === 'string' ? body.p_code : '';
        const learnerId = typeof body.p_user_id === 'string' ? body.p_user_id : '';
        if (sharedRoadmaps.get(code)?.owner_id !== caller.id) {
          await jsonReply(route, 400, { code: '42501', message: 'not roadmap owner' });
          return;
        }
        const member = members.get(`${code}:${learnerId}`);
        if (!member) {
          await jsonReply(route, 400, { code: 'P0002', message: 'not a member' });
          return;
        }
        if (!member.allow_tutor_nudges) {
          await jsonReply(route, 400, { code: '42501', message: 'nudges disabled' });
          return;
        }
        const studyDay = new Date().toISOString().slice(0, 10);
        if (nudges.some((n) => n.code === code && n.learner_id === learnerId && n.study_day === studyDay)) {
          await jsonReply(route, 400, { code: '54000', message: 'already nudged today' });
          return;
        }
        nudges.push({ code, learner_id: learnerId, tutor_id: caller.id, study_day: studyDay, created_at: new Date().toISOString() });
        await jsonReply(route, 200, true);
        return;
      }

      if (rpcName === 'set_tutor_nudges') {
        const code = typeof body.p_code === 'string' ? body.p_code : '';
        const member = members.get(`${code}:${caller.id}`);
        if (!member || typeof body.p_allow !== 'boolean') {
          await jsonReply(route, 200, false);
          return;
        }
        member.allow_tutor_nudges = body.p_allow;
        await jsonReply(route, 200, true);
        return;
      }

      if (rpcName === 'get_public_community_stats') {
        await jsonReply(route, 200, { learners: 2, attempts: 10, demo_starts: 5 });
        return;
      }

      if (rpcName === 'get_roadmap_level_counts') {
        await jsonReply(route, 200, []);
        return;
      }

      if (rpcName === 'submit_srs_reviews') {
        await jsonReply(route, 200, {
          inserted: 0,
          skipped: 0,
          cardsUpdated: 0,
          serverTime: new Date().toISOString(),
        });
        return;
      }

      if (rpcName === 'get_srs_due_summary') {
        await jsonReply(route, 200, { dueToday: 0, overdue: 0 });
        return;
      }

      await jsonReply(route, 200, null);
      return;
    }

    // --- Table REST endpoints ---
    if (pathname.startsWith('/rest/v1/')) {
      const table = pathname.slice('/rest/v1/'.length);

      if (table === 'profiles') {
        const idFilter = eqFilter(url.searchParams.get('id'));
        const target = (idFilter ? users.get(idFilter) : caller) ?? caller;
        if (method === 'PATCH' || method === 'POST') {
          const body = readJsonBody(route);
          if (typeof body.study_level === 'string') {
            target.studyLevel = body.study_level as MockUser['studyLevel'];
          }
          if (typeof body.display_name === 'string') {
            target.displayName = body.display_name;
          }
        }
        await respondPostgrestRows(route, [
          {
            id: target.id,
            email: target.email,
            display_name: target.displayName,
            role: 'USER',
            study_level: target.studyLevel,
          },
        ]);
        return;
      }

      if (table === 'shared_roadmaps') {
        const ownerFilter = eqFilter(url.searchParams.get('owner_id'));
        const sourceFilter = eqFilter(url.searchParams.get('source_id'));
        const codeFilter = eqFilter(url.searchParams.get('code'));

        if (method === 'DELETE') {
          const deleted: Record<string, unknown>[] = [];
          for (const [code, row] of sharedRoadmaps.entries()) {
            if (row.owner_id !== caller.id) continue;
            if (codeFilter && code !== codeFilter) continue;
            sharedRoadmaps.delete(code);
            for (const [memberKey, member] of members.entries()) {
              if (member.code === code) members.delete(memberKey);
            }
            for (let i = nudges.length - 1; i >= 0; i -= 1) {
              if (nudges[i].code === code) nudges.splice(i, 1);
            }
            deleted.push({ code });
          }
          await respondPostgrestRows(route, deleted);
          return;
        }

        const matched = [...sharedRoadmaps.values()]
          .filter((row) => row.owner_id === caller.id)
          .filter((row) => (!ownerFilter || row.owner_id === ownerFilter))
          .filter((row) => (!sourceFilter || row.source_id === sourceFilter))
          .filter((row) => (!codeFilter || row.code === codeFilter))
          .map((row) => ({
            code: row.code,
            owner_id: row.owner_id,
            source_id: row.source_id,
            updated_at: row.updated_at,
          }));
        await respondPostgrestRows(route, matched);
        return;
      }

      if (table === 'shared_roadmap_members') {
        const codeFilter = eqFilter(url.searchParams.get('code'));
        const userFilter = eqFilter(url.searchParams.get('user_id'));

        if (method === 'DELETE') {
          const deleted: Record<string, unknown>[] = [];
          for (const [key, row] of members.entries()) {
            const roadmap = sharedRoadmaps.get(row.code);
            const canDelete = row.user_id === caller.id || roadmap?.owner_id === caller.id;
            if (!canDelete) continue;
            if (codeFilter && row.code !== codeFilter) continue;
            if (userFilter && row.user_id !== userFilter) continue;
            members.delete(key);
            for (let i = nudges.length - 1; i >= 0; i -= 1) {
              if (nudges[i].code === row.code && nudges[i].learner_id === row.user_id) nudges.splice(i, 1);
            }
            deleted.push({ code: row.code, user_id: row.user_id });
          }
          await respondPostgrestRows(route, deleted);
          return;
        }

        const matched = [...members.values()]
          .filter((row) => {
            const roadmap = sharedRoadmaps.get(row.code);
            return row.user_id === caller.id || roadmap?.owner_id === caller.id;
          })
          .filter((row) => (!codeFilter || row.code === codeFilter))
          .filter((row) => (!userFilter || row.user_id === userFilter))
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
          .map((row) => ({ ...row }));
        await respondPostgrestRows(route, matched);
        return;
      }

      if (table === 'tutor_nudges') {
        // RLS: học viên chỉ đọc nhắc gửi cho mình khi vẫn đang bật nhận nhắc
        const sinceRaw = url.searchParams.get('created_at');
        const since = sinceRaw?.startsWith('gte.') ? sinceRaw.slice(4) : '';
        const matched = nudges
          .filter((row) => {
            if (row.learner_id !== caller.id) return false;
            if (since && row.created_at < since) return false;
            return members.get(`${row.code}:${row.learner_id}`)?.allow_tutor_nudges === true;
          })
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((row) => ({ code: row.code, created_at: row.created_at }));
        await respondPostgrestRows(route, matched);
        return;
      }

      // Các bảng phụ khác (user_progress, user_reminders, quiz_attempts, srs_*, app_reviews, ...)
      if (method === 'GET') {
        await respondPostgrestRows(route, []);
        return;
      }
      await respondPostgrestRows(route, []);
      return;
    }

    await jsonReply(route, 404, { message: `Unhandled mock Supabase route: ${pathname}` });
  };

  return {
    users,
    sharedRoadmaps,
    members,
    nudges,
    blockedExternalUrls,
    handleSupabaseRoute,
  };
}

/**
 * Gắn phiên đăng nhập giả và chặn mọi request mạng ra ngoài cho một BrowserContext.
 */
export async function attachMockSupabase(
  context: BrowserContext,
  server: MockSupabaseServer,
  user: MockUser,
): Promise<void> {
  const sessionJson = JSON.stringify(buildSupabaseSession(user));

  await context.addInitScript(
    ({ key, value }) => {
      if (!window.localStorage.getItem(key)) {
        window.localStorage.setItem(key, value);
      }
    },
    { key: AUTH_STORAGE_KEY, value: sessionJson },
  );

  await context.route('**/*', async (route) => {
    const rawUrl = route.request().url();
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      await route.continue();
      return;
    }
    const origin = new URL(rawUrl).origin;
    if (MOCK_APP_ORIGINS.has(origin)) {
      await route.continue();
      return;
    }
    if (origin === MOCK_SUPABASE_ORIGIN) {
      await server.handleSupabaseRoute(route, user);
      return;
    }
    server.blockedExternalUrls.push(rawUrl);
    await route.abort('blockedbyclient');
  });
}
