import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, X } from 'lucide-react';
import { isSupabaseAccountUuid } from '../../services/sessionScope';
import { fetchRecentTutorNudges } from '../../services/sharedRoadmapService';
import { getStudyDay, getUserTimezone } from '../../services/srs/studyDay';
import { loadStageRoadmapState } from '../../services/stageRoadmapService';
import { buttonStyles } from '../ui/styles';
import { IconButton } from '../ui';

/** Dư 2 giờ so với 24 giờ để phủ cả ngày đổi giờ mùa hè (25 giờ). */
const FETCH_WINDOW_MS = 26 * 60 * 60 * 1000;
/** Khóa chứa user id nên bị dọn cùng khi xóa tài khoản. */
const dismissedKey = (userId: string) => `nihonmaster_tutor_nudge_dismissed_v1:${userId}`;

function readDismissedDay(userId: string): string | null {
  try {
    return localStorage.getItem(dismissedKey(userId));
  } catch {
    return null;
  }
}

interface TutorNudgeBannerProps {
  userId: string;
}

/** Lời nhắc của gia sư trong ngày học hôm nay (FR-76). Đóng rồi thì tới ngày học sau mới hiện lại. */
export function TutorNudgeBanner({ userId }: TutorNudgeBannerProps) {
  const [roadmapName, setRoadmapName] = useState<string | null>(null);
  const [today] = useState(() => getStudyDay(new Date(), getUserTimezone()));
  const [dismissed, setDismissed] = useState(() => readDismissedDay(userId) === today);

  useEffect(() => {
    if (dismissed || !isSupabaseAccountUuid(userId)) return;
    let cancelled = false;
    const tz = getUserTimezone();
    void fetchRecentTutorNudges(userId, new Date(Date.now() - FETCH_WINDOW_MS)).then((nudges) => {
      if (cancelled) return;
      const todays = nudges.filter((nudge) => {
        const created = new Date(nudge.createdAt);
        return !Number.isNaN(created.getTime()) && getStudyDay(created, tz) === today;
      });
      if (todays.length === 0) return;
      const plans = loadStageRoadmapState(userId).customRoadmaps;
      const plan = plans.find((item) => item.sharedCode === todays[0].code);
      setRoadmapName(plan?.name ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [userId, today, dismissed]);

  if (dismissed || roadmapName === null) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(dismissedKey(userId), today);
    } catch {
      // Bộ nhớ bị chặn: vẫn ẩn trong phiên hiện tại
    }
    setDismissed(true);
  };

  return (
    <section
      aria-label="Nhắc học từ gia sư"
      className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/40 bg-primary-soft px-4 py-3 shadow-card sm:flex-nowrap"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <BellRing className="size-5 shrink-0 text-primary-fg" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-fg">Gia sư nhắc: hôm nay học 10 phút nhé</p>
          {roadmapName && <p className="truncate text-xs text-muted">{roadmapName}</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 max-sm:ml-auto">
        <Link to="/roadmap" className={buttonStyles({ variant: 'primary', size: 'sm' })}>
          Vào học
        </Link>
        <IconButton aria-label="Đóng lời nhắc của gia sư" variant="ghost" size="sm" onClick={dismiss}>
          <X className="size-4" aria-hidden />
        </IconButton>
      </div>
    </section>
  );
}
