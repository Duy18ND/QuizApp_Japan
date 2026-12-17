import React, { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Badge, Button, Chip, Field, Input, Modal, Notice, Select, useToast } from '../ui';
import { cn } from '../../lib/cn';
import { ALL_DAYS_ORDERED } from '../../services/notificationService';
import {
  getVocabTextbooksForLevel,
  resolveActiveVocabTextbook,
} from '../../data/vocabTextbooks';
import {
  ROADMAP_QUICK_TEMPLATES,
  type RoadmapQuickTemplate,
} from '../../data/roadmapTemplates';
import {
  calculateRoadmapForecast,
  createDefaultCustomConfig,
  DAILY_PACE_PRESETS,
  getDailySessions,
  getRecommendedFixedStageCount,
  getStageCountForDailyMinutes,
  STAGE_SKILL_META,
  type CustomRoadmapConfig,
  type RepeatMinutesOption,
  type TotalStagesOption,
} from '../../services/stageRoadmapService';
import type { StudyLevel } from '../../services/userLevelService';
import { ALL_SKILLS, LEVELS, REPEAT_OPTIONS } from './roadmapPageHelpers';

interface CustomRoadmapBuilderModalProps {
  open: boolean;
  onClose: () => void;
  /** Opened from `?create=1`: saving always makes a new roadmap */
  isNew: boolean;
  defaultLevel: StudyLevel;
  defaultTextbookId: string | null | undefined;
  userId: string | undefined;
  todayKey: string;
  onSave: (config: CustomRoadmapConfig) => void;
}

/** Custom Roadmap Builder Modal */
export const CustomRoadmapBuilderModal: React.FC<CustomRoadmapBuilderModalProps> = ({
  open,
  onClose,
  isNew,
  defaultLevel,
  defaultTextbookId,
  userId,
  todayKey,
  onSave,
}) => {
  const { toast } = useToast();
  const [draftConfig, setDraftConfig] = useState<CustomRoadmapConfig>(() =>
    createDefaultCustomConfig(defaultLevel, userId, defaultTextbookId),
  );

  const draftEffectiveTotalStages =
    draftConfig.totalStages +
    (draftConfig.level === 'N5' && draftConfig.includeKanaStarter ? 5 : 0);

  const draftForecast = useMemo(
    () =>
      calculateRoadmapForecast({
        totalStages: draftEffectiveTotalStages,
        completedCount: 0,
        startDate: draftConfig.startDate,
        studyWeekdays: draftConfig.studyWeekdays,
        todayKey,
        sessionsPerDay: getDailySessions(draftConfig.dailyMinutesTarget).count,
      }),
    [draftConfig.dailyMinutesTarget, draftConfig.startDate, draftConfig.studyWeekdays, draftEffectiveTotalStages, todayKey],
  );

  const handleApplyQuickTemplate = (tpl: RoadmapQuickTemplate) => {
    const nextBook = resolveActiveVocabTextbook(draftConfig.level, userId, draftConfig.textbookId);
    setDraftConfig({
      ...draftConfig,
      name: `${draftConfig.level} · ${tpl.nameSuffix}`,
      textbookId: nextBook.id,
      dailyMinutesTarget: tpl.dailyMinutesTarget,
      totalStages: tpl.totalStages,
      studyWeekdays: [...tpl.studyWeekdays],
      skills: [...tpl.skills],
      includeKanaStarter: draftConfig.level === 'N5' ? Boolean(tpl.includeKanaStarter) : false,
      chunkTitles: tpl.chunkTitles ? { ...tpl.chunkTitles } : {},
    });
    toast({
      title: `Đã áp dụng mẫu "${tpl.title}" (${tpl.dailyMinutesTarget}p/ngày · ${tpl.totalStages} buổi)`,
      tone: 'info',
    });
  };

  const handleSaveCustomRoadmap = () => {
    const cleanConfig: CustomRoadmapConfig = {
      ...draftConfig,
      id:
        isNew || !draftConfig.id
          ? `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
          : draftConfig.id,
      name: draftConfig.name.trim() || `Lộ trình ${draftConfig.level}`,
      studyWeekdays:
        draftConfig.studyWeekdays.length > 0
          ? draftConfig.studyWeekdays
          : [1, 2, 3, 4, 5, 6, 0],
      skills: draftConfig.skills.length > 0 ? draftConfig.skills : ['vocab', 'quiz', 'review'],
    };
    onSave(cleanConfig);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Tạo lộ trình mới (Tự thiết kế riêng)"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="button"
            variant="primary"
            leftIcon={<Sparkles className="size-4" aria-hidden />}
            onClick={handleSaveCustomRoadmap}
          >
            Lưu &amp; Tạo bản đồ Màn
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* 1-Tap Quick Templates */}
        <div className="space-y-2 rounded-xl border border-line bg-surface-2/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-fg">
              Chọn nhanh từ 4 mẫu có sẵn (1 chạm điền tự động):
            </span>
            <span className="text-[11px] text-muted">Hoặc tự chỉnh chi tiết bên dưới</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ROADMAP_QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleApplyQuickTemplate(tpl)}
                className="flex cursor-pointer flex-col gap-1 rounded-xl border border-line bg-surface p-2.5 text-left transition-colors hover:border-primary hover:bg-primary-soft/35"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-fg">{tpl.title}</span>
                  <Badge tone="primary" className="px-1.5 py-0 text-[10px]">
                    {tpl.badge}
                  </Badge>
                </div>
                <p className="text-[11px] leading-relaxed text-muted">{tpl.summary}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Tên lộ trình" htmlFor="custom-roadmap-name">
            <Input
              id="custom-roadmap-name"
              value={draftConfig.name}
              onChange={(e) => setDraftConfig({ ...draftConfig, name: e.target.value })}
              placeholder="VD: Chinh phục N3 trong 30 ngày"
            />
          </Field>
          <Field label="Ngày bắt đầu" htmlFor="custom-start-date">
            <Input
              id="custom-start-date"
              type="date"
              value={draftConfig.startDate}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, startDate: e.target.value || todayKey })
              }
            />
          </Field>
          <Field label="Trình độ JLPT" htmlFor="custom-level">
            <Select
              id="custom-level"
              value={draftConfig.level}
              onChange={(e) => {
                const nextLvl = e.target.value as StudyLevel;
                const nextBook = resolveActiveVocabTextbook(nextLvl, userId);
                const recommendedTotal = getRecommendedFixedStageCount(
                  nextLvl,
                  nextBook.id,
                  draftConfig.dailyMinutesTarget,
                );
                const isAutoNamed =
                  !draftConfig.name.trim() || draftConfig.name.trim().startsWith('Lộ trình ');
                setDraftConfig({
                  ...draftConfig,
                  level: nextLvl,
                  textbookId: nextBook.id,
                  totalStages: recommendedTotal,
                  name: isAutoNamed
                    ? `Lộ trình ${nextLvl} · ${nextBook.shortTitle}`
                    : draftConfig.name,
                });
              }}
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  JLPT {lvl}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Giáo trình chính" htmlFor="custom-book">
            <Select
              id="custom-book"
              value={draftConfig.textbookId}
              onChange={(e) => {
                const nextBookId = e.target.value;
                const nextBook = getVocabTextbooksForLevel(draftConfig.level).find(
                  (b) => b.id === nextBookId,
                );
                const recommendedTotal = getRecommendedFixedStageCount(
                  draftConfig.level,
                  nextBookId,
                  draftConfig.dailyMinutesTarget,
                );
                const isAutoNamed =
                  !draftConfig.name.trim() || draftConfig.name.trim().startsWith('Lộ trình ');
                setDraftConfig({
                  ...draftConfig,
                  textbookId: nextBookId,
                  totalStages: recommendedTotal,
                  name:
                    isAutoNamed && nextBook
                      ? `Lộ trình ${draftConfig.level} · ${nextBook.shortTitle}`
                      : draftConfig.name,
                });
              }}
            >
              {getVocabTextbooksForLevel(draftConfig.level).map((book) => (
                <option key={book.id} value={book.id}>
                  {book.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {/* Interactive Daily Study Pace -> Auto-syncs Timeline session count */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-fg">
              Chọn thời lượng học mỗi ngày (tự tính số buổi Timeline)
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {DAILY_PACE_PRESETS.map((preset) => {
              const selected = draftConfig.dailyMinutesTarget === preset.minutes;
              return (
                <button
                  key={preset.minutes}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setDraftConfig({
                      ...draftConfig,
                      dailyMinutesTarget: preset.minutes,
                      totalStages: getStageCountForDailyMinutes(preset.minutes),
                    })
                  }
                  className={cn(
                    'flex cursor-pointer flex-col items-start gap-0.5 rounded-xl border p-2.5 text-left transition-colors',
                    selected
                      ? 'border-primary bg-primary-soft/70 text-primary-fg'
                      : 'border-line bg-surface-2/60 text-fg hover:border-primary/60 hover:bg-surface-2',
                  )}
                >
                  <span className="text-xs font-bold tabular">{preset.label}</span>
                  <span className="text-[11px] font-semibold tabular">
                    {preset.stages} buổi
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Tổng số buổi (có thể chỉnh tay)" htmlFor="custom-total-stages">
            <Select
              id="custom-total-stages"
              value={draftConfig.totalStages}
              onChange={(e) =>
                setDraftConfig({
                  ...draftConfig,
                  totalStages: Number(e.target.value) as TotalStagesOption,
                })
              }
            >
              <option value={60}>60 buổi (6 Chặng)</option>
              <option value={45}>45 buổi (5 Chặng)</option>
              <option value={40}>40 buổi (4 Chặng)</option>
              <option value={35}>35 buổi (4 Chặng)</option>
              <option value={30}>30 buổi (3 Chặng)</option>
              <option value={20}>20 buổi (2 Chặng — Gọn nhanh)</option>
              <option value={10}>10 buổi (1 Chặng — Ôn cấp tốc)</option>
            </Select>
          </Field>
          <Field label="Giờ nhắc & Nhắc lặp" htmlFor="custom-reminder-time">
            <div className="flex gap-2">
              <Input
                id="custom-reminder-time"
                type="time"
                value={draftConfig.reminderTime}
                onChange={(e) =>
                  setDraftConfig({ ...draftConfig, reminderTime: e.target.value || '20:00' })
                }
                className="flex-1"
              />
              <Select
                aria-label="Chu kỳ nhắc lặp"
                value={draftConfig.repeatIntervalMinutes}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    repeatIntervalMinutes: Number(e.target.value) as RepeatMinutesOption,
                  })
                }
                className="w-24"
              >
                {REPEAT_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}p
                  </option>
                ))}
              </Select>
            </div>
          </Field>
        </div>

        {draftConfig.level === 'N5' && (
          <div className="space-y-1.5 rounded-xl border border-line bg-surface-2/50 p-3">
            <p className="text-xs font-bold text-fg">
              Điểm xuất phát N5 (Bảng chữ cái Hiragana &amp; Katakana)
            </p>
            <div className="flex flex-wrap gap-2">
              <Chip
                selected={!draftConfig.includeKanaStarter}
                onClick={() =>
                  setDraftConfig({ ...draftConfig, includeKanaStarter: false })
                }
              >
                Đã thuộc Kana · Học thẳng Bài 1
              </Chip>
              <Chip
                selected={Boolean(draftConfig.includeKanaStarter)}
                onClick={() =>
                  setDraftConfig({ ...draftConfig, includeKanaStarter: true })
                }
              >
                + Thêm Chặng 0: Học Hiragana &amp; Katakana trước (5 màn)
              </Chip>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-fg">Các ngày học trong tuần</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: 'Cả tuần', days: [1, 2, 3, 4, 5, 6, 0] },
                { label: 'T2–T6', days: [1, 2, 3, 4, 5] },
                { label: 'T2, T4, T6', days: [1, 3, 5] },
              ].map((quick) => (
                <button
                  key={quick.label}
                  type="button"
                  onClick={() => setDraftConfig({ ...draftConfig, studyWeekdays: quick.days })}
                  className="cursor-pointer rounded-md border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-muted hover:border-primary hover:text-primary-fg"
                >
                  {quick.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_DAYS_ORDERED.map((d) => {
              const active = draftConfig.studyWeekdays.includes(d.day);
              return (
                <Chip
                  key={d.day}
                  selected={active}
                  onClick={() => {
                    const nextDays = active
                      ? draftConfig.studyWeekdays.filter((x) => x !== d.day)
                      : [...draftConfig.studyWeekdays, d.day];
                    if (nextDays.length > 0) {
                      setDraftConfig({ ...draftConfig, studyWeekdays: nextDays });
                    }
                  }}
                >
                  {d.shortLabel}
                </Chip>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-fg">Kỹ năng đưa vào các Màn</p>
          <div className="flex flex-wrap gap-1.5">
            {ALL_SKILLS.map((sk) => {
              const active = draftConfig.skills.includes(sk);
              return (
                <Chip
                  key={sk}
                  selected={active}
                  onClick={() => {
                    const nextSkills = active
                      ? draftConfig.skills.filter((x) => x !== sk)
                      : [...draftConfig.skills, sk];
                    if (nextSkills.length > 0) {
                      setDraftConfig({ ...draftConfig, skills: nextSkills });
                    }
                  }}
                >
                  {STAGE_SKILL_META[sk].label}
                </Chip>
              );
            })}
          </div>
        </div>
        <Notice tone="info">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span>
              Dự kiến hoàn thành:{' '}
              <strong className="text-fg">{draftForecast.estimatedCompletionLabel}</strong>
            </span>
            <span className="text-muted tabular">
              {draftEffectiveTotalStages} màn · {draftForecast.daysPerWeek} ngày/tuần (~{draftForecast.estimatedWeeks} tuần)
            </span>
          </div>
        </Notice>
      </div>
    </Modal>
  );
};
