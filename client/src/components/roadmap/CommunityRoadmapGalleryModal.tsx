import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { Badge, Button, Chip, Modal } from '../ui';
import {
  COMMUNITY_ROADMAP_GALLERY,
  type CommunityRoadmapEntry,
} from '../../data/roadmapTemplates';

interface CommunityRoadmapGalleryModalProps {
  open: boolean;
  onClose: () => void;
  /** Closes the gallery and opens the share-code import */
  onOpenImport: () => void;
  onSave: (entry: CommunityRoadmapEntry) => void;
}

/** Community Roadmap Gallery Modal (1-Tap Save to Lộ trình riêng) */
export const CommunityRoadmapGalleryModal: React.FC<CommunityRoadmapGalleryModalProps> = ({
  open,
  onClose,
  onOpenImport,
  onSave,
}) => {
  const [galleryLevelFilter, setGalleryLevelFilter] = useState<'ALL' | 'N5' | 'N4' | 'N3'>('ALL');

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Kho Lộ trình Cộng đồng (Lưu 1 chạm)"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            leftIcon={<Download className="size-4" aria-hidden />}
            onClick={onOpenImport}
          >
            Nhập mã chia sẻ
          </Button>
          <Button type="button" variant="primary" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-semibold text-muted uppercase">Cấp độ:</span>
          {(['ALL', 'N5', 'N4', 'N3'] as const).map((lvl) => (
            <Chip
              key={lvl}
              selected={galleryLevelFilter === lvl}
              onClick={() => setGalleryLevelFilter(lvl)}
            >
              {lvl === 'ALL' ? 'Tất cả' : lvl}
            </Chip>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {COMMUNITY_ROADMAP_GALLERY.filter(
            (entry) => galleryLevelFilter === 'ALL' || entry.level === galleryLevelFilter,
          ).map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-surface-2/55 p-3.5"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="primary">{entry.level}</Badge>
                    <Badge tone="sakura">{entry.tag}</Badge>
                  </div>
                </div>
                <h3 className="text-sm font-bold text-fg">{entry.name}</h3>
                <p className="text-xs leading-relaxed text-muted">{entry.description}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-muted">
                  <span className="rounded bg-surface px-1.5 py-0.5 font-semibold text-fg ring-1 ring-line tabular">
                    {entry.dailyMinutesTarget}p/ngày · {entry.totalStages} buổi
                  </span>
                  <span className="rounded bg-surface px-1.5 py-0.5 ring-1 ring-line">
                    {entry.studyWeekdays.length} ngày/tuần
                  </span>
                  <span>bởi {entry.authorName}</span>
                </div>
              </div>

              <Button
                type="button"
                variant="primary"
                size="sm"
                fullWidth
                leftIcon={<Download className="size-3.5" aria-hidden />}
                onClick={() => onSave(entry)}
              >
                Lưu về Lộ trình riêng
              </Button>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
};
