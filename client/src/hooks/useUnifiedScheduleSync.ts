import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { ensureUnifiedStudySchedule } from '../services/unifiedScheduleService';
import {
  getLocalDateKey,
  loadStudySchedule,
  STUDY_SCHEDULE_SYNC_EVENT,
  type StudyScheduleConfig,
} from '../services/notificationService';
import {
  getBrowserNotificationPermission,
  type BrowserNotificationState,
} from '../services/pwaReminderService';

/** Keeps the page's copy of the unified study schedule (and notification permission) in sync. */
export function useUnifiedScheduleSync(
  userId: string | undefined,
  setUnifiedSchedule: Dispatch<SetStateAction<StudyScheduleConfig>>,
  setNotifPermission: Dispatch<SetStateAction<BrowserNotificationState>>,
): void {
  useEffect(() => {
    let cancelled = false;
    void ensureUnifiedStudySchedule(userId).then((synced) => {
      if (!cancelled) setUnifiedSchedule(synced);
    });
    const onScheduleSync = (event: Event) => {
      const custom = event as CustomEvent<StudyScheduleConfig>;
      setUnifiedSchedule(custom.detail ?? loadStudySchedule(getLocalDateKey(), userId));
      setNotifPermission(getBrowserNotificationPermission());
    };
    window.addEventListener(STUDY_SCHEDULE_SYNC_EVENT, onScheduleSync);
    return () => {
      cancelled = true;
      window.removeEventListener(STUDY_SCHEDULE_SYNC_EVENT, onScheduleSync);
    };
  }, [userId, setUnifiedSchedule, setNotifPermission]);
}
