import { useEffect, useMemo, useState } from 'react';
import {
  decodeRoadmapShareCode,
  decodeRoadmapSharePayload,
  previewSharedRoadmapImport,
} from '../services/roadmapShareCodec';
import { fetchSharedRoadmap, parseShortShareCode, type FetchResult } from '../services/sharedRoadmapService';
import type { UserStageRoadmapState } from '../services/stageRoadmapService';

/**
 * The "import a roadmap code" dialog: reads a short code, a long code or a share link,
 * fetches short codes from the server and previews what importing would do.
 * `linkCode` is the code from the page URL (`?code=` or `?import=`).
 */
export function useRoadmapImport(options: {
  linkCode: string;
  roadmapState: UserStageRoadmapState;
  todayKey: string;
  isDemo: boolean;
}) {
  const { linkCode, roadmapState, todayKey, isDemo } = options;
  const [open, setOpen] = useState(() => Boolean(linkCode));
  const [codeInput, setCodeInput] = useState(linkCode);
  // A share link pasted while the page is already open only changes the hash: open it here too
  const [seenLinkCode, setSeenLinkCode] = useState(linkCode);
  if (linkCode !== seenLinkCode) {
    setSeenLinkCode(linkCode);
    if (linkCode) {
      setCodeInput(linkCode);
      setOpen(true);
    }
  }
  const [remote, setRemote] = useState<{ key: string; result: FetchResult } | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const shortCode = parseShortShareCode(codeInput);
  const remoteKey = shortCode ? `${shortCode}:${retryCount}` : '';
  const remoteResult = remote?.key === remoteKey ? remote.result : null;

  useEffect(() => {
    if (!open || !shortCode || isDemo) return;
    let cancelled = false;
    void fetchSharedRoadmap(shortCode).then((result) => {
      if (!cancelled) setRemote({ key: remoteKey, result });
    });
    return () => {
      cancelled = true;
    };
  }, [open, shortCode, remoteKey, isDemo]);

  const preview = useMemo(() => {
    if (!shortCode) return decodeRoadmapShareCode(codeInput);
    return remoteResult?.status === 'found'
      ? decodeRoadmapSharePayload(remoteResult.payload, todayKey, shortCode)
      : null;
  }, [codeInput, shortCode, remoteResult, todayKey]);

  const outcome = preview ? previewSharedRoadmapImport(roadmapState, preview) : null;

  const problem = !codeInput.trim() || preview
    ? null
    : isDemo && shortCode
      ? 'Bản dùng thử chỉ nhập được mã dài'
      : !shortCode || remoteResult?.status === 'found'
        ? 'Mã chưa đúng định dạng'
        : remoteResult?.status === 'missing'
          ? 'Không tìm thấy mã'
          : remoteResult?.status === 'error'
            ? 'Không tải được mã, thử lại sau'
            : null;

  return {
    open,
    setOpen,
    codeInput,
    setCodeInput,
    shortCode,
    preview,
    outcome,
    problem,
    canRetry: remoteResult?.status === 'error',
    retry: () => setRetryCount((n) => n + 1),
    /** Closes the dialog after an import; the next look-up of the same code asks the server again. */
    finish: () => {
      setOpen(false);
      setCodeInput('');
      setRetryCount((n) => n + 1);
    },
  };
}

export type RoadmapImport = ReturnType<typeof useRoadmapImport>;
