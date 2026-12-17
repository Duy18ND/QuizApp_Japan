import React from 'react';
import { Trash2 } from 'lucide-react';
import { Button, Modal } from '../ui';
import type { CustomRoadmapConfig } from '../../services/stageRoadmapService';

interface DeleteRoadmapConfirmModalProps {
  roadmap: CustomRoadmapConfig | null;
  onCancel: () => void;
  onConfirm: (roadmapId: string) => void;
}

/** Confirm Delete Custom Roadmap Modal */
export const DeleteRoadmapConfirmModal: React.FC<DeleteRoadmapConfirmModalProps> = ({
  roadmap,
  onCancel,
  onConfirm,
}) => {
  return (
    <Modal
      open={Boolean(roadmap)}
      onClose={onCancel}
      size="sm"
      title="Xóa lộ trình riêng này?"
      description="Bài tự tạo của bạn vẫn được giữ lại. Mã chia sẻ của lộ trình sẽ ngừng hoạt động."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
          >
            Hủy
          </Button>
          <Button
            type="button"
            variant="danger"
            leftIcon={<Trash2 className="size-4" aria-hidden />}
            onClick={() => {
              if (!roadmap) return;
              onConfirm(roadmap.id);
            }}
          >
            Xóa lộ trình
          </Button>
        </>
      }
    >
      {roadmap && (
        <div className="rounded-xl border border-line bg-surface-2/60 p-3 text-xs">
          <p className="font-bold text-fg">{roadmap.name}</p>
          <p className="mt-1 text-muted">
            JLPT {roadmap.level} · {roadmap.totalStages} buổi ·{' '}
            {roadmap.dailyMinutesTarget} phút/ngày
          </p>
        </div>
      )}
    </Modal>
  );
};
