import { useEffect, useRef, useState } from 'react';
import {
  getMyMembership,
  joinSharedRoadmap,
  removeRoadmapMember,
  type Membership,
  type TutorNote,
} from '../../services/roadmapReportService';
import { setTutorNudgesAllowed } from '../../services/sharedRoadmapService';
import type { CustomRoadmapConfig } from '../../services/stageRoadmapService';
import { Badge, Button, Modal, Notice, Switch, useToast } from '../ui';

interface LearnerShareControlProps {
  /** An imported roadmap with a short code. Give the component key={plan.id}. */
  plan: CustomRoadmapConfig;
  userId: string;
}

/** Lets a learner start or stop sending this roadmap's progress to its author. */
export function LearnerShareControl({ plan, userId }: LearnerShareControlProps) {
  const { toast } = useToast();
  const [status, setStatus] = useState<Membership['status'] | 'loading'>('loading');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<TutorNote | null>(null);
  /** null = the server has no reminder column yet. */
  const [allowNudges, setAllowNudges] = useState<boolean | null>(null);
  const mountedRef = useRef(true);
  const code = plan.sharedCode;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    void getMyMembership(code, userId).then((membership) => {
      if (cancelled) return;
      setStatus(membership.status);
      setNote(membership.status === 'member' && membership.note.text ? membership.note : null);
      setAllowNudges(membership.status === 'member' ? membership.allowNudges : null);
    });
    return () => {
      cancelled = true;
    };
  }, [code, userId]);

  if (!code || status === 'loading' || status === 'unavailable') return null;

  const join = async () => {
    setBusy(true);
    const result = await joinSharedRoadmap(userId, plan);
    if (!mountedRef.current) return;
    if (result === 'saved') {
      const membership = await getMyMembership(code, userId);
      if (!mountedRef.current) return;
      setBusy(false);
      setConfirmOpen(false);
      setStatus('member');
      setAllowNudges(membership.status === 'member' ? membership.allowNudges : null);
      return;
    }
    setBusy(false);
    setConfirmOpen(false);
    toast({
      title:
        result === 'own'
          ? 'Đây là lộ trình của chính bạn'
          : result === 'unknown-code'
            ? 'Gia sư đã ngừng chia sẻ lộ trình này'
            : 'Chưa gửi được, thử lại sau',
      tone: 'warning',
    });
  };

  const toggleNudges = async (next: boolean) => {
    setBusy(true);
    const saved = await setTutorNudgesAllowed(code, next);
    setBusy(false);
    if (saved) setAllowNudges(next);
    else toast({ title: 'Chưa lưu được, thử lại sau', tone: 'warning' });
  };

  const leave = async () => {
    setBusy(true);
    const left = await removeRoadmapMember(code, userId);
    if (!mountedRef.current) return;
    setBusy(false);
    if (left) {
      setStatus('none');
      setNote(null);
      setAllowNudges(null);
    } else {
      toast({ title: 'Chưa ngừng được, thử lại sau', tone: 'warning' });
    }
  };

  if (status === 'member') {
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="success">Đang gửi tiến độ</Badge>
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void leave()}>
            Ngừng gửi
          </Button>
        </div>
        {allowNudges !== null && (
          <Switch
            className="basis-full sm:max-w-xs"
            label="Nhận nhắc từ gia sư"
            checked={allowNudges}
            disabled={busy}
            onChange={(next) => void toggleNudges(next)}
          />
        )}
        {note && (
          <Notice tone="info" className="basis-full">
            <p className="text-xs font-bold text-fg">
              Nhận xét của gia sư
              {note.at ? <span className="font-normal text-muted"> · {new Date(note.at).toLocaleDateString('vi-VN')}</span> : null}
            </p>
            <p className="mt-0.5 whitespace-pre-line break-words text-sm text-fg">{note.text}</p>
          </Notice>
        )}
      </>
    );
  }

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmOpen(true)}>
        Gửi tiến độ cho gia sư
      </Button>
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        size="sm"
        title="Gửi tiến độ cho gia sư?"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setConfirmOpen(false)}>
              Hủy
            </Button>
            <Button type="button" variant="primary" disabled={busy} onClick={() => void join()}>
              Đồng ý
            </Button>
          </>
        }
      >
        <p className="text-sm text-fg">Người chia sẻ lộ trình này sẽ thấy:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
          <li>Tên hiển thị của bạn</li>
          <li>Màn đã học, số sao, số phút, ngày hoàn thành, điểm kiểm tra màn</li>
          <li>Số ngày và số phút học trong 30 ngày gần nhất</li>
          <li>Điểm quiz, điểm Mini-game và câu sai của bài tự soạn trong lộ trình này</li>
        </ul>
      </Modal>
    </>
  );
}
