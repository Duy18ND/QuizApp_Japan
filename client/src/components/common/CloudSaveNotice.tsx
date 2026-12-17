import { useEffect } from 'react';
import { CLOUD_SAVE_FAILED_EVENT } from '../../services/supabaseResult';
import { useToast } from '../ui';

/** Báo cho người học khi một lần lưu lên cloud thất bại hẳn. */
export function CloudSaveNotice() {
  const { toast } = useToast();

  useEffect(() => {
    const onFailed = (event: Event) => {
      const queued = (event as CustomEvent<{ queued?: boolean }>).detail?.queued;
      toast({
        tone: 'warning',
        title: 'Chưa lưu được lên cloud',
        description: queued
          ? 'Sẽ thử lại khi có mạng. Đừng tải lại trang.'
          : 'Kiểm tra mạng rồi làm lại thao tác.',
        duration: 6000,
      });
    };
    window.addEventListener(CLOUD_SAVE_FAILED_EVENT, onFailed);
    return () => window.removeEventListener(CLOUD_SAVE_FAILED_EVENT, onFailed);
  }, [toast]);

  return null;
}
