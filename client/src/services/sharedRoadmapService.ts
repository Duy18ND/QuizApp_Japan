import { supabase } from './supabaseClient';

/** Server alphabet: no 0, O, 1 or I. */
const SHORT_CODE_RE = /^[2-9A-HJ-NP-Z]{8}$/;
const REQUEST_TIMEOUT_MS = 10_000;

export function isShortShareCode(raw: unknown): raw is string {
  return typeof raw === 'string' && SHORT_CODE_RE.test(raw);
}

/** Reads "K7QM-3XPA", "k7qm 3xpa" or a link with ?code=. Null for anything else, long codes included. */
export function parseShortShareCode(input: string): string | null {
  const trimmed = input.trim();
  const fromLink = trimmed.match(/[?&]code=([A-Za-z0-9-]+)/)?.[1];
  const token = fromLink ?? trimmed;
  if (!/^[A-Za-z0-9]{4}[\s-]?[A-Za-z0-9]{4}$/.test(token)) return null;
  const code = token.replace(/[\s-]/g, '').toUpperCase();
  return isShortShareCode(code) ? code : null;
}

export function formatShortShareCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

function timeoutSignal(): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  return controller.signal;
}

export type PublishResult = { ok: true; code: string } | { ok: false; reason: string };

export async function publishSharedRoadmap(payload: Record<string, unknown>): Promise<PublishResult> {
  const offline: PublishResult = { ok: false, reason: 'Không kết nối được máy chủ' };
  if (!supabase) return offline;
  try {
    const { data, error } = await supabase
      .rpc('publish_shared_roadmap', { p_payload: payload })
      .abortSignal(timeoutSignal());
    if (error) {
      if (error.message.includes('payload too large')) return { ok: false, reason: 'Lộ trình lớn hơn 1 MB' };
      if (error.message.includes('too many shared roadmaps')) return { ok: false, reason: 'Đã đủ 50 mã chia sẻ' };
      if (error.code === 'PGRST202') return { ok: false, reason: 'Máy chủ chưa bật mã ngắn' };
      return offline;
    }
    return isShortShareCode(data) ? { ok: true, code: data } : offline;
  } catch {
    return offline;
  }
}

export type FetchResult =
  | { status: 'found'; payload: unknown }
  | { status: 'missing' }
  | { status: 'error' };

export async function fetchSharedRoadmap(code: string): Promise<FetchResult> {
  if (!supabase) return { status: 'error' };
  try {
    const { data, error } = await supabase
      .rpc('get_shared_roadmap', { p_code: code })
      .abortSignal(timeoutSignal());
    if (error) return { status: 'error' };
    if (!data || typeof data !== 'object') return { status: 'missing' };
    return { status: 'found', payload: (data as { payload?: unknown }).payload };
  } catch {
    return { status: 'error' };
  }
}

/** The code of the caller's own roadmap, without publishing anything. */
export async function findOwnShareCode(
  sourceId: string,
  userId: string,
): Promise<{ status: 'ok'; code: string | null } | { status: 'error' }> {
  if (!supabase) return { status: 'error' };
  try {
    const { data, error } = await supabase
      .from('shared_roadmaps')
      .select('code')
      .eq('owner_id', userId)
      .eq('source_id', sourceId)
      .abortSignal(timeoutSignal())
      .maybeSingle();
    if (error) return { status: 'error' };
    return { status: 'ok', code: isShortShareCode(data?.code) ? data.code : null };
  } catch {
    return { status: 'error' };
  }
}

/** Used when the author deletes a roadmap, so its code does not live on. */
export async function stopSharingDeletedRoadmap(sourceId: string, userId: string): Promise<void> {
  const own = await findOwnShareCode(sourceId, userId);
  if (own.status === 'ok' && own.code) await stopSharingRoadmap(own.code);
}

/** Deletes the caller's own code; learners keep the copy they imported. */
export async function stopSharingRoadmap(code: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase
      .from('shared_roadmaps')
      .delete()
      .eq('code', code)
      .select('code')
      .abortSignal(timeoutSignal());
    return !error && Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}

export type NudgeResult = 'sent' | 'already' | 'disabled' | 'not-member' | 'error';

/** The author of the code reminds one learner to study today (FR-76): at most once a study day. */
export async function sendTutorNudge(code: string, learnerId: string): Promise<NudgeResult> {
  if (!supabase) return 'error';
  try {
    const { data, error } = await supabase
      .rpc('send_tutor_nudge', { p_code: code, p_user_id: learnerId })
      .abortSignal(timeoutSignal());
    if (error) {
      if (error.message.includes('already nudged today')) return 'already';
      if (error.message.includes('nudges disabled')) return 'disabled';
      if (error.message.includes('not a member')) return 'not-member';
      return 'error';
    }
    return data === true ? 'sent' : 'error';
  } catch {
    return 'error';
  }
}

/** The learner allows or blocks reminders from the author of this code. */
export async function setTutorNudgesAllowed(code: string, allow: boolean): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase
      .rpc('set_tutor_nudges', { p_code: code, p_allow: allow })
      .abortSignal(timeoutSignal());
    return !error && data === true;
  } catch {
    return false;
  }
}

export interface TutorNudge {
  code: string;
  createdAt: string;
}

/** Reminders this learner received since `since`, newest first. Empty when offline or not set up. */
export async function fetchRecentTutorNudges(learnerId: string, since: Date): Promise<TutorNudge[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('tutor_nudges')
      .select('code, created_at')
      .eq('learner_id', learnerId)
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: false })
      .limit(20)
      .abortSignal(timeoutSignal());
    if (error || !Array.isArray(data)) return [];
    return data
      .filter((row) => isShortShareCode(row.code) && typeof row.created_at === 'string')
      .map((row) => ({ code: row.code as string, createdAt: row.created_at as string }));
  } catch {
    return [];
  }
}
