import React from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellOff } from 'lucide-react';
import { Badge, Button, Notice, PageHeader } from '../ui';
import { buttonStyles } from '../ui/styles';
import { formatUnifiedReminderButtonLabel } from '../../services/unifiedScheduleService';
import type { StudyScheduleConfig } from '../../services/notificationService';
import type { BrowserNotificationState } from '../../services/pwaReminderService';
import type { StudyLevel } from '../../services/userLevelService';

interface RoadmapPageHeaderProps {
  isSignedIn: boolean;
  level: StudyLevel;
  bookShortTitle: string;
  unifiedSchedule: StudyScheduleConfig;
  notifPermission: BrowserNotificationState;
  onOpenSchedule: () => void;
}

/** Guest notice + page title with the reminder-schedule button */
export const RoadmapPageHeader: React.FC<RoadmapPageHeaderProps> = ({
  isSignedIn,
  level,
  bookShortTitle,
  unifiedSchedule,
  notifPermission,
  onOpenSchedule,
}) => {
  return (
    <>
      {!isSignedIn && (
        <Notice tone="info" className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Bạn đang xem ở chế độ khách — đăng nhập để lưu tiến độ.
          </span>
          <Link
            to="/login"
            className={buttonStyles({ variant: 'primary', size: 'sm' })}
          >
            Đăng nhập
          </Link>
        </Notice>
      )}
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', to: '/' },
          { label: 'Lộ trình học' },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            <span>Lộ trình học</span>
            <Badge tone="primary">
              JLPT {level} · {bookShortTitle}
            </Badge>
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={
                unifiedSchedule.enabled &&
                unifiedSchedule.timeSlots.length > 0 &&
                notifPermission === 'granted'
                  ? 'soft'
                  : 'secondary'
              }
              size="sm"
              leftIcon={
                unifiedSchedule.enabled && unifiedSchedule.timeSlots.length > 0 ? (
                  <Bell className="size-4" aria-hidden />
                ) : (
                  <BellOff className="size-4" aria-hidden />
                )
              }
              onClick={onOpenSchedule}
            >
              {formatUnifiedReminderButtonLabel(unifiedSchedule, isSignedIn)}
            </Button>
          </div>
        }
      />
    </>
  );
};
