import type { RoadmapShare } from '../../hooks/useRoadmapShare';
import { cn } from '../../lib/cn';
import type { CustomRoadmapConfig } from '../../services/stageRoadmapService';
import { Badge, Button, Field, Input, Modal, Notice, useToast } from '../ui';

interface ShareRoadmapModalProps {
  share: RoadmapShare;
  plan: CustomRoadmapConfig | null;
}

export function ShareRoadmapModal({ share, plan }: ShareRoadmapModalProps) {
  const { toast } = useToast();
  const { state, confirmStop, codeText, url } = share;

  return (
    <Modal
      open={share.open}
      onClose={share.close}
      size="md"
      title={`Chia sẻ lộ trình: ${plan?.name ?? ''}`}
      footer={
        <>
          {state.status === 'short' && (
            <Button type="button" variant="ghost" size="sm" onClick={() => void share.stop()}>
              {confirmStop ? 'Xác nhận ngừng' : 'Ngừng chia sẻ'}
            </Button>
          )}
          <Button type="button" variant="primary" onClick={share.close}>
            Xong
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary">
            JLPT {plan?.level} · {plan?.totalStages} màn
          </Badge>
        </div>

        {state.status === 'loading' ? (
          <p className="text-xs text-muted">Đang tạo mã...</p>
        ) : state.status === 'stopped' ? (
          <Notice tone="info">
            <span className="text-xs">Đã ngừng chia sẻ</span>
          </Notice>
        ) : (
          <>
            {state.status === 'long' && (
              <Notice tone="warning">
                <span className="text-xs">{state.reason}, đang dùng mã dài</span>
              </Notice>
            )}
          <Field label="Mã chia sẻ" htmlFor="share-code-box">
            <div className="flex gap-2">
              <Input
                id="share-code-box"
                readOnly
                value={codeText}
                className={cn('flex-1 font-mono', state.status === 'short' ? 'text-base tracking-widest' : 'text-xs')}
              />
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(codeText);
                  toast({ title: 'Đã sao chép Mã lộ trình!', tone: 'success' });
                }}
              >
                Sao chép mã
              </Button>
            </div>
          </Field>

          <Field label="Link chia sẻ" htmlFor="share-url-box">
            <div className="flex gap-2">
              <Input
                id="share-url-box"
                readOnly
                value={url}
                className="flex-1 font-mono text-xs"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(url);
                  toast({ title: 'Đã sao chép Link chia sẻ!', tone: 'success' });
                }}
              >
                Sao chép Link
              </Button>
            </div>
          </Field>
          </>
        )}
      </div>
    </Modal>
  );
}
