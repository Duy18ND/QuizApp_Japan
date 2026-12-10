import { Download } from 'lucide-react';
import type { RoadmapImport } from '../../hooks/useRoadmapImport';
import type { DecodedRoadmapShare } from '../../services/roadmapShareCodec';
import { Button, Field, Input, Modal, Notice } from '../ui';

interface ImportRoadmapModalProps {
  importer: RoadmapImport;
  onImport: (decoded: DecodedRoadmapShare) => void;
}

export function ImportRoadmapModal({ importer, onImport }: ImportRoadmapModalProps) {
  const handleImport = () => {
    const decoded = importer.preview;
    if (!decoded) return;
    importer.finish();
    onImport(decoded);
  };

  return (
    <Modal
      open={importer.open}
      onClose={() => importer.setOpen(false)}
      size="md"
      title="Nhập mã lộ trình"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={() => importer.setOpen(false)}
          >
            Hủy
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!importer.preview}
            leftIcon={<Download className="size-4" aria-hidden />}
            onClick={handleImport}
          >
            {importer.outcome === 'updated' ? 'Cập nhật' : 'Nhập'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Mã hoặc link chia sẻ" htmlFor="import-roadmap-code">
          <Input
            id="import-roadmap-code"
            value={importer.codeInput}
            onChange={(e) => importer.setCodeInput(e.target.value)}
            placeholder="VD: K7QM-3XPA hoặc NIHON-..."
          />
        </Field>
        {importer.preview ? (
          <Notice tone="success">
            <div className="space-y-1 text-xs">
              <p className="font-bold text-fg">
                ✓ Tìm thấy lộ trình: {importer.preview.config.name}
              </p>
              <p className="text-muted">
                Trình độ: <strong className="text-fg">JLPT {importer.preview.config.level}</strong> ·{' '}
                Số màn: <strong className="text-fg">{importer.preview.config.totalStages} màn</strong> ·{' '}
                Mục tiêu: <strong className="text-fg">{importer.preview.config.dailyMinutesTarget} phút/ngày</strong>
                {importer.preview.config.authorName
                  ? ` · Tác giả: ${importer.preview.config.authorName}`
                  : ''}
              </p>
              {importer.preview.skipped > 0 && (
                <p className="font-bold text-fg">
                  Bỏ qua {importer.preview.skipped} mục không hợp lệ
                </p>
              )}
            </div>
          </Notice>
        ) : importer.problem ? (
          <Notice tone="warning">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs">{importer.problem}</span>
              {importer.canRetry && (
                <Button type="button" variant="secondary" size="sm" onClick={importer.retry}>
                  Thử lại
                </Button>
              )}
            </div>
          </Notice>
        ) : importer.shortCode ? (
          <p className="text-xs text-muted">Đang tải...</p>
        ) : null}
      </div>
    </Modal>
  );
}
