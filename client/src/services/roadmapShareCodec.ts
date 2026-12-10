/**
 * Share codes for custom roadmaps: builds the payload a tutor shares, encodes it as a
 * long "NIHON-…" code, and decodes and imports untrusted codes or short-code payloads.
 */
import { getLocalDateKey } from './notificationService';
import {
  countLessonEntries,
  sanitizeSharedLesson,
  type CustomLesson,
  type CustomStudioState,
} from './customStudioService';
import {
  asPlainObject,
  countOverrideTasks,
  sanitizeSingleCustomConfig,
  withSharedContent,
  type CustomRoadmapConfig,
  type UserStageRoadmapState,
} from './stageRoadmapService';

const SHARE_CODE_PREFIX = 'NIHON-';
/** Far above a real roadmap with embedded audio; stops a huge paste from freezing the page. */
const SHARE_CODE_MAX_LENGTH = 8_000_000;

export function buildRoadmapSharePayload(
  config: CustomRoadmapConfig,
  sharedAt: number,
  authorName?: string,
  studioLessons?: CustomLesson[],
): Record<string, unknown> {
  // Collect any Custom Studio lessons referenced inside stageOverrides (/studio?lesson=... or /games?customLesson=...)
  const referencedLessonIds = new Set<string>();
  for (const ov of Object.values(config.stageOverrides ?? {})) {
    for (const task of ov.extraTasks ?? []) {
      const m = task.to.match(/[?&](?:lesson|customLesson)=([A-Za-z0-9_-]+)/);
      if (m) referencedLessonIds.add(m[1]);
    }
  }
  const bundledLessons =
    studioLessons && referencedLessonIds.size > 0
      ? studioLessons.filter((l) => referencedLessonIds.has(l.id))
      : [];

  const payload: Record<string, unknown> = {
    v: 2,
    i: config.id,
    at: sharedAt,
    n: config.name,
    l: config.level,
    b: config.textbookId,
    m: config.dailyMinutesTarget,
    t: config.totalStages,
    w: config.studyWeekdays,
    s: config.skills,
    r: config.reminderTime,
    p: config.repeatIntervalMinutes,
    o: config.stageOverrides ?? {},
    c: config.chunkTitles ?? {},
    a: authorName || config.authorName || 'Nihongo Creator',
    k: Boolean(config.includeKanaStarter),
  };
  if (bundledLessons.length > 0) {
    payload.sl = bundledLessons;
  }
  return payload;
}

/** The long, self-contained code: the payload itself, base64url encoded. */
export function encodeRoadmapShareCode(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${SHARE_CODE_PREFIX}${b64}`;
}

export interface DecodedRoadmapShare {
  /** Sanitized roadmap; its id is assigned when the code is imported. */
  config: CustomRoadmapConfig;
  /** Custom Studio lessons bundled with the roadmap. */
  lessons: CustomLesson[];
  /** Null for v1 codes, which cannot be matched to an earlier import. */
  sourceId: string | null;
  sharedAt: number | null;
  /** Tasks, lessons and lesson entries left out because they were malformed or unsafe. */
  skipped: number;
}

export function decodeRoadmapShareCode(
  rawInput: string,
  todayKey = getLocalDateKey(),
): DecodedRoadmapShare | null {
  if (!rawInput || typeof rawInput !== 'string' || rawInput.length > SHARE_CODE_MAX_LENGTH) return null;
  let token = rawInput.trim();

  // If user pasted a full URL containing ?import=NIHON-..., extract the token
  const importMatch = token.match(/[?&]import=(NIHON-[A-Za-z0-9_-]+)/);
  if (importMatch) {
    token = importMatch[1];
  }
  if (!token.startsWith(SHARE_CODE_PREFIX)) return null;

  try {
    const b64Url = token.slice(SHARE_CODE_PREFIX.length);
    const padded = b64Url
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(b64Url.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return decodeRoadmapSharePayload(JSON.parse(new TextDecoder().decode(bytes)), todayKey);
  } catch {
    return null;
  }
}

/** Validates a share payload, whether it came inside a long code or from the server. */
export function decodeRoadmapSharePayload(
  raw: unknown,
  todayKey = getLocalDateKey(),
  sharedCode?: string,
): DecodedRoadmapShare | null {
  try {
    const parsed = asPlainObject(raw);
    if (!parsed || (parsed.v !== 1 && parsed.v !== 2) || typeof parsed.n !== 'string') return null;
    const config = sanitizeSingleCustomConfig(
      {
        name: parsed.n,
        level: parsed.l,
        textbookId: parsed.b,
        startDate: todayKey,
        dailyMinutesTarget: parsed.m,
        totalStages: parsed.t,
        studyWeekdays: parsed.w,
        skills: parsed.s,
        reminderTime: parsed.r,
        repeatIntervalMinutes: parsed.p,
        stageOverrides: parsed.o,
        chunkTitles: parsed.c,
        authorName: parsed.a,
        includeKanaStarter: Boolean(parsed.k),
        sharedCode,
      },
      todayKey,
      'shared-preview',
    );
    if (!config) return null;
    const rawLessons: unknown[] = Array.isArray(parsed.sl) ? parsed.sl : [];
    let skipped = countOverrideTasks(parsed.o) - countOverrideTasks(config.stageOverrides);
    const lessons: CustomLesson[] = [];
    for (const raw of rawLessons) {
      const lesson = sanitizeSharedLesson(raw);
      if (!lesson) {
        skipped += 1;
        continue;
      }
      skipped += countLessonEntries(raw) - countLessonEntries(lesson);
      lessons.push(lesson);
    }
    const sourceId =
      typeof parsed.i === 'string' ? parsed.i.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) : '';
    const sharedAt = typeof parsed.at === 'number' && parsed.at > 0 ? parsed.at : 0;
    const versioned = Boolean(sourceId && sharedAt);
    return {
      config,
      lessons,
      sourceId: versioned ? sourceId : null,
      sharedAt: versioned ? sharedAt : null,
      skipped,
    };
  } catch {
    return null;
  }
}

export type SharedImportOutcome = 'created' | 'updated' | 'same' | 'older';

function findImportedPlan(
  state: UserStageRoadmapState,
  sourceId: string | null,
): CustomRoadmapConfig | null {
  if (!sourceId) return null;
  return state.customRoadmaps
    .filter((plan) => plan.sharedSourceId === sourceId)
    .reduce<CustomRoadmapConfig | null>(
      (best, plan) => (!best || (plan.sharedAt ?? 0) > (best.sharedAt ?? 0) ? plan : best),
      null,
    );
}

export function previewSharedRoadmapImport(
  state: UserStageRoadmapState,
  decoded: DecodedRoadmapShare,
): SharedImportOutcome {
  const existing = findImportedPlan(state, decoded.sourceId);
  if (!existing) return 'created';
  const incoming = decoded.sharedAt ?? 0;
  const current = existing.sharedAt ?? 0;
  if (incoming > current) return 'updated';
  return incoming === current ? 'same' : 'older';
}

/** Fixed per source so stage ids (and the progress keyed by them) survive a re-import. */
function newImportedPlanId(
  state: UserStageRoadmapState,
  sourceId: string | null,
  now: number,
): string {
  const stamp = now.toString(36);
  if (!sourceId) return `shared-${stamp}`;
  let base = `shared-${sourceId}`;
  // plan ids are cut to 64 characters, so keep room for the suffix below
  if (base.length > 50) {
    let hash = 2166136261;
    for (let i = 0; i < sourceId.length; i += 1) {
      hash = Math.imul(hash ^ sourceId.charCodeAt(i), 16777619);
    }
    base = `shared-${(hash >>> 0).toString(36)}`;
  }
  // a deleted id must not come back: syncing another device would delete it again
  const taken =
    (state.deletedPlanIds ?? []).includes(base) ||
    state.customRoadmaps.some((plan) => plan.id === base);
  return taken ? `${base}-${stamp}` : base;
}

/** Adds bundled lessons; a copy already on this device is replaced only by a later edit. */
function mergeSharedLessons(
  studio: CustomStudioState,
  incoming: CustomLesson[],
): { studio: CustomStudioState; added: number; updated: number } {
  const editedAt = (lesson: CustomLesson) => Date.parse(lesson.updatedAt) || 0;
  const current = new Map(studio.lessons.map((lesson) => [lesson.id, lesson]));
  const added: CustomLesson[] = [];
  const replaced = new Map<string, CustomLesson>();
  for (const lesson of new Map(incoming.map((l) => [l.id, l])).values()) {
    const existing = current.get(lesson.id);
    if (!existing) added.push(lesson);
    else if (editedAt(lesson) > editedAt(existing)) replaced.set(lesson.id, lesson);
  }
  if (added.length === 0 && replaced.size === 0) return { studio, added: 0, updated: 0 };
  return {
    studio: {
      ...studio,
      lessons: [...added, ...studio.lessons.map((l) => replaced.get(l.id) ?? l)],
    },
    added: added.length,
    updated: replaced.size,
  };
}

export function applySharedRoadmapImport(input: {
  state: UserStageRoadmapState;
  studio: CustomStudioState;
  decoded: DecodedRoadmapShare;
  now: number;
}): {
  outcome: SharedImportOutcome;
  state: UserStageRoadmapState;
  studio: CustomStudioState;
  plan: CustomRoadmapConfig;
  lessonsAdded: number;
  lessonsUpdated: number;
} {
  const { state, studio, decoded, now } = input;
  const outcome = previewSharedRoadmapImport(state, decoded);
  const existing = findImportedPlan(state, decoded.sourceId);
  const incoming: CustomRoadmapConfig = {
    ...decoded.config,
    sharedSourceId: decoded.sourceId ?? undefined,
    sharedAt: decoded.sharedAt ?? undefined,
  };

  let plan: CustomRoadmapConfig;
  if (!existing) {
    plan = { ...incoming, id: newImportedPlanId(state, decoded.sourceId, now) };
  } else {
    plan =
      outcome === 'updated'
        ? withSharedContent(existing, incoming)
        : { ...existing, sharedCode: incoming.sharedCode ?? existing.sharedCode };
  }

  if (outcome === 'older') {
    return { outcome, state, studio, plan, lessonsAdded: 0, lessonsUpdated: 0 };
  }

  const lessons =
    outcome === 'same'
      ? { studio, added: 0, updated: 0 }
      : mergeSharedLessons(studio, decoded.lessons);

  return {
    outcome,
    state: {
      ...state,
      activeMode: 'custom',
      customConfig: plan,
      customRoadmaps: existing
        ? state.customRoadmaps.map((item) => (item.id === plan.id ? plan : item))
        : [...state.customRoadmaps, plan],
      activeCustomRoadmapId: plan.id,
    },
    studio: lessons.studio,
    plan,
    lessonsAdded: lessons.added,
    lessonsUpdated: lessons.updated,
  };
}
