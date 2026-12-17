/**
 * Progress a learner agreed to send to the author of a shared roadmap. Only data belonging to
 * that roadmap is included: finished stages, stage tests and the scores of its bundled lessons.
 */
import { loadPassedBossStages, type StageBossRecord } from '../utils/stageBriefingBuilder';
import { DEVICE_DATA_CHANGED_EVENT } from './deviceSyncEvents';
import { stableJson } from './deviceSyncMerge';
import {
  clearLessonResults,
  LESSON_RESULT_EVENT,
  lessonIdOfResult,
  loadLessonResults,
  sanitizeLessonResults,
  type LessonResult,
} from './lessonResultService';
import { isSupabaseAccountUuid } from './sessionScope';
import { addDaysToDateKey, getLocalDateKey, loadOnlineTimeMap } from './notificationService';
import {
  loadStageRoadmapState,
  STAGE_ROADMAP_SYNC_EVENT,
  type CustomRoadmapConfig,
  type UserStageRoadmapState,
} from './stageRoadmapService';
import { supabase } from './supabaseClient';
import type { XlsxCell } from '../utils/xlsxWriter';
import { runCloudWrite } from './supabaseResult';

const SYNC_DELAY_MS = 4000;
export const NOTE_MAX_LENGTH = 500;
/** The server refuses reports over 64 KB, counted with its own slightly longer JSON text. */
const MAX_REPORT_BYTES = 56_000;
const STAGE_KEY_RE = /^(kana-)?s\d{1,3}$/;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const STUDY_DAYS_WINDOW = 30;
const MAX_DAILY_MINUTES = 24 * 60;

export interface StageReport {
  date: string;
  stars: number;
  minutes: number;
  /** Stage test: [correct, total]. */
  test?: [number, number];
}

export interface LearnerReport {
  v: 1;
  total: number;
  /** Keyed "s3" or "kana-s1". */
  stages: Record<string, StageReport>;
  lessons: Record<string, LessonResult>;
  /** Study minutes per YYYY-MM-DD study day in the last 30 days (FR-75). */
  studyDays?: Record<string, number>;
}

function lessonIdsOf(plan: CustomRoadmapConfig): Set<string> {
  const ids = new Set<string>();
  for (const override of Object.values(plan.stageOverrides ?? {})) {
    for (const task of override.extraTasks ?? []) {
      const match = task.to.match(/[?&](?:lesson|customLesson)=([A-Za-z0-9_-]+)/);
      if (match) ids.add(match[1]);
    }
  }
  return ids;
}

function trimStudyDays(raw: Record<string, number>, cutoffDate?: string): Record<string, number> {
  const entries = Object.entries(raw)
    .filter(([day, mins]) => DATE_KEY_RE.test(day) && Number.isFinite(mins) && mins >= 0 && (!cutoffDate || day >= cutoffDate))
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, STUDY_DAYS_WINDOW);
  return Object.fromEntries(entries);
}

export function buildLearnerReport(
  plan: CustomRoadmapConfig,
  state: UserStageRoadmapState,
  tests: Record<string, StageBossRecord>,
  results: Record<string, LessonResult>,
  onlineSecondsByDate?: Readonly<Record<string, number>>,
  todayKey?: string,
): LearnerReport {
  const prefix = `custom-${plan.id}-${plan.level.toLowerCase()}-${plan.textbookId}-`;
  const stages: Record<string, StageReport> = {};
  for (const [stageId, record] of Object.entries(state.completedStages)) {
    if (!stageId.startsWith(prefix)) continue;
    const key = stageId.slice(prefix.length);
    if (!STAGE_KEY_RE.test(key)) continue;
    const test = tests[stageId];
    stages[key] = {
      date: record.completedDate,
      stars: record.stars,
      minutes: record.onlineMinutesSpent,
      ...(test ? { test: [test.score, test.total] as [number, number] } : {}),
    };
  }
  const ids = lessonIdsOf(plan);
  const lessons = Object.fromEntries(Object.entries(results).filter(([id]) => ids.has(lessonIdOfResult(id))));

  const rawStudyDays: Record<string, number> = {};
  const cutoff = todayKey ? addDaysToDateKey(todayKey, -(STUDY_DAYS_WINDOW - 1)) : undefined;
  if (onlineSecondsByDate) {
    for (const [day, seconds] of Object.entries(onlineSecondsByDate)) {
      if (!DATE_KEY_RE.test(day) || (cutoff && day < cutoff) || (todayKey && day > todayKey)) continue;
      const mins = wholeNumber(seconds / 60, MAX_DAILY_MINUTES);
      if (mins > 0) rawStudyDays[day] = mins;
    }
  }
  for (const stage of Object.values(stages)) {
    if (!DATE_KEY_RE.test(stage.date) || (cutoff && stage.date < cutoff) || (todayKey && stage.date > todayKey)) continue;
    rawStudyDays[stage.date] = Math.max(rawStudyDays[stage.date] ?? 0, wholeNumber(stage.minutes, MAX_DAILY_MINUTES));
  }
  const studyDays = trimStudyDays(rawStudyDays, cutoff);

  return {
    v: 1,
    total: plan.totalStages,
    stages,
    lessons,
    ...(Object.keys(studyDays).length > 0 ? { studyDays } : {}),
  };
}

const wholeNumber = (raw: unknown, max: number): number => {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
};

/** A report is written by someone else's browser, so nothing in it is trusted. */
export function sanitizeReport(raw: unknown): LearnerReport {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const stages: Record<string, StageReport> = {};
  if (r.stages && typeof r.stages === 'object') {
    for (const [key, value] of Object.entries(r.stages).slice(0, 100)) {
      if (!STAGE_KEY_RE.test(key) || !value || typeof value !== 'object') continue;
      const s = value as Record<string, unknown>;
      const test = Array.isArray(s.test) ? s.test : null;
      const testTotal = test ? wholeNumber(test[1], 1000) : 0;
      stages[key] = {
        date: typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : '',
        stars: wholeNumber(s.stars, 3),
        minutes: wholeNumber(s.minutes, 100_000),
        ...(test && testTotal > 0
          ? { test: [wholeNumber(test[0], testTotal), testTotal] as [number, number] }
          : {}),
      };
    }
  }
  const studyDaysRaw: Record<string, number> = {};
  if (r.studyDays && typeof r.studyDays === 'object' && !Array.isArray(r.studyDays)) {
    for (const [day, value] of Object.entries(r.studyDays)) {
      if (!DATE_KEY_RE.test(day)) continue;
      studyDaysRaw[day] = wholeNumber(value, MAX_DAILY_MINUTES);
    }
  }
  const studyDays = trimStudyDays(studyDaysRaw);
  return {
    v: 1,
    total: wholeNumber(r.total, 100),
    stages,
    lessons: sanitizeLessonResults(r.lessons),
    ...(Object.keys(studyDays).length > 0 ? { studyDays } : {}),
  };
}

/** Drops missed questions first, then the oldest lessons, until the server will accept it. */
export function fitReport(report: LearnerReport): LearnerReport {
  const size = (value: LearnerReport) => new TextEncoder().encode(JSON.stringify(value)).length;
  if (size(report) <= MAX_REPORT_BYTES) return report;
  const newestFirst = Object.entries(report.lessons).sort((a, b) => b[1].at - a[1].at);
  const trimmed = (keepWrong: number, keepLessons: number): LearnerReport => ({
    ...report,
    lessons: Object.fromEntries(
      newestFirst
        .slice(0, keepLessons)
        .map(([id, lesson]) => [id, { ...lesson, wrong: lesson.wrong.slice(0, keepWrong) }]),
    ),
  });
  for (const keepWrong of [10, 5, 2, 0]) {
    const next = trimmed(keepWrong, newestFirst.length);
    if (size(next) <= MAX_REPORT_BYTES) return next;
  }
  let keep = newestFirst.length;
  while (keep > 0 && size(trimmed(0, keep)) > MAX_REPORT_BYTES) keep -= 1;
  return trimmed(0, keep);
}

/** Keeps what either device reported; the newer try wins for each lesson. */
export function mergeReports(remote: LearnerReport, local: LearnerReport): LearnerReport {
  const lessons = { ...remote.lessons };
  for (const [id, result] of Object.entries(local.lessons)) {
    if (!lessons[id] || result.at >= lessons[id].at) lessons[id] = result;
  }
  const stages = { ...remote.stages };
  for (const [key, stage] of Object.entries(local.stages)) {
    stages[key] = { ...stages[key], ...stage };
  }
  const mergedDays: Record<string, number> = { ...(remote.studyDays ?? {}) };
  for (const [day, minutes] of Object.entries(local.studyDays ?? {})) {
    mergedDays[day] = Math.max(mergedDays[day] ?? 0, minutes);
  }
  const studyDays = trimStudyDays(mergedDays);
  return fitReport({
    v: 1,
    total: local.total,
    stages,
    lessons,
    ...(Object.keys(studyDays).length > 0 ? { studyDays } : {}),
  });
}

function localReport(userId: string, plan: CustomRoadmapConfig, state: UserStageRoadmapState): LearnerReport {
  // through sanitizeReport so it compares equal to the copy read back from the server
  const report = buildLearnerReport(
    plan,
    state,
    loadPassedBossStages(userId),
    loadLessonResults(userId),
    loadOnlineTimeMap(userId),
    getLocalDateKey(),
  );
  return fitReport(sanitizeReport(report));
}

/** Written by the author for one learner; empty when there is none. */
export interface TutorNote {
  text: string;
  at: string;
}

const readNote = (row: Record<string, unknown>): TutorNote => ({
  text: typeof row.tutor_note === 'string' ? row.tutor_note.slice(0, NOTE_MAX_LENGTH) : '',
  at: typeof row.tutor_note_at === 'string' ? row.tutor_note_at : '',
});

/** The server ran the member SQL before notes (or tutor reminders) were added to it. */
const isMissingColumn = (error: { code?: string; message?: string }): boolean =>
  error.code === '42703' || /tutor_note|allow_tutor_nudges/.test(error.message ?? '');

/** null = the server has no reminder column yet (add_tutor_nudges.sql not run). */
const readAllowNudges = (row: Record<string, unknown>): boolean | null =>
  typeof row.allow_tutor_nudges === 'boolean' ? row.allow_tutor_nudges : null;

export type Membership =
  | { status: 'member'; report: LearnerReport; note: TutorNote; allowNudges: boolean | null }
  | { status: 'none' }
  /** Offline, or the server has no member table yet. */
  | { status: 'unavailable' };

export async function getMyMembership(code: string, userId: string): Promise<Membership> {
  if (!supabase) return { status: 'unavailable' };
  try {
    const query = (columns: string) =>
      supabase!
        .from('shared_roadmap_members')
        .select(columns)
        .eq('code', code)
        .eq('user_id', userId)
        .maybeSingle<Record<string, unknown>>();
    let { data, error } = await query('report, tutor_note, tutor_note_at, allow_tutor_nudges');
    if (error && isMissingColumn(error)) ({ data, error } = await query('report, tutor_note, tutor_note_at'));
    if (error && isMissingColumn(error)) ({ data, error } = await query('report'));
    if (error) return { status: 'unavailable' };
    return data
      ? { status: 'member', report: sanitizeReport(data.report), note: readNote(data), allowNudges: readAllowNudges(data) }
      : { status: 'none' };
  } catch {
    return { status: 'unavailable' };
  }
}

export type SaveReportResult = 'saved' | 'not-member' | 'own' | 'unknown-code' | 'error';

async function saveReport(code: string, report: LearnerReport, join: boolean): Promise<SaveReportResult> {
  if (!supabase) return 'error';
  try {
    const { data, error } = await supabase.rpc('save_roadmap_report', {
      p_code: code,
      p_report: report,
      p_join: join,
    });
    if (error) {
      if (error.message.includes('own roadmap')) return 'own';
      if (error.message.includes('unknown code')) return 'unknown-code';
      return 'error';
    }
    return data === true ? 'saved' : 'not-member';
  } catch {
    return 'error';
  }
}

export function joinSharedRoadmap(userId: string, plan: CustomRoadmapConfig): Promise<SaveReportResult> {
  if (!plan.sharedCode) return Promise.resolve('unknown-code');
  return saveReport(plan.sharedCode, localReport(userId, plan, loadStageRoadmapState(userId)), true);
}

/** Removes a learner's row: the learner leaving, or the author removing them. */
export async function removeRoadmapMember(code: string, userId: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('shared_roadmap_members')
      .delete()
      .eq('code', code)
      .eq('user_id', userId);
    return !error;
  } catch {
    return false;
  }
}

/** Part of resetting an account's learning data. */
export async function clearAllRoadmapReports(userId: string): Promise<void> {
  clearLessonResults(userId);
  const sb = supabase;
  if (!sb || !isSupabaseAccountUuid(userId)) return;
  // Offline: the learner can still stop sending from the roadmap page
  await runCloudWrite('roadmap reports reset', () =>
    sb.from('shared_roadmap_members').delete().eq('user_id', userId),
  );
}

export interface RoadmapMember {
  userId: string;
  name: string;
  updatedAt: string;
  report: LearnerReport;
  note: TutorNote;
  /** The learner accepts reminders from the author (FR-76). */
  allowNudges: boolean;
}

export interface MemberList {
  members: RoadmapMember[];
  /** False until the server has the note columns. */
  notes: boolean;
  /** False until the server has the reminder table (add_tutor_nudges.sql). */
  nudges: boolean;
}

export async function listRoadmapMembers(code: string): Promise<MemberList | null> {
  if (!supabase) return null;
  try {
    const query = (columns: string) =>
      supabase!
        .from('shared_roadmap_members')
        .select(columns)
        .eq('code', code)
        .order('updated_at', { ascending: false })
        .returns<Record<string, unknown>[]>();
    const base = 'user_id, display_name, report, updated_at';
    let notes = true;
    let nudges = true;
    let { data, error } = await query(`${base}, tutor_note, tutor_note_at, allow_tutor_nudges`);
    if (error && isMissingColumn(error)) {
      nudges = false;
      ({ data, error } = await query(`${base}, tutor_note, tutor_note_at`));
    }
    if (error && isMissingColumn(error)) {
      notes = false;
      ({ data, error } = await query(base));
    }
    if (error || !data) return null;
    const members = data.map((row) => ({
      userId: String(row.user_id),
      name: String(row.display_name ?? 'Học viên').slice(0, 80),
      updatedAt: String(row.updated_at ?? ''),
      report: sanitizeReport(row.report),
      note: readNote(row),
      allowNudges: readAllowNudges(row) ?? false,
    }));
    return { members, notes, nudges };
  } catch {
    return null;
  }
}

/** Only the author of the code can write it; the learner reads it on their roadmap page. */
export async function saveTutorNote(code: string, userId: string, text: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.rpc('set_roadmap_member_note', {
      p_code: code,
      p_user_id: userId,
      p_note: text.trim().slice(0, NOTE_MAX_LENGTH),
    });
    return !error && data === true;
  } catch {
    return false;
  }
}

const dayOf = (value: string | number): string => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-');
    return `${d}/${m}/${y}`;
  }
  const date = new Date(value);
  if (value === '' || Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
};

export const MEMBER_SHEET_HEADER = [
  'Học viên', 'Loại', 'Nội dung', 'Đúng', 'Tổng', 'Cao nhất', 'Số lượt', 'Sao', 'Phút', 'Ngày', 'Câu sai', 'Nhận xét',
];

/** One row per learner summary, finished stage and lesson, ready for a spreadsheet. */
export function memberSheetRows(members: RoadmapMember[]): XlsxCell[][] {
  const rows: XlsxCell[][] = [MEMBER_SHEET_HEADER];
  for (const member of members) {
    const stages = Object.entries(member.report.stages);
    const done = stages.filter(([key]) => !key.startsWith('kana-')).length;
    rows.push([member.name, 'Tổng quan', 'Màn đã xong', done, member.report.total, null, null, null,
      stages.reduce((sum, [, stage]) => sum + stage.minutes, 0), dayOf(member.updatedAt), null, member.note.text]);
    const ordered = stages.sort((a, b) => {
      const n = (key: string) => (key.startsWith('kana-') ? 0 : 1000) + Number(key.replace(/\D/g, ''));
      return n(a[0]) - n(b[0]);
    });
    for (const [key, stage] of ordered) {
      rows.push([member.name, 'Màn', key.startsWith('kana-') ? `Kana ${key.slice(6)}` : `Màn ${key.slice(1)}`,
        stage.test?.[0] ?? null, stage.test?.[1] ?? null, null, null, stage.stars, stage.minutes, dayOf(stage.date), null, null]);
    }
    for (const lesson of Object.values(member.report.lessons).sort((a, b) => b.at - a.at)) {
      rows.push([member.name, 'Bài', lesson.title, lesson.correct, lesson.total, lesson.best, lesson.tries,
        null, null, dayOf(lesson.at), lesson.wrong.join('; '), null]);
    }
  }
  return rows;
}

const lastSent = new Map<string, string>();

/** Sends changed progress for every imported roadmap the learner has joined. */
async function pushRoadmapReports(userId: string): Promise<void> {
  const state = loadStageRoadmapState(userId);
  for (const plan of state.customRoadmaps) {
    if (!plan.sharedCode) continue;
    const report = localReport(userId, plan, state);
    const key = `${userId}:${plan.sharedCode}`;
    const signature = stableJson(report);
    if (lastSent.get(key) === signature) continue;
    const membership = await getMyMembership(plan.sharedCode, userId);
    if (membership.status === 'unavailable') continue;
    if (membership.status === 'member') {
      const merged = mergeReports(membership.report, report);
      if (stableJson(merged) !== stableJson(membership.report)) {
        // never joins: a learner who left or was removed stays out
        if ((await saveReport(plan.sharedCode, merged, false)) === 'error') continue;
      }
    }
    lastSent.set(key, signature);
  }
}

export function startRoadmapReportSync(userId: string): () => void {
  if (!supabase || !isSupabaseAccountUuid(userId)) return () => {};
  let timer = 0;
  let queue = Promise.resolve();
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      queue = queue.then(() => pushRoadmapReports(userId)).catch(() => {});
    }, SYNC_DELAY_MS);
  };
  const events = [STAGE_ROADMAP_SYNC_EVENT, LESSON_RESULT_EVENT, DEVICE_DATA_CHANGED_EVENT, 'online'];
  events.forEach((name) => window.addEventListener(name, schedule));
  schedule();
  return () => {
    window.clearTimeout(timer);
    events.forEach((name) => window.removeEventListener(name, schedule));
  };
}
