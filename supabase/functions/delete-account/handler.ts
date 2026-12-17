// Logic của delete-account, tách khỏi Deno để test được bằng Vitest (client/tests/unit/deleteAccountHandler.test.ts).

export const CONFIRM_TEXT = 'XÓA';

export type SessionCheck =
  | { status: 'valid'; uid: string }
  /** Token do máy chủ ký nhưng tài khoản không còn: lần gọi trước đã xóa xong mà mất phản hồi. */
  | { status: 'user-gone' }
  | { status: 'invalid' }
  | { status: 'unavailable' };

/** Phân loại lỗi của `auth.getUser(jwt)`. */
export function classifySessionError(
  error: { code?: string; name?: string; status?: number } | null | undefined,
): SessionCheck {
  if (error?.code === 'user_not_found') return { status: 'user-gone' };
  // auth-js đổi `session_not_found` thành AuthSessionMissingError (400, không có code)
  if (error?.name === 'AuthSessionMissingError') return { status: 'invalid' };
  return { status: error?.status === 401 || error?.status === 403 ? 'invalid' : 'unavailable' };
}

export interface DeleteAccountDeps {
  checkSession(jwt: string): Promise<SessionCheck>;
  /** Trigger protect_profiles_rbac cũng chặn việc này; hỏi trước để trả lời được lý do. */
  isLastSuperAdmin(uid: string): Promise<boolean>;
  /** Ném lỗi khi xóa không thành công. */
  deleteUser(uid: string): Promise<void>;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

const refuse = (reason: string, status: number) => jsonResponse({ ok: false, reason }, status);

async function readConfirm(req: Request): Promise<unknown> {
  try {
    const body: unknown = await req.json();
    return body && typeof body === 'object' ? (body as { confirm?: unknown }).confirm : undefined;
  } catch {
    return undefined;
  }
}

/** Tài khoản bị xóa luôn là chủ của token. Mọi id trong body bị bỏ qua. */
export async function handleDeleteAccount(req: Request, deps: DeleteAccountDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { status: 200, headers: CORS_HEADERS });
  if (req.method !== 'POST') return refuse('method-not-allowed', 405);

  const jwt = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt) return refuse('unauthorized', 401);
  if ((await readConfirm(req)) !== CONFIRM_TEXT) return refuse('confirm-required', 400);

  try {
    const session = await deps.checkSession(jwt);
    if (session.status === 'unavailable') return refuse('unavailable', 503);
    if (session.status === 'invalid') return refuse('unauthorized', 401);
    if (session.status === 'user-gone') return jsonResponse({ ok: true });

    if (await deps.isLastSuperAdmin(session.uid)) return refuse('last-super-admin', 409);
    await deps.deleteUser(session.uid);
    return jsonResponse({ ok: true });
  } catch (err: unknown) {
    // Chi tiết chỉ nằm trong log của Supabase, không trả về trình duyệt
    console.error('delete-account failed', err instanceof Error ? err.message : String(err));
    return refuse('delete-failed', 500);
  }
}
