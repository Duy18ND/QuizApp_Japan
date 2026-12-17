/**
 * Giữ tiến độ dùng thử khi người dùng tạo tài khoản (FR-62).
 *
 * Dùng thử không có tài khoản, dữ liệu chỉ nằm trong bộ nhớ và mất khi thoát. Trước khi thoát ta lưu một bản
 * chụp vào localStorage, tối đa 7 ngày. Lần đăng nhập tài khoản thật kế tiếp, người dùng chọn Giữ hoặc Bỏ.
 *
 * Phần ở đây không đụng tới Redux hay Supabase: việc đọc/ghi thật được truyền vào qua `CarryOverIo`.
 */
import { commitUserProgress, loadUserProgress } from '../hooks/useUserProgress';
import type { AppDispatch } from '../store';
import { hydrateGrammarProgress } from '../store/slices/grammarProgressSlice';
import { hydrateKanjiState } from '../store/slices/kanjiSlice';
import { hydrateMistakes } from '../store/slices/mistakeSlice';
import type { GrammarMistake, GrammarProgress } from '../types/grammar';
import type { UserProgress } from '../types/quiz';
import type {
  CardKey,
  CardPhase,
  EnrollmentSource,
  SrsCardState,
  SrsEngine,
  SrsReviewLog,
  SrsStore,
} from '../types/srs';
import type { KanjiProgress } from '../store/slices/kanjiSlice';
import {
  bulkUpsertProgressDirectToSupabase,
  getInMemoryGrammarMap,
  getInMemoryKanjiState,
  getInMemoryMistakes,
  getInMemoryQuizHistory,
  getInMemoryUserProgress,
  serializeToCloudRows,
} from './cloudProgressWriter';
import {
  mergeGrammarProgressRecords,
  mergeKanjiProgressRecords,
  mergeMistakeRecords,
  mergeUserProgressRecords,
} from './progressSyncService';
import { loadQuizHistory, mergeQuizHistoryRecords, saveQuizHistory, type QuizAttemptRecord } from './quizHistoryService';
import { DEMO_USER_ID, isSupabaseAccountUuid } from './sessionScope';
import { parseCardKey, srsEngine } from './srs/srsEngine';
import { openSrsStore } from './srs/srsLocalStore';
import { supabase } from './supabaseClient';
import { runCloudWrite } from './supabaseResult';

export const CARRY_OVER_KEY = 'nihongo_demo_carryover_v1';
export const CARRY_OVER_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const CARRY_OVER_MAX_BYTES = 200 * 1024;

const CARRY_OVER_VERSION = 1;
/** Phiên dùng thử ngắn; chặn dữ liệu bị sửa tay phình to rồi treo trình duyệt */
const MAX_LOGS = 5000;
const MAX_ITEMS = 5000;
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface DemoProgressData {
  vocab: UserProgress;
  kanji: Record<string, KanjiProgress>;
  grammar: Record<string, GrammarProgress>;
  mistakes: GrammarMistake[];
  quizHistory: QuizAttemptRecord[];
}

export interface DemoCarryOverSnapshot extends DemoProgressData {
  version: typeof CARRY_OVER_VERSION;
  createdAt: string;
  srsLogs: SrsReviewLog[];
  srsCards: SrsCardState[];
}

/** Tiến độ của tài khoản thật, cùng dạng với phần tiến độ của bản chụp. */
export type AccountProgress = DemoProgressData;

export const emptyProgress = (): DemoProgressData => ({
  vocab: { starredWords: [], wrongWords: {} },
  kanji: {},
  grammar: {},
  mistakes: [],
  quizHistory: [],
});

// ---------------------------------------------------------------- Gộp (hàm thuần)

const mistakeKey = (m: GrammarMistake) => `${m.grammarId}::${m.questionId.replace(/-\d{10,}$/, '')}`;

/**
 * Gộp tiến độ dùng thử vào tài khoản: từ gắn sao lấy hợp, số lần sai và điểm lấy lớn nhất, câu sai theo
 * mã câu, lịch sử quiz theo id. Không sửa đầu vào. Gộp hai lần ra kết quả như gộp một lần.
 */
export function mergeDemoIntoAccount(account: AccountProgress, demo: DemoProgressData): AccountProgress {
  const mistakes = mergeMistakeRecords(account.mistakes, demo.mistakes).sort(
    (a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) || a.id.localeCompare(b.id),
  );
  const vocab = mergeUserProgressRecords(account.vocab, demo.vocab);
  // Bộ gộp có sẵn điền 0 cho dạng bài chưa làm khi gộp vào dòng đã có; bỏ các số 0 để lần gộp nào cũng ra cùng dạng
  const grammar = mergeGrammarProgressRecords(account.grammar, demo.grammar);
  for (const [id, scores] of Object.entries(grammar)) {
    grammar[id] = Object.fromEntries(Object.entries(scores).filter(([, score]) => score !== 0)) as GrammarProgress;
  }
  return {
    vocab: { starredWords: [...vocab.starredWords].sort((a, b) => a - b), wrongWords: vocab.wrongWords },
    kanji: mergeKanjiProgressRecords(account.kanji, demo.kanji),
    grammar,
    mistakes,
    quizHistory: mergeQuizHistoryRecords(account.quizHistory, demo.quizHistory),
  };
}

/** Chỉ phần của `merged` mà bản chụp dùng thử đã chạm tới: ghi lên cloud đúng những dòng đó. */
export function restrictToDemoItems(merged: AccountProgress, demo: DemoProgressData): AccountProgress {
  const vocabIds = new Set<number>([
    ...demo.vocab.starredWords,
    ...Object.keys(demo.vocab.wrongWords).map(Number),
  ]);
  const pick = <T>(source: Record<string, T>, keys: Iterable<string>) => {
    const out: Record<string, T> = {};
    for (const key of keys) if (key in source) out[key] = source[key];
    return out;
  };
  const demoMistakes = new Set(demo.mistakes.map(mistakeKey));
  const demoAttempts = new Set(demo.quizHistory.map((attempt) => attempt.id));
  return {
    vocab: {
      starredWords: merged.vocab.starredWords.filter((id) => vocabIds.has(id)),
      wrongWords: Object.fromEntries(Object.entries(merged.vocab.wrongWords).filter(([id]) => vocabIds.has(Number(id)))),
    },
    kanji: pick(merged.kanji, Object.keys(demo.kanji)),
    grammar: pick(merged.grammar, Object.keys(demo.grammar)),
    mistakes: merged.mistakes.filter((m) => demoMistakes.has(mistakeKey(m))),
    quizHistory: merged.quizHistory.filter((attempt) => demoAttempts.has(attempt.id)),
  };
}

// ---------------------------------------------------------------- Kiểm tra dữ liệu đọc từ localStorage

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Chuỗi ngày hợp lệ của app luôn là kết quả của toISOString, nên đọc lại phải ra đúng chuỗi cũ. */
const isIso = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
};

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const phases: readonly CardPhase[] = ['new', 'learning', 'review', 'relearning'];
const sourceNames: readonly EnrollmentSource[] = ['roadmap', 'star', 'mistake', 'demo'];

function cleanLog(raw: unknown): SrsReviewLog | null {
  if (!isPlainObject(raw) || typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > 64) return null;
  const key = typeof raw.cardType === 'string' && typeof raw.itemId === 'string' ? parseCardKey(`${raw.cardType}:${raw.itemId}`) : null;
  if (!key || ![1, 2, 3, 4].includes(raw.rating as number) || !isIso(raw.reviewedAt)) return null;
  const duration = raw.durationMs;
  return {
    id: raw.id,
    cardType: key.cardType,
    itemId: key.itemId,
    rating: raw.rating as SrsReviewLog['rating'],
    reviewedAt: raw.reviewedAt,
    durationMs: finite(duration) && duration >= 0 && duration <= 600000 ? Math.round(duration) : null,
    syncedAt: null,
  };
}

function cleanCard(raw: unknown): SrsCardState | null {
  if (!isPlainObject(raw) || !isPlainObject(raw.key)) return null;
  const key: CardKey | null =
    typeof raw.key.cardType === 'string' && typeof raw.key.itemId === 'string'
      ? parseCardKey(`${raw.key.cardType}:${raw.key.itemId}`)
      : null;
  const state = raw.state as CardPhase;
  if (!key || !phases.includes(state) || !isIso(raw.due) || !isIso(raw.addedAt)) return null;
  const numbers = [raw.stability, raw.difficulty, raw.learningStep, raw.scheduledDays, raw.reps, raw.lapses];
  if (!numbers.every(finite)) return null;
  const sources = Array.isArray(raw.sources)
    ? [...new Set(raw.sources.filter((s): s is EnrollmentSource => sourceNames.includes(s as EnrollmentSource)))]
    : [];
  return {
    key,
    sources: sources.length > 0 ? sources : ['demo'],
    addedAt: raw.addedAt,
    state,
    stability: raw.stability as number,
    difficulty: raw.difficulty as number,
    learningStep: raw.learningStep as number,
    scheduledDays: raw.scheduledDays as number,
    reps: raw.reps as number,
    lapses: raw.lapses as number,
    due: raw.due,
    firstReview: isIso(raw.firstReview) ? raw.firstReview : null,
    lastReview: isIso(raw.lastReview) ? raw.lastReview : null,
  };
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value.slice(0, MAX_ITEMS) : []);

function cleanVocab(raw: unknown): UserProgress {
  const out: UserProgress = { starredWords: [], wrongWords: {} };
  if (!isPlainObject(raw)) return out;
  out.starredWords = [...new Set(list(raw.starredWords).filter((id): id is number => finite(id) && Number.isInteger(id)))];
  if (isPlainObject(raw.wrongWords)) {
    for (const [key, count] of Object.entries(raw.wrongWords).slice(0, MAX_ITEMS)) {
      const id = Number(key);
      if (!UNSAFE_KEYS.has(key) && Number.isInteger(id) && finite(count) && count > 0) out.wrongWords[id] = Math.floor(count);
    }
  }
  return out;
}

function cleanKanji(raw: unknown): Record<string, KanjiProgress> {
  const out: Record<string, KanjiProgress> = {};
  if (!isPlainObject(raw)) return out;
  for (const [id, entry] of Object.entries(raw).slice(0, MAX_ITEMS)) {
    if (UNSAFE_KEYS.has(id) || !isPlainObject(entry)) continue;
    const count = (value: unknown) => (finite(value) && value >= 0 ? Math.floor(value) : 0);
    out[id] = {
      kanjiId: id,
      learned: entry.learned === true,
      tutorialSeen: entry.tutorialSeen === true,
      writingAttempts: count(entry.writingAttempts),
      correctAttempts: count(entry.correctAttempts),
      lastPracticedAt: isIso(entry.lastPracticedAt) ? entry.lastPracticedAt : new Date(0).toISOString(),
    };
  }
  return out;
}

function cleanGrammar(raw: unknown): Record<string, GrammarProgress> {
  const out: Record<string, GrammarProgress> = {};
  if (!isPlainObject(raw)) return out;
  for (const [id, scores] of Object.entries(raw).slice(0, MAX_ITEMS)) {
    if (UNSAFE_KEYS.has(id) || !isPlainObject(scores)) continue;
    const clean: Record<string, number> = {};
    for (const [type, score] of Object.entries(scores)) {
      if (!UNSAFE_KEYS.has(type) && finite(score) && score >= 0 && score <= 100) clean[type] = score;
    }
    out[id] = clean as GrammarProgress;
  }
  return out;
}

function cleanMistakes(raw: unknown): GrammarMistake[] {
  return list(raw).filter(
    (m): m is GrammarMistake =>
      isPlainObject(m) &&
      ['id', 'grammarId', 'questionId', 'userAnswer', 'correctAnswer', 'errorType', 'createdAt'].every((k) => typeof m[k] === 'string') &&
      isIso(m.createdAt),
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanQuizHistory(raw: unknown): QuizAttemptRecord[] {
  return list(raw)
    .filter(
      (a): a is QuizAttemptRecord =>
        isPlainObject(a) &&
        typeof a.id === 'string' &&
        UUID.test(a.id) && // cột id của bảng quiz_attempts là uuid
        typeof a.quizType === 'string' &&
        typeof a.level === 'string' &&
        finite(a.score) &&
        finite(a.totalQuestions) &&
        isIso(a.createdAt),
    )
    .map((a) => ({
      ...a,
      durationSeconds: finite(a.durationSeconds) ? Math.max(0, Math.round(a.durationSeconds)) : 0,
      mistakesJson: [],
    }));
}

export function hasAnyProgress(data: DemoProgressData): boolean {
  return (
    data.vocab.starredWords.length > 0 ||
    Object.keys(data.vocab.wrongWords).length > 0 ||
    Object.keys(data.kanji).length > 0 ||
    Object.keys(data.grammar).length > 0 ||
    data.mistakes.length > 0 ||
    data.quizHistory.length > 0
  );
}

/** Ngoài thẻ chưa ôn lần nào: 12 thẻ mẫu không phải tiến độ của người học. */
const isReviewed = (card: SrsCardState) => card.reps > 0 || card.firstReview !== null;

export const summarize = (snapshot: DemoCarryOverSnapshot) => ({
  reviews: snapshot.srsLogs.length,
  cards: snapshot.srsCards.length,
  mistakes: snapshot.mistakes.length,
  stars: snapshot.vocab.starredWords.length,
});

/** Đọc và làm sạch chuỗi JSON của bản chụp. Hỏng hoặc không còn gì để giữ → null. Không đụng tới localStorage. */
export function parseSnapshot(json: string | null, now: Date): DemoCarryOverSnapshot | null {
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isPlainObject(raw) || raw.version !== CARRY_OVER_VERSION || !isIso(raw.createdAt)) return null;
  const age = now.getTime() - Date.parse(raw.createdAt);
  if (age > CARRY_OVER_MAX_AGE_MS || age < -FUTURE_TOLERANCE_MS) return null;

  const logs = new Map<string, SrsReviewLog>();
  for (const item of list(raw.srsLogs).slice(0, MAX_LOGS)) {
    const log = cleanLog(item);
    if (log) logs.set(log.id, log);
  }
  const cards = new Map<string, SrsCardState>();
  for (const item of list(raw.srsCards)) {
    const card = cleanCard(item);
    if (card && isReviewed(card)) cards.set(`${card.key.cardType}:${card.key.itemId}`, card);
  }
  const snapshot: DemoCarryOverSnapshot = {
    version: CARRY_OVER_VERSION,
    createdAt: raw.createdAt,
    srsLogs: [...logs.values()],
    srsCards: [...cards.values()],
    vocab: cleanVocab(raw.vocab),
    kanji: cleanKanji(raw.kanji),
    grammar: cleanGrammar(raw.grammar),
    mistakes: cleanMistakes(raw.mistakes),
    quizHistory: cleanQuizHistory(raw.quizHistory),
  };
  return snapshot.srsLogs.length > 0 || hasAnyProgress(snapshot) ? snapshot : null;
}

// ---------------------------------------------------------------- Lưu và đọc bản chụp

const byteLength = (text: string) => new TextEncoder().encode(text).length;

function readStored(): string | null {
  try {
    return localStorage.getItem(CARRY_OVER_KEY);
  } catch {
    return null;
  }
}

/** Bản chụp còn dùng được, không xóa gì: an toàn để gọi lúc render. */
export function peekCarryOver(now = new Date()): DemoCarryOverSnapshot | null {
  return parseSnapshot(readStored(), now);
}

export function discardCarryOver(): void {
  try {
    localStorage.removeItem(CARRY_OVER_KEY);
  } catch {
    // Bộ nhớ bị chặn: không có gì để xóa
  }
}

/** Xóa bản chụp đã hết hạn hoặc hỏng. Gọi sau khi đăng nhập. */
export function purgeStaleCarryOver(now = new Date()): void {
  if (readStored() !== null && peekCarryOver(now) === null) discardCarryOver();
}

/** Thu dữ liệu của phiên dùng thử đang chạy. null khi chưa có gì đáng giữ. */
export async function captureDemoProgress(now = new Date()): Promise<DemoCarryOverSnapshot | null> {
  const store = await openSrsStore(DEMO_USER_ID);
  const [logs, cards] = await Promise.all([store.listLogs(), store.listCards()]);
  const draft = {
    version: CARRY_OVER_VERSION,
    createdAt: now.toISOString(),
    srsLogs: logs,
    srsCards: cards.filter(isReviewed),
    vocab: getInMemoryUserProgress(DEMO_USER_ID),
    kanji: getInMemoryKanjiState(DEMO_USER_ID).progress,
    grammar: getInMemoryGrammarMap(DEMO_USER_ID),
    mistakes: getInMemoryMistakes(DEMO_USER_ID),
    quizHistory: getInMemoryQuizHistory(DEMO_USER_ID),
  };
  // Qua cùng bộ lọc với lúc đọc lại, nên chỉ lưu thứ đọc lại được
  return parseSnapshot(JSON.stringify(draft), now);
}

/**
 * Lưu bản chụp trước khi thoát dùng thử. Quá 200KB thì bỏ dần phần ít quan trọng (tiến độ, rồi thẻ, giữ lịch sử
 * ôn). Không bao giờ ném lỗi, vì việc này không được chặn người dùng tạo tài khoản. Trả true nếu đã lưu.
 */
export async function snapshotDemoProgress(now = new Date()): Promise<boolean> {
  try {
    const snapshot = await captureDemoProgress(now);
    if (!snapshot) {
      discardCarryOver();
      return false;
    }
    const tiers: DemoCarryOverSnapshot[] = [
      snapshot,
      { ...snapshot, ...emptyProgress() },
      { ...snapshot, ...emptyProgress(), srsCards: [] },
    ];
    for (const tier of tiers) {
      const json = JSON.stringify(tier);
      if (byteLength(json) > CARRY_OVER_MAX_BYTES) continue;
      localStorage.setItem(CARRY_OVER_KEY, json);
      return true;
    }
  } catch (error) {
    console.warn('Không lưu được tiến độ dùng thử:', error);
  }
  return false;
}

// ---------------------------------------------------------------- Gộp thẻ ôn vào kho của tài khoản

/**
 * Lịch sử ôn là dữ liệu gốc: thêm log (trùng id thì bỏ qua), rồi dựng lại lịch của từng thẻ từ TOÀN BỘ log của thẻ
 * trong kho tài khoản. Nhờ vậy cùng một thẻ có log ở cả hai bên vẫn ra lịch đúng, và gộp hai lần không đổi gì.
 */
export async function carryOverSrs(
  store: SrsStore,
  snapshot: Pick<DemoCarryOverSnapshot, 'srsLogs' | 'srsCards'>,
  engine: SrsEngine = srsEngine,
): Promise<{ logsAdded: number; cards: number }> {
  const logsAdded = await store.appendLogs(snapshot.srsLogs);
  const cards: SrsCardState[] = [];
  for (const card of snapshot.srsCards) {
    const schedule = engine.replay(card.key, await store.listLogs({ key: card.key }));
    if (schedule) cards.push({ ...card, ...schedule });
  }
  await store.putCards(cards);
  return { logsAdded, cards: cards.length };
}

// ---------------------------------------------------------------- Giữ tiến độ

/** Việc đọc/ghi thật. Tách ra để thử được mà không cần Supabase hay Redux. */
export interface CarryOverIo {
  readAccount(userId: string): AccountProgress;
  /** Ghi lên cloud đúng các dòng đã chạm tới. Ném lỗi khi ghi hỏng: lúc đó chưa có gì đổi ở máy. */
  writeCloud(userId: string, changed: AccountProgress): Promise<void>;
  /** Cập nhật bộ nhớ và giao diện sau khi cloud đã nhận. */
  commitLocal(userId: string, merged: AccountProgress): void;
  openStore(userId: string): Promise<SrsStore>;
}

/**
 * Giữ: gộp, ghi cloud trước (hỏng thì dừng, bản chụp còn nguyên để thử lại), rồi thẻ ôn, rồi cập nhật giao diện,
 * cuối cùng mới xóa bản chụp. Chạy lại bao nhiêu lần cũng ra cùng kết quả.
 */
export async function keepDemoProgress(userId: string, snapshot: DemoCarryOverSnapshot, io: CarryOverIo): Promise<void> {
  const merged = mergeDemoIntoAccount(io.readAccount(userId), snapshot);
  if (hasAnyProgress(snapshot)) await io.writeCloud(userId, restrictToDemoItems(merged, snapshot));
  await carryOverSrs(await io.openStore(userId), snapshot);
  io.commitLocal(userId, merged);
  discardCarryOver();
}

/** Việc đọc/ghi thật: RAM + Redux của tài khoản đang đăng nhập và Supabase. */
export function createCarryOverIo(dispatch: AppDispatch): CarryOverIo {
  return {
    readAccount: (userId) => ({
      vocab: loadUserProgress(userId),
      kanji: getInMemoryKanjiState(userId).progress,
      grammar: getInMemoryGrammarMap(userId),
      mistakes: getInMemoryMistakes(userId),
      quizHistory: loadQuizHistory(userId),
    }),
    async writeCloud(userId, changed) {
      const sb = supabase;
      if (!sb || !isSupabaseAccountUuid(userId)) throw new Error('Chưa kết nối được tài khoản');
      const rows = serializeToCloudRows(userId, changed.vocab, changed.kanji, changed.grammar, changed.mistakes);
      if (rows.length > 0) await bulkUpsertProgressDirectToSupabase(userId, rows);
      for (const attempt of changed.quizHistory) {
        const saved = await runCloudWrite(
          'demo quiz attempt',
          () =>
            sb.from('quiz_attempts').insert({
              id: attempt.id,
              user_id: userId,
              quiz_type: attempt.quizType,
              level: attempt.level,
              score: attempt.score,
              total_questions: attempt.totalQuestions,
              duration_seconds: attempt.durationSeconds,
              mistakes_json: attempt.mistakesJson,
              created_at: attempt.createdAt,
            }),
          { duplicateIsSuccess: true, notify: false },
        );
        if (!saved) throw new Error('Không lưu được lịch sử bài làm');
      }
    },
    commitLocal(userId, merged) {
      commitUserProgress(merged.vocab, userId);
      dispatch(hydrateKanjiState({ progress: merged.kanji, tutorialSeen: Object.keys(merged.kanji).length > 0 }));
      dispatch(hydrateGrammarProgress(merged.grammar));
      dispatch(hydrateMistakes(merged.mistakes));
      saveQuizHistory(merged.quizHistory, userId);
    },
    openStore: (userId) => openSrsStore(userId),
  };
}

// ---------------------------------------------------------------- Thẻ mời đăng nhập (FR-63)

export const SAVE_PROMPT_HIDDEN_KEY = 'nihongo_save_prompt_hidden_until_v1';
export const SAVE_PROMPT_SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

/** Còn trong thời gian ẩn sau "Để sau" không. Giá trị hỏng hoặc không đọc được thì coi là không ẩn. */
export function isSavePromptSnoozed(now = new Date()): boolean {
  try {
    const until = Date.parse(localStorage.getItem(SAVE_PROMPT_HIDDEN_KEY) ?? '');
    return Number.isFinite(until) && now.getTime() < until;
  } catch {
    return false;
  }
}

export function snoozeSavePrompt(now = new Date()): void {
  try {
    localStorage.setItem(SAVE_PROMPT_HIDDEN_KEY, new Date(now.getTime() + SAVE_PROMPT_SNOOZE_MS).toISOString());
  } catch {
    // Không lưu được: lần sau thẻ hiện lại, không sao
  }
}
