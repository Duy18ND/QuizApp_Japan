import type { Dispatch, SetStateAction } from 'react';
import { useToast } from '../components/ui';
import {
  applySharedRoadmapImport,
  decodeRoadmapSharePayload,
  type DecodedRoadmapShare,
} from '../services/roadmapShareCodec';
import {
  loadStageRoadmapState,
  type CustomRoadmapConfig,
  type RoadmapMode,
  type UserStageRoadmapState,
} from '../services/stageRoadmapService';
import { fetchSharedRoadmap } from '../services/sharedRoadmapService';
import { removeRoadmapMember } from '../services/roadmapReportService';
import { loadCustomStudioState, saveCustomStudioState } from '../services/customStudioService';
import type { AuthUser } from '../store/slices/authSlice';

interface SharedRoadmapActionsInput {
  user: AuthUser | null;
  todayKey: string;
  activeSharedPlan: CustomRoadmapConfig | null;
  updateState: (next: UserStageRoadmapState) => void;
  setViewTab: Dispatch<SetStateAction<RoadmapMode>>;
  setUpdatingShared: Dispatch<SetStateAction<boolean>>;
}

/** Imports a shared roadmap code, or pulls the latest version of a joined one. */
export function useSharedRoadmapActions({
  user,
  todayKey,
  activeSharedPlan,
  updateState,
  setViewTab,
  setUpdatingShared,
}: SharedRoadmapActionsInput) {
  const { toast } = useToast();

  const importSharedRoadmap = (decoded: DecodedRoadmapShare) => {
    // read the stored copy: an update from the server arrives after this render
    const stored = loadStageRoadmapState(user?.id);
    const result = applySharedRoadmapImport({
      state: stored,
      studio: loadCustomStudioState(user?.id),
      decoded,
      now: Date.now(),
    });
    if (result.outcome === 'older') {
      toast({ title: 'Mã này cũ hơn bản bạn đang có', tone: 'warning' });
      return;
    }
    if (result.lessonsAdded + result.lessonsUpdated > 0) {
      saveCustomStudioState(result.studio, user?.id);
    }
    updateState(result.state);
    setViewTab('custom');
    const oldCode = stored.customRoadmaps.find((item) => item.id === result.plan.id)?.sharedCode;
    if (user && oldCode && oldCode !== result.plan.sharedCode) {
      // the roadmap now follows another code: withdraw what was sent under the old one
      void removeRoadmapMember(oldCode, user.id);
    }
    if (result.outcome === 'same') {
      toast({ title: 'Lộ trình đã là bản mới nhất', tone: 'info' });
      return;
    }
    const lessonChanges = [
      result.lessonsAdded > 0 ? `${result.lessonsAdded} bài mới` : '',
      result.lessonsUpdated > 0 ? `${result.lessonsUpdated} bài sửa` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const verb = result.outcome === 'updated' ? 'Đã cập nhật' : 'Đã nhập';
    toast({
      title: `${verb} lộ trình "${result.plan.name}"${lessonChanges ? ` (${lessonChanges})` : ''}`,
      tone: 'success',
    });
  };

  const handleUpdateSharedRoadmap = async () => {
    const plan = activeSharedPlan;
    if (!plan?.sharedCode) return;
    setUpdatingShared(true);
    const result = await fetchSharedRoadmap(plan.sharedCode);
    setUpdatingShared(false);
    const decoded =
      result.status === 'found'
        ? decodeRoadmapSharePayload(result.payload, todayKey, plan.sharedCode)
        : null;
    if (!decoded || decoded.sourceId !== plan.sharedSourceId) {
      toast({
        title: result.status === 'missing' ? 'Không tìm thấy mã' : 'Không tải được mã, thử lại sau',
        tone: 'warning',
      });
      return;
    }
    importSharedRoadmap(decoded);
  };

  return { importSharedRoadmap, handleUpdateSharedRoadmap };
}
