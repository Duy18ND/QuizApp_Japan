import { useState } from 'react';
import { BellRing } from 'lucide-react';
import type { RoadmapMember } from '../../services/roadmapReportService';
import { sendTutorNudge } from '../../services/sharedRoadmapService';
import { Button, useToast } from '../ui';

interface TutorNudgeButtonProps {
  code: string;
  member: RoadmapMember;
}

type NudgeState = 'idle' | 'busy' | 'done' | 'off';

/** Gia sư nhắc một học viên học hôm nay (FR-76): tối đa 1 lần / học viên / ngày. */
export function TutorNudgeButton({ code, member }: TutorNudgeButtonProps) {
  const { toast } = useToast();
  const [state, setState] = useState<NudgeState>(member.allowNudges ? 'idle' : 'off');

  if (state === 'off') {
    return <span className="text-[11px] text-muted">Đã tắt nhắc</span>;
  }

  const nudge = async () => {
    setState('busy');
    const result = await sendTutorNudge(code, member.userId);
    if (result === 'sent' || result === 'already') {
      setState('done');
      if (result === 'already') toast({ title: `Hôm nay đã nhắc ${member.name}`, tone: 'info' });
      return;
    }
    if (result === 'disabled') {
      setState('off');
      return;
    }
    setState('idle');
    toast({
      title: result === 'not-member' ? `${member.name} không còn trong lộ trình` : 'Chưa nhắc được, thử lại sau',
      tone: 'warning',
    });
  };

  return (
    <Button
      type="button"
      variant={state === 'done' ? 'ghost' : 'secondary'}
      size="sm"
      loading={state === 'busy'}
      disabled={state === 'done'}
      aria-label={state === 'done' ? `Đã nhắc ${member.name}` : `Nhắc ${member.name}`}
      leftIcon={<BellRing className="size-3.5" aria-hidden />}
      onClick={() => void nudge()}
    >
      {state === 'done' ? 'Đã nhắc' : 'Nhắc'}
    </Button>
  );
}
