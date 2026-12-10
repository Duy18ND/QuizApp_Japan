import { useMemo, useRef, useState } from 'react';
import { useToast } from '../components/ui/toast-context';
import type { CustomLesson } from '../services/customStudioService';
import { buildRoadmapSharePayload, encodeRoadmapShareCode } from '../services/roadmapShareCodec';
import {
  formatShortShareCode,
  publishSharedRoadmap,
  stopSharingRoadmap,
} from '../services/sharedRoadmapService';
import type { CustomRoadmapConfig } from '../services/stageRoadmapService';

export type ShareStatus =
  | { status: 'loading' | 'stopped' }
  | { status: 'short'; code: string }
  | { status: 'long'; reason: string };

/**
 * The share dialog of a custom roadmap: publishes a short code, falls back to a long
 * self-contained code when the server cannot, and stops sharing on request.
 */
export function useRoadmapShare(isDemo: boolean) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  /** Snapshot of what the open share dialog published. */
  const [payload, setPayload] = useState<Record<string, unknown> | null>(null);
  const [state, setState] = useState<ShareStatus>({ status: 'loading' });
  const [confirmStop, setConfirmStop] = useState(false);
  const requestRef = useRef(0);

  const start = (config: CustomRoadmapConfig, authorName: string | undefined, lessons: CustomLesson[]) => {
    const next = buildRoadmapSharePayload(config, Date.now(), authorName, lessons);
    const request = ++requestRef.current;
    setPayload(next);
    setState({ status: 'loading' });
    setConfirmStop(false);
    setOpen(true);
    if (isDemo) {
      setState({ status: 'long', reason: 'Bản dùng thử không tạo mã ngắn' });
      return;
    }
    void publishSharedRoadmap(next).then((result) => {
      if (requestRef.current !== request) return;
      setState(result.ok ? { status: 'short', code: result.code } : { status: 'long', reason: result.reason });
    });
  };

  const stop = async () => {
    if (state.status !== 'short') return;
    if (!confirmStop) {
      setConfirmStop(true);
      return;
    }
    const request = requestRef.current;
    const stopped = await stopSharingRoadmap(state.code);
    if (requestRef.current !== request) return;
    setConfirmStop(false);
    if (stopped) setState({ status: 'stopped' });
    else toast({ title: 'Chưa ngừng chia sẻ được, thử lại sau', tone: 'warning' });
  };

  const longCode = useMemo(
    () => (state.status === 'long' && payload ? encodeRoadmapShareCode(payload) : ''),
    [payload, state.status],
  );
  const codeText = state.status === 'short' ? formatShortShareCode(state.code) : longCode;
  const query =
    state.status === 'short' ? `code=${state.code}` : longCode ? `import=${encodeURIComponent(longCode)}` : '';
  const url =
    query && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}#/roadmap?${query}`
      : '';

  return {
    open,
    close: () => setOpen(false),
    state,
    confirmStop,
    codeText,
    url,
    start,
    stop,
  };
}

export type RoadmapShare = ReturnType<typeof useRoadmapShare>;
