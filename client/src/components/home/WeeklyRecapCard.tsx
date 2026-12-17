import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { loadOnlineTimeMap } from '../../services/notificationService';
import { openSrsStore } from '../../services/srs/srsLocalStore';
import { SRS_PULLED_EVENT } from '../../services/srs/srsSyncService';
import { getStudyDay, getUserTimezone } from '../../services/srs/studyDay';
import type { SrsReviewLog } from '../../types/srs';
import { buildWeeklyRecap, compareWithLastWeek, type WeeklyStudyDays } from '../../utils/weeklyRecap';
import { Card, IconButton } from '../ui';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** Khóa chứa user id nên bị dọn cùng khi xóa tài khoản. */
const dismissedKey = (userId: string) => `nihonmaster_weekly_recap_dismissed_v1:${userId}`;

interface WeeklyRecapCardProps {
  userId: string;
  completedDates: readonly string[];
  streakMode: WeeklyStudyDays['streakMode'];
  streakDaysOfWeek: readonly number[];
}

/** Chỉ hiện vào Chủ nhật; đóng rồi thì tới tuần sau mới hiện lại. */
export function WeeklyRecapCard({ userId, completedDates, streakMode, streakDaysOfWeek }: WeeklyRecapCardProps) {
  const [logs, setLogs] = useState<SrsReviewLog[] | null>(null);
  const [dismissedWeek, setDismissedWeek] = useState(() => localStorage.getItem(dismissedKey(userId)));

  const now = new Date();
  const tz = getUserTimezone();
  const isSunday = new Date(`${getStudyDay(now, tz)}T00:00:00Z`).getUTCDay() === 0;

  useEffect(() => {
    if (!isSunday) return;
    let cancelled = false;
    const load = () =>
      openSrsStore(userId)
        .then((store) => store.listLogs())
        .then((next) => {
          if (!cancelled) setLogs(next);
        })
        .catch((error) => console.warn('Không đọc được lịch sử ôn cho tổng kết tuần:', error));
    void load();
    window.addEventListener(SRS_PULLED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(SRS_PULLED_EVENT, load);
    };
  }, [userId, isSunday]);

  if (!isSunday || !logs) return null;

  const studyDays = { completed: completedDates, seconds: loadOnlineTimeMap(userId), streakMode, streakDaysOfWeek };
  const recap = buildWeeklyRecap(logs, studyDays, now, tz);
  const before = buildWeeklyRecap(logs, studyDays, new Date(now.getTime() - WEEK_MS), tz);
  const hasData = [recap, before].some((week) => week.daysStudied > 0 || week.minutes > 0);
  if (!hasData || dismissedWeek === recap.weekStart) return null;

  const dismiss = () => {
    localStorage.setItem(dismissedKey(userId), recap.weekStart);
    setDismissedWeek(recap.weekStart);
  };

  const stats = [
    { label: 'Ngày học', value: `${recap.daysStudied}/7` },
    { label: 'Phút', value: recap.minutes },
    { label: 'Lượt ôn', value: recap.reviews },
    { label: 'Thẻ mới', value: recap.newItems },
    { label: 'Chuỗi', value: recap.streak },
  ];

  return (
    <Card as="section" aria-labelledby="weekly-recap-heading" padding="md" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="weekly-recap-heading" className="text-base font-bold text-fg">
          Tổng kết tuần
        </h2>
        <IconButton aria-label="Đóng tổng kết tuần" variant="ghost" size="sm" onClick={dismiss}>
          <X className="size-4" aria-hidden />
        </IconButton>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse rounded-lg bg-surface-2/60 p-2">
            <dt className="text-xs text-muted">{stat.label}</dt>
            <dd className="text-lg font-bold text-fg tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">{compareWithLastWeek(recap, before)}</p>
    </Card>
  );
}
