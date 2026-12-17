/**
 * Nạp thẻ ôn (FR-66): bài đã học trong lộ trình, từ và Kanji gắn sao, câu ngữ pháp và JLPT làm sai.
 * Đọc dữ liệu (collectEnrollment) tách khỏi so khớp (mergeEnrollment).
 */
import type { CardKey, EnrollmentSource, SrsCardState, SrsEngine, SrsStore } from '../../types/srs';
import type { GrammarMistake } from '../../types/grammar';
import type { JLPTLevel } from '../../types/quiz';
import type { CmsSnapshot } from '../adminCmsService';
import { getInMemoryMistakes, getInMemoryUserProgress } from '../cloudProgressWriter';
import { ensureJlptCurriculumLoaded, getCurriculumSnapshotSync, getLiveVocabForUnit } from '../curriculumStore';
import { isJlptDatasetLoaded } from '../jlptDatasetLoader';
import { loadSavedKanjiIds } from '../kanjiBookmarkService';
import {
  generateStageMap,
  getRecommendedFixedStageCount,
  loadStageRoadmapState,
  type RoadmapStage,
  type UserStageRoadmapState,
} from '../stageRoadmapService';
import { cardKeyToString, parseCardKey, srsEngine } from './srsEngine';

export interface EnrollmentCandidate {
  key: CardKey;
  source: EnrollmentSource;
}

// ---------------------------------------------------------------- Gom mục

const LEVELS: readonly string[] = ['N5', 'N4', 'N3', 'N2', 'N1'] satisfies JLPTLevel[];

function toLevel(value: string | null | undefined): JLPTLevel | null {
  const level = value?.toUpperCase() ?? '';
  return LEVELS.includes(level) ? (level as JLPTLevel) : null;
}

/** Các mục mà một đường dẫn bài học dạy. Đường dẫn không gắn với bài cụ thể (game, đề thi…) → rỗng. */
export function itemsOfLessonLink(to: string, snapshot: CmsSnapshot): CardKey[] {
  const url = new URL(to, 'https://app.local');
  let parts: string[];
  try {
    parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return [];
  }
  const params = url.searchParams;

  if (parts[0] === 'vocabulary' || parts[0] === 'flashcard') {
    const isQuiz = parts[1] === 'quiz';
    const level = toLevel(isQuiz ? params.get('level') : parts[1]);
    // /vocabulary/n5/book/<sách>/<bài> hoặc dạng cũ /vocabulary/n5/<bài>
    const unit = isQuiz
      ? (params.get('unitDbId') ?? params.get('unit'))
      : parts[2] === 'book'
        ? parts[4]
        : parts[2];
    if (!level || !unit) return [];
    const unitKey = Number.isFinite(Number(unit)) ? Number(unit) : unit;
    return getLiveVocabForUnit(snapshot, level, unitKey).map((word) => ({ cardType: 'vocab', itemId: String(word.id) }));
  }

  if (parts[0] === 'kanji' && parts.length === 1) {
    // Cùng cách chia nhóm với KanjiDashboard
    const level = toLevel(params.get('level'));
    const group = Math.max(0, Number(params.get('group')) || 0);
    const size = Math.max(1, Math.min(20, Number(params.get('size')) || 5));
    const kanjis = snapshot.kanjis.filter((kanji) => kanji.jlptLevel === level);
    if (!level || group === 0 || kanjis.length === 0) return [];
    const start = ((group - 1) * size) % kanjis.length;
    return Array.from({ length: Math.min(size, kanjis.length) }, (_, i) => ({
      cardType: 'kanji',
      itemId: kanjis[(start + i) % kanjis.length].id,
    }));
  }

  if (parts[0] === 'grammar' && parts.length >= 3) {
    return snapshot.grammars
      .filter((rule) => rule.bookId === parts[1] && rule.chapterId === parts[2])
      .map((rule) => ({ cardType: 'grammar', itemId: rule.id }));
  }

  return [];
}

/** 'fixed-n5-minna-n5-s3-t1' → cấp độ và giáo trình. Người dùng có thể đã học nhiều giáo trình. */
function fixedRoadmapsOf(state: UserStageRoadmapState): Array<{ level: JLPTLevel; textbookId: string }> {
  const found = new Map<string, { level: JLPTLevel; textbookId: string }>();
  for (const id of [...Object.keys(state.completedStages), ...state.completedTaskIds]) {
    const match = /^fixed-(n[1-5])-(.+?)-s\d+(?:-|$)/.exec(id);
    const level = toLevel(match?.[1]);
    if (match && level) found.set(`${level}|${match[2]}`, { level, textbookId: match[2] });
  }
  return [...found.values()];
}

/** Đường dẫn của các việc đã xong, theo thứ tự lộ trình. */
export function completedLessonLinks(state: UserStageRoadmapState, snapshot: CmsSnapshot, userId: string): string[] {
  const customPlans = new Map(
    [...state.customRoadmaps, ...(state.customConfig ? [state.customConfig] : [])].map((plan) => [plan.id, plan]),
  );
  const stages: RoadmapStage[] = [
    ...fixedRoadmapsOf(state).flatMap(({ level, textbookId }) =>
      generateStageMap({
        mode: 'fixed',
        level,
        textbookId,
        userId,
        snapshot,
        startDate: state.fixedStartDate,
        dailyMinutesTarget: state.fixedDailyMinutesTarget,
        totalStages: getRecommendedFixedStageCount(level, textbookId, state.fixedDailyMinutesTarget),
      }),
    ),
    ...[...customPlans.values()].flatMap((plan) =>
      generateStageMap({
        mode: 'custom',
        customRoadmapId: plan.id,
        level: plan.level,
        textbookId: plan.textbookId,
        userId,
        snapshot,
        startDate: plan.startDate,
        dailyMinutesTarget: plan.dailyMinutesTarget,
        totalStages: plan.totalStages,
        studyWeekdays: plan.studyWeekdays,
        skills: plan.skills,
        stageOverrides: plan.stageOverrides,
        includeKanaStarter: plan.includeKanaStarter,
      }),
    ),
  ];

  const doneTasks = new Set(state.completedTaskIds);
  const links = stages.flatMap((stage) => {
    // Chặng bảng chữ cái mượn từ của Bài 1 để tập đọc chữ, chưa phải học Bài 1
    if (/-kana-s\d+$/.test(stage.id)) return [];
    const isStageDone = Boolean(state.completedStages[stage.id]);
    return stage.tasks.filter((task) => isStageDone || doneTasks.has(task.id)).map((task) => task.to);
  });
  return [...new Set(links)];
}

/** Câu JLPT thành thẻ theo câu; câu ngữ pháp thành thẻ theo MẪU ngữ pháp. */
export function itemOfMistake(mistake: Pick<GrammarMistake, 'grammarId' | 'questionId'>): CardKey {
  return mistake.grammarId.startsWith('JLPT_')
    ? { cardType: 'jlpt', itemId: mistake.questionId }
    : { cardType: 'grammar', itemId: mistake.grammarId };
}

/**
 * Đọc mọi mục cần có thẻ. Câu sai và mục gắn sao đứng trước bài đã học: người dùng cũ nạp bù cả nghìn từ,
 * mỗi ngày chỉ mở vài thẻ mới, nên mục đang yếu phải tới lượt trước.
 *
 * Từ gắn sao và câu sai đọc từ bộ nhớ, chỉ có sau khi tải xong tiến độ từ cloud. Gọi sớm thì nạp thiếu,
 * lần gọi sau sẽ bù.
 */
export function collectEnrollment(userId: string, snapshot: CmsSnapshot = getCurriculumSnapshotSync()): EnrollmentCandidate[] {
  const from = (source: EnrollmentSource, keys: CardKey[]) => keys.map((key) => ({ key, source }));
  const candidates = [
    ...from('mistake', getInMemoryMistakes(userId).map(itemOfMistake)),
    ...from('star', [
      ...getInMemoryUserProgress(userId).starredWords.map((id): CardKey => ({ cardType: 'vocab', itemId: String(id) })),
      ...loadSavedKanjiIds(userId).map((id): CardKey => ({ cardType: 'kanji', itemId: id })),
    ]),
    ...completedLessonLinks(loadStageRoadmapState(userId), snapshot, userId).flatMap((to) =>
      from('roadmap', itemsOfLessonLink(to, snapshot)),
    ),
  ];

  // Nội dung đã bị gỡ khỏi app thì không tạo thẻ rỗng. Mã câu đọc hiểu khác giữa hai nơi: snapshot ghi
  // '<bài đọc>_<câu>' còn câu sai ghi '<câu>'; với bài do Admin thêm thì ngược lại, câu sai ghi '<bài>_q1'.
  const known = new Set<string>([
    ...snapshot.vocabularies.map((word) => `vocab:${word.id}`),
    ...snapshot.kanjis.map((kanji) => `kanji:${kanji.id}`),
    ...snapshot.grammars.map((rule) => `grammar:${rule.id}`),
    ...snapshot.jlptQuestions.flatMap(({ id }) => [`jlpt:${id}`, `jlpt:${id.slice(id.lastIndexOf('_') + 1)}`, `jlpt:${id}_q1`]),
  ]);
  return candidates.filter(({ key }) => known.has(cardKeyToString(key)));
}

// ---------------------------------------------------------------- So khớp

/**
 * Trả các thẻ cần ghi: thẻ mới, và thẻ cũ có thêm nguồn. Không có gì thay đổi → mảng rỗng.
 * Không bao giờ đụng tới lịch ôn của thẻ đã có, cũng không xóa thẻ khi bỏ sao.
 */
export function mergeEnrollment(
  existing: readonly SrsCardState[],
  candidates: readonly EnrollmentCandidate[],
  now: Date,
  engine: SrsEngine = srsEngine,
): SrsCardState[] {
  const cards = new Map(existing.map((card) => [cardKeyToString(card.key), card]));
  const changed = new Map<string, SrsCardState>();

  for (const { key, source } of candidates) {
    const id = cardKeyToString(key);
    if (!parseCardKey(id)) continue;
    const card = cards.get(id);
    if (card?.sources.includes(source)) continue;
    // Cách nhau 1ms để thẻ mới giữ đúng thứ tự nạp
    const next = card
      ? { ...card, sources: [...card.sources, source] }
      : engine.createCard(key, [source], new Date(now.getTime() + cards.size - existing.length));
    cards.set(id, next);
    changed.set(id, next);
  }
  return [...changed.values()];
}

/** Nạp các thẻ còn thiếu vào kho. Chạy bao nhiêu lần cũng ra cùng kết quả. */
export async function reconcileEnrollment(
  store: SrsStore,
  userId: string,
  now = new Date(),
): Promise<{ added: number; updated: number }> {
  const existing = await store.listCards();
  const hasJlptMistakes = getInMemoryMistakes(userId).some((mistake) =>
    mistake.grammarId.startsWith('JLPT_'),
  );
  if (hasJlptMistakes && !isJlptDatasetLoaded()) {
    try {
      await ensureJlptCurriculumLoaded();
    } catch (error) {
      console.warn('Không tải được dữ liệu JLPT khi nạp thẻ ôn:', error);
    }
  }
  const changed = mergeEnrollment(existing, collectEnrollment(userId), now);
  if (changed.length > 0) await store.putCards(changed);
  const known = new Set(existing.map((card) => cardKeyToString(card.key)));
  const added = changed.filter((card) => !known.has(cardKeyToString(card.key))).length;
  return { added, updated: changed.length - added };
}
