import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlarmClock,
  Compass,
  FileText,
  Layers,
  ListChecks,
  LogIn,
  MessagesSquare,
  PlayCircle,
  Trophy,
  Users,
} from 'lucide-react';
import { LoginRequiredState } from '../components/auth/LoginRequiredState';
import { CommunityReviewsSection } from '../components/home/CommunityReviewsSection';
import { CommunityStatsBar } from '../components/home/CommunityStatsBar';
import { SkillTile, type SkillTileProps } from '../components/home/SkillTile';
import { Button, Card, LoadingState, PageContainer } from '../components/ui';
import { buttonStyles } from '../components/ui/styles';
import { useAuth } from '../context/auth-context';
import {
  fetchRoadmapLevelCounts,
  STUDY_LEVEL_OPTIONS,
  type RoadmapLevelCounts,
} from '../services/userLevelService';

const AuthenticatedHomePage = lazy(() =>
  import('./AuthenticatedHomePage').then((m) => ({ default: m.AuthenticatedHomePage })),
);

const StudyScheduleModal = lazy(() =>
  import('../components/settings/StudyScheduleCard').then((m) => ({
    default: m.StudyScheduleModal,
  })),
);

const GUEST_SKILL_TILES: readonly SkillTileProps[] = [
  {
    to: '/vocabulary',
    glyph: '語',
    title: 'Từ vựng',
    meta: 'Học theo giáo trình, Flashcard, Quiz',
  },
  {
    to: '/grammar',
    glyph: '文',
    title: 'Ngữ pháp',
    meta: 'Làm bài luyện để tính tiến độ',
  },
  {
    to: '/kanji',
    glyph: '漢',
    title: 'Kanji',
    meta: 'Viết đúng 3 lần để thuộc 1 chữ',
  },
  {
    to: '/jlpt/reading-short',
    glyph: '読',
    title: 'Đọc hiểu',
    meta: 'Đoản văn · Trung văn · Trường văn',
  },
  {
    to: '/jlpt/listening',
    glyph: '聴',
    title: 'Nghe hiểu',
    meta: 'Hội thoại Mondai 1–4',
  },
  {
    to: '/games',
    glyph: '剣',
    title: 'Mini-game',
    meta: '6 trò chơi ôn từ vựng',
  },
];

const GUEST_TOOL_LINKS = [
  { label: 'Thi thử JLPT', to: '/jlpt/full-test', icon: Trophy },
  { label: 'Flashcard', to: '/flashcard', icon: Layers },
  { label: 'Quiz từ vựng', to: '/vocabulary/quiz', icon: ListChecks },
  { label: 'Quiz ngữ pháp', to: '', icon: MessagesSquare },
  { label: 'Xuất PDF', to: '/pdf', icon: FileText },
] as const;

const GuestHomePage: React.FC = () => {
  const { startDemo } = useAuth();
  const navigate = useNavigate();
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [roadmapLevelCounts, setRoadmapLevelCounts] = useState<RoadmapLevelCounts | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchRoadmapLevelCounts().then((counts) => {
      if (!cancelled) setRoadmapLevelCounts(counts);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <PageContainer className="space-y-5">
      <section
        aria-label="Lời chào"
        className="animate-stage-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-glass-pill px-4 py-3 shadow-card backdrop-blur-md"
      >
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-fg sm:text-2xl">
            Học tiếng Nhật mỗi ngày
          </h1>
          <p className="text-sm text-muted">
            Đăng nhập để bắt đầu học, luyện bài và lưu tiến độ.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={startDemo}
            className={buttonStyles({ variant: 'secondary', size: 'sm' })}
          >
            <PlayCircle className="size-4 shrink-0" aria-hidden />
            Dùng thử
          </button>
          <Link
            to="/login"
            className={buttonStyles({ variant: 'primary', size: 'sm', className: 'md:hidden' })}
          >
            <LogIn className="size-4 shrink-0" aria-hidden />
            Đăng nhập
          </Link>
        </div>
      </section>

      <CommunityStatsBar />

      {scheduleModalOpen && (
        <Suspense fallback={null}>
          <StudyScheduleModal open={scheduleModalOpen} onClose={() => setScheduleModalOpen(false)} />
        </Suspense>
      )}

      {/* Roadmap progress */}
      <Card as="section" aria-labelledby="today-heading" padding="md" className="space-y-4">
        <h2 id="today-heading" className="text-xs font-semibold tracking-wide text-muted uppercase">
          Hôm nay
        </h2>

        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-on-primary"
            >
              <Compass className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-fg">Bạn đang học trình độ nào?</p>
            </div>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {STUDY_LEVEL_OPTIONS.map((opt) => {
              const learnerCount = roadmapLevelCounts?.[opt.level] ?? 0;
              return (
                <Button
                  key={opt.level}
                  variant="secondary"
                  className={learnerCount > 0 ? 'h-auto flex-col gap-0.5 py-2' : undefined}
                  onClick={() => navigate('/login', { state: { from: '/roadmap', requireLogin: true } })}
                >
                  <span>{opt.level}</span>
                  {learnerCount > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-normal text-muted tabular-nums">
                      <Users className="size-3 shrink-0" aria-hidden />
                      <span>{learnerCount.toLocaleString('vi-VN')}</span>
                      <span className="hidden sm:inline">người học</span>
                    </span>
                  )}
                </Button>
              );
            })}
          </div>
          <LoginRequiredState
            compact
            title="Đăng nhập để bắt đầu học và làm bài"
            description="Vui lòng đăng nhập Google hoặc tài khoản để mở khóa học từ vựng, ngữ pháp, Kanji, luyện đề JLPT và Mini-game."
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
          <button
            type="button"
            onClick={() => setScheduleModalOpen(true)}
            className="inline-flex items-center gap-1 font-medium text-primary-fg hover:underline"
          >
            <AlarmClock className="size-4" aria-hidden />
            Lịch nhắc học
          </button>
          <Link to="/login" className="text-xs font-medium text-primary-fg hover:underline">
            Yêu cầu đăng nhập để làm bài →
          </Link>
        </div>
      </Card>

      {/* Skills */}
      <section aria-labelledby="skills-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="skills-heading"
            className="inline-flex items-center gap-2 rounded-full border border-line bg-glass-pill px-3.5 py-1 text-sm font-bold text-fg shadow-card backdrop-blur-sm"
          >
            <span aria-hidden className="size-1.5 rounded-full bg-primary" />
            Học theo kỹ năng
          </h2>
        </div>
        <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:gap-3">
          {GUEST_SKILL_TILES.map((tile, idx) => (
            <li key={tile.title} className="h-full">
              <SkillTile {...tile} staggerIndex={idx} />
            </li>
          ))}
        </ul>
      </section>

      {/* More tools — compact icon grid inside one card so it stays readable over the backdrop */}
      <section aria-labelledby="tools-heading">
        <Card padding="sm" className="space-y-3">
          <h2 id="tools-heading" className="px-1 text-base font-bold text-fg">
            Công cụ khác
          </h2>
          <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {GUEST_TOOL_LINKS.map(({ label, to, icon: Icon }) => {
              const tileClass =
                'group flex h-full w-full cursor-pointer flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-center transition-[background-color,transform] duration-150 ease-out-soft hover:bg-primary-soft active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-primary';
              const content = (
                <>
                  <span className="card-glyph-badge grid size-10 place-items-center rounded-xl bg-primary-soft text-primary-fg">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="text-xs font-semibold leading-tight text-fg sm:text-sm">{label}</span>
                </>
              );
              return (
                <li key={label}>
                  {to ? (
                    <Link to={to} className={tileClass}>
                      {content}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/login', { state: { from: '/grammar', requireLogin: true } })}
                      className={tileClass}
                    >
                      {content}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </section>

      <CommunityReviewsSection />
    </PageContainer>
  );
};

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  if (!user) return <GuestHomePage />;
  return (
    <Suspense
      fallback={
        <PageContainer size="md" className="flex min-h-[calc(100dvh-6rem)] flex-1 items-center justify-center">
          <LoadingState label="Đang tải trang chủ..." className="py-0" />
        </PageContainer>
      }
    >
      <AuthenticatedHomePage />
    </Suspense>
  );
};
