import React, { useEffect, useState } from 'react';
import { CheckCircle2, Globe, Star, Users } from 'lucide-react';
import { cn } from '../../lib/cn';
import {
  fetchCommunityReviewsAndStats,
  getCachedTotalVisits,
  SITE_VISITS_SYNC_EVENT,
  type CommunityStats,
} from '../../services/communityReviewService';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import { formatCompactCount } from '../../utils/formatCompactCount';
import { Card, Skeleton } from '../ui';

let cachedCommunityStats: CommunityStats | null = null;

function hasAnyVisibleCount(stats: CommunityStats): boolean {
  return (
    stats.totalUsers > 0 ||
    stats.totalAttempts > 0 ||
    stats.totalReviews > 0 ||
    stats.totalVisits > 0
  );
}

const CELL_BORDERS = [
  'border-r border-b border-line sm:border-b-0',
  'border-b border-line sm:border-r sm:border-b-0',
  'border-r border-line',
  '',
] as const;

export interface CommunityStatsBarProps {
  className?: string;
}

export const CommunityStatsBar: React.FC<CommunityStatsBarProps> = ({ className }) => {
  const [stats, setStats] = useState<CommunityStats | null>(() =>
    isSupabaseConfigured ? cachedCommunityStats : null,
  );
  const [status, setStatus] = useState<'loading' | 'ready' | 'hidden'>(() => {
    if (!isSupabaseConfigured) return 'hidden';
    return cachedCommunityStats && hasAnyVisibleCount(cachedCommunityStats) ? 'ready' : 'loading';
  });

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetchCommunityReviewsAndStats();
        if (cancelled) return;
        if (res.error || res.tableNotReady || !hasAnyVisibleCount(res.stats)) {
          cachedCommunityStats = null;
          setStats(null);
          setStatus('hidden');
          return;
        }
        cachedCommunityStats = res.stats;
        setStats(res.stats);
        setStatus('ready');
      } catch {
        if (cancelled) return;
        setStatus('hidden');
      }
    };

    void load();

    const onVisitsSync = (event: Event) => {
      const detail = (event as CustomEvent<{ totalVisits?: number }>).detail;
      const nextVisits = Number(detail?.totalVisits) || getCachedTotalVisits();
      if (nextVisits <= 0) return;
      setStats((prev) => {
        if (!prev || nextVisits <= prev.totalVisits) return prev;
        const updated = { ...prev, totalVisits: nextVisits };
        cachedCommunityStats = updated;
        return updated;
      });
    };

    window.addEventListener(SITE_VISITS_SYNC_EVENT, onVisitsSync);
    return () => {
      cancelled = true;
      window.removeEventListener(SITE_VISITS_SYNC_EVENT, onVisitsSync);
    };
  }, []);

  if (status === 'hidden') return null;

  if (status === 'loading' || !stats) {
    return (
      <Card
        as="section"
        aria-label="Đang tải thống kê cộng đồng"
        aria-busy="true"
        padding="none"
        className={cn('overflow-hidden', className)}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4">
          {CELL_BORDERS.map((borderClass, idx) => (
            <div
              key={idx}
              className={cn('flex min-w-0 flex-col justify-center px-3.5 py-2.5 sm:px-4 sm:py-3', borderClass)}
            >
              <Skeleton className="h-4 w-20" />
              <Skeleton className="mt-1 h-7 w-14" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  const items = [
    {
      key: 'users',
      label: 'Người học',
      icon: <Users className="size-3.5 shrink-0 text-primary-fg" aria-hidden />,
      title: `${stats.totalUsers.toLocaleString('vi-VN')} người học`,
      value: <span>{formatCompactCount(stats.totalUsers)}</span>,
    },
    {
      key: 'attempts',
      label: 'Lượt luyện bài',
      icon: <CheckCircle2 className="size-3.5 shrink-0 text-success-fg" aria-hidden />,
      title: `${stats.totalAttempts.toLocaleString('vi-VN')} lượt luyện bài`,
      value: <span>{formatCompactCount(stats.totalAttempts)}</span>,
    },
    {
      key: 'reviews',
      label: 'Đánh giá',
      icon: <Star className="size-3.5 shrink-0 text-warning-fg" aria-hidden />,
      title:
        stats.totalReviews > 0
          ? `${stats.avgRating.toFixed(1).replace('.', ',')}/5 sao (${stats.totalReviews.toLocaleString('vi-VN')} đánh giá)`
          : 'Chưa có đánh giá',
      value:
        stats.totalReviews > 0 ? (
          <>
            <span>{stats.avgRating.toFixed(1).replace('.', ',')}</span>
            <Star className="size-3.5 shrink-0 self-center fill-current text-warning-fg" aria-hidden />
            <span className="text-xs font-medium text-muted tabular-nums">
              ({formatCompactCount(stats.totalReviews)})
            </span>
          </>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: 'visits',
      label: 'Lượt truy cập',
      icon: <Globe className="size-3.5 shrink-0 text-primary-fg" aria-hidden />,
      title: `${stats.totalVisits.toLocaleString('vi-VN')} lượt truy cập`,
      value: <span>{formatCompactCount(stats.totalVisits)}</span>,
    },
  ];

  return (
    <Card
      as="section"
      aria-label="Thống kê cộng đồng"
      padding="none"
      className={cn('overflow-hidden', className)}
    >
      <dl className="grid grid-cols-2 sm:grid-cols-4">
        {items.map((item, idx) => (
          <div
            key={item.key}
            title={item.title}
            className={cn('flex min-w-0 flex-col justify-center px-3.5 py-2.5 sm:px-4 sm:py-3', CELL_BORDERS[idx])}
          >
            <dt className="flex items-center gap-1.5 text-xs leading-4 font-medium text-muted">
              {item.icon}
              <span className="truncate">{item.label}</span>
            </dt>
            <dd className="mt-1 flex items-baseline gap-1 text-lg leading-7 font-bold tracking-tight text-fg tabular-nums sm:text-xl sm:leading-7">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
};
