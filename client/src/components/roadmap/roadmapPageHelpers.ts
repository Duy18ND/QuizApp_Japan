import type {
  RepeatMinutesOption,
  RoadmapMode,
  RoadmapStage,
  StageSkill,
  StageTask,
  UserStageRoadmapState,
} from '../../services/stageRoadmapService';
import type { StageBossRecord } from '../../utils/stageBriefingBuilder';
import type { StudyLevel } from '../../services/userLevelService';

export const LEVELS: StudyLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];
export const ALL_SKILLS: StageSkill[] = [
  'vocab',
  'kanji',
  'grammar',
  'quiz',
  'reading',
  'listening',
  'review',
];
export const REPEAT_OPTIONS: RepeatMinutesOption[] = [5, 10, 15];

export function chunkStages(stages: RoadmapStage[], chunkSize = 10): RoadmapStage[][] {
  const byChunkNum = new Map<number, RoadmapStage[]>();
  for (const st of stages) {
    const list = byChunkNum.get(st.chunkNumber) ?? [];
    list.push(st);
    byChunkNum.set(st.chunkNumber, list);
  }
  const grouped = Array.from(byChunkNum.values());
  if (grouped.length > 0) return grouped;
  const chunks: RoadmapStage[][] = [];
  for (let i = 0; i < stages.length; i += chunkSize) {
    chunks.push(stages.slice(i, i + chunkSize));
  }
  return chunks;
}

export function resolveStageStars(
  stage: RoadmapStage,
  roadmapState: Pick<UserStageRoadmapState, 'completedStages' | 'completedTaskIds'>,
  passedBossStages: Record<string, StageBossRecord>,
): 0 | 1 | 2 | 3 {
  const rec = roadmapState.completedStages[stage.id];
  if (!rec) return 0;
  const allDone =
    stage.tasks.length === 0 ||
    stage.tasks.every((t) => roadmapState.completedTaskIds.includes(t.id));
  const bossRec = passedBossStages[stage.id];
  if (allDone && (!bossRec?.isJumpPass || rec.onlineMinutesSpent >= stage.minOnlineMinutes)) {
    return 3;
  }
  return rec.stars;
}

export type StageSessionModeTarget = 'vocab' | 'kanji' | 'briefing' | 'reading' | 'listening';

export interface StageTaskDisplay {
  isWritingTask: boolean;
  sessionModeTarget: StageSessionModeTarget | null;
  compactTitle: string;
  compactSub: string;
}

/** Short, crisp task title & 1-line subtitle (keeps custom user titles intact) */
export function describeStageTask(
  task: StageTask,
  phase: 'study' | 'practice',
  activeMode: RoadmapMode,
  pace: { kanjiCount: number; vocabQuizCount: number },
): StageTaskDisplay {
  const isWritingTask = task.to.startsWith('/games?game=shooter') || task.to.startsWith('/vocabulary/writing');
  const isKanaTask =
    task.to.includes('/kana') ||
    task.title.toLowerCase().includes('hiragana') ||
    task.title.toLowerCase().includes('katakana');
  let sessionModeTarget: StageSessionModeTarget | null = null;
  if (!isWritingTask && !isKanaTask && activeMode !== 'custom') {
    if (task.skill === 'vocab' && phase === 'study') sessionModeTarget = 'vocab';
    else if (task.skill === 'kanji') sessionModeTarget = 'kanji';
    else if (task.skill === 'grammar' && phase === 'study') sessionModeTarget = 'briefing';
    else if (task.skill === 'reading') sessionModeTarget = 'reading';
    else if (task.skill === 'listening') sessionModeTarget = 'listening';
  }

  const compactTitle =
    activeMode === 'custom'
      ? task.title
      : sessionModeTarget === 'vocab'
        ? 'Từ vựng (Lật thẻ)'
        : sessionModeTarget === 'kanji'
          ? `${pace.kanjiCount} chữ Kanji`
          : sessionModeTarget === 'briefing'
            ? 'Ngữ pháp bài học'
            : sessionModeTarget === 'reading'
              ? 'Đọc hiểu ngắn'
              : sessionModeTarget === 'listening'
                ? 'Nghe hiểu & Script'
                : isWritingTask
                  ? 'Luyện gõ từ vựng'
                  : task.skill === 'quiz'
                    ? `Quiz nhanh ${pace.vocabQuizCount} câu`
                    : task.title.replace(/\s*\([^)]*\)/g, '').trim();

  const compactSub =
    activeMode === 'custom'
      ? task.subtitle
      : sessionModeTarget === 'vocab'
        ? 'Lật thẻ nhớ nghĩa → Quiz 100%'
        : sessionModeTarget === 'kanji'
          ? 'Hán Việt, On–Kun → Quiz 100%'
          : sessionModeTarget === 'briefing'
            ? 'Đọc từng mẫu → Bài tập 100%'
            : sessionModeTarget === 'reading'
              ? 'Đọc đoạn văn → Trả lời đúng 100%'
              : sessionModeTarget === 'listening'
                ? 'Nghe ẩn Script → Mở Script 100%'
                : isWritingTask
                  ? 'Gõ chuẩn trường âm & âm ngắt'
                  : task.skill === 'quiz'
                    ? 'Sai làm lại tới đúng 100%'
                    : task.subtitle;

  return { isWritingTask, sessionModeTarget, compactTitle, compactSub };
}
