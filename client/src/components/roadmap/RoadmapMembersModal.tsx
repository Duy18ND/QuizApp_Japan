import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  listRoadmapMembers,
  memberSheetRows,
  NOTE_MAX_LENGTH,
  removeRoadmapMember,
  saveTutorNote,
  type RoadmapMember,
} from '../../services/roadmapReportService';
import { findOwnShareCode, formatShortShareCode } from '../../services/sharedRoadmapService';
import { buildXlsx, downloadBlob } from '../../utils/xlsxWriter';
import { Badge, Button, Modal, Notice, Textarea, useToast } from '../ui';
import { TutorNudgeButton } from './TutorNudgeButton';
import { TutorRegularityTable } from './TutorRegularityTable';

interface RoadmapMembersModalProps {
  planId: string;
  planName: string;
  userId: string;
  onClose: () => void;
}

type View =
  | { status: 'loading' | 'unshared' | 'error' }
  | { status: 'ready'; code: string; members: RoadmapMember[]; notes: boolean; nudges: boolean };

const stageLabel = (key: string): string =>
  key.startsWith('kana-') ? `Kana ${key.slice(6)}` : `Màn ${key.slice(1)}`;

const stageOrder = (key: string): number =>
  key.startsWith('kana-') ? Number(key.slice(6)) : 1000 + Number(key.slice(1));

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('vi-VN');
}

/** Questions missed on the latest try, counted by how many learners missed them. */
function mostMissed(members: RoadmapMember[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const member of members) {
    const missed = new Set(Object.values(member.report.lessons).flatMap((lesson) => lesson.wrong));
    for (const question of missed) counts.set(question, (counts.get(question) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
}

async function loadMembers(planId: string, userId: string): Promise<View> {
  const own = await findOwnShareCode(planId, userId);
  if (own.status === 'error') return { status: 'error' };
  if (!own.code) return { status: 'unshared' };
  const list = await listRoadmapMembers(own.code);
  return list ? { status: 'ready', code: own.code, ...list } : { status: 'error' };
}

const SHEET_WIDTHS = [22, 10, 30, 7, 7, 9, 8, 6, 7, 12, 40, 40];

function fileSlug(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase()
      .slice(0, 40) || 'lo-trinh'
  );
}

function NoteEditor({ code, member }: { code: string; member: RoadmapMember }) {
  const { toast } = useToast();
  const [text, setText] = useState(member.note.text);
  const [saved, setSaved] = useState(member.note.text);
  const [busy, setBusy] = useState(false);
  const id = `tutor-note-${member.userId}`;

  const save = async () => {
    setBusy(true);
    const ok = await saveTutorNote(code, member.userId, text);
    setBusy(false);
    if (ok) {
      setSaved(text.trim());
      setText(text.trim());
      toast({ title: 'Đã lưu nhận xét', tone: 'success' });
    } else {
      toast({ title: 'Chưa lưu được, thử lại sau', tone: 'warning' });
    }
  };

  return (
    <div className="space-y-1.5 border-t border-line pt-2">
      <label htmlFor={id} className="text-xs font-semibold text-fg">
        Nhận xét cho học viên
      </label>
      <Textarea
        id={id}
        rows={2}
        maxLength={NOTE_MAX_LENGTH}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={busy || text.trim() === saved}
          onClick={() => void save()}
        >
          Lưu nhận xét
        </Button>
      </div>
    </div>
  );
}

/** What the learners of one shared roadmap chose to send. Mount it only while open. */
export function RoadmapMembersModal({ planId, planName, userId, onClose }: RoadmapMembersModalProps) {
  const { toast } = useToast();
  const [view, setView] = useState<View>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadMembers(planId, userId).then((next) => {
      if (!cancelled) setView(next);
    });
    return () => {
      cancelled = true;
    };
  }, [planId, userId, reload]);

  const remove = async (code: string, member: RoadmapMember) => {
    if (confirmRemove !== member.userId) {
      setConfirmRemove(member.userId);
      return;
    }
    setConfirmRemove(null);
    if (await removeRoadmapMember(code, member.userId)) setReload((n) => n + 1);
    else toast({ title: 'Chưa xóa được, thử lại sau', tone: 'warning' });
  };

  const missed = view.status === 'ready' ? mostMissed(view.members) : [];

  const exportSheet = () => {
    if (view.status !== 'ready') return;
    const day = new Date().toISOString().slice(0, 10);
    downloadBlob(
      `hoc-vien-${fileSlug(planName)}-${day}.xlsx`,
      buildXlsx('Học viên', memberSheetRows(view.members), SHEET_WIDTHS),
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Học viên: ${planName}`}
      footer={
        <>
          {view.status === 'ready' && view.members.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              leftIcon={<Download className="size-4" aria-hidden />}
              onClick={exportSheet}
            >
              Tải Excel
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={() => setReload((n) => n + 1)}>
            Tải lại
          </Button>
          <Button type="button" variant="primary" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      {view.status === 'loading' ? (
        <p className="text-sm text-muted">Đang tải...</p>
      ) : view.status === 'unshared' ? (
        <p className="text-sm text-muted">Lộ trình này chưa có mã chia sẻ.</p>
      ) : view.status === 'error' ? (
        <Notice tone="warning">
          <span className="text-sm">Không tải được, thử lại sau</span>
        </Notice>
      ) : view.status === 'ready' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary" className="tabular">
              {formatShortShareCode(view.code)}
            </Badge>
            <Badge tone="neutral">{view.members.length} học viên</Badge>
          </div>

          {view.members.length === 0 && <p className="text-sm text-muted">Chưa có học viên.</p>}

          {view.members.length > 0 && (
            <TutorRegularityTable
              members={view.members}
              renderAction={
                view.nudges
                  ? (member) => <TutorNudgeButton key={`${member.userId}:${member.allowNudges}`} code={view.code} member={member} />
                  : undefined
              }
            />
          )}

          {missed.length > 0 && (
            <section className="space-y-1.5 rounded-xl border border-line bg-surface-2/55 p-3">
              <h3 className="text-sm font-bold text-fg">Câu sai nhiều</h3>
              <ul className="space-y-1">
                {missed.map(([question, learners]) => (
                  <li key={question} className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words text-fg">{question}</span>
                    <span className="shrink-0 text-muted tabular">{learners} học viên</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {view.members.map((member) => {
            const stages = Object.entries(member.report.stages).sort(
              (a, b) => stageOrder(a[0]) - stageOrder(b[0]),
            );
            const done = stages.filter(([key]) => !key.startsWith('kana-')).length;
            const lessons = Object.entries(member.report.lessons).sort((a, b) => b[1].at - a[1].at);
            return (
              <details key={member.userId} className="rounded-xl border border-line bg-surface p-3">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words text-sm font-bold text-fg">{member.name}</span>
                  <span className="text-xs text-muted tabular">
                    {done}/{member.report.total} màn · {formatDate(member.updatedAt)}
                  </span>
                </summary>
                <div className="mt-2 space-y-3 text-sm">
                  {stages.length > 0 && (
                    <ul className="space-y-1">
                      {stages.map(([key, stage]) => (
                        <li key={key} className="flex flex-wrap justify-between gap-2">
                          <span className="text-fg">
                            {stageLabel(key)} <span aria-label={`${stage.stars} sao`}>{'★'.repeat(stage.stars)}</span>
                          </span>
                          <span className="text-xs text-muted tabular">
                            {stage.test ? `Kiểm tra ${stage.test[0]}/${stage.test[1]} · ` : ''}
                            {stage.minutes} phút · {formatDate(stage.date)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {lessons.map(([id, lesson]) => (
                    <div key={id} className="space-y-1 border-t border-line pt-2">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="min-w-0 break-words font-semibold text-fg">{lesson.title}</span>
                        <span className="text-xs text-muted tabular">
                          {lesson.correct}/{lesson.total} · cao nhất {lesson.best} · {lesson.tries} lượt
                        </span>
                      </div>
                      {lesson.wrong.length > 0 && (
                        <ul className="list-disc pl-5 text-xs text-muted">
                          {lesson.wrong.map((question, index) => (
                            <li key={`${index}-${question}`} className="break-words">
                              {question}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                  {view.notes && <NoteEditor code={view.code} member={member} />}
                  <div className="flex justify-end">
                    <Button type="button" variant="ghost" size="sm" onClick={() => void remove(view.code, member)}>
                      {confirmRemove === member.userId ? 'Xác nhận xóa' : 'Xóa học viên'}
                    </Button>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      ) : null}
    </Modal>
  );
}
