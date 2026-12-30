import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, CalendarCheck2 } from 'lucide-react';
import type { RoadmapMember } from '../../services/roadmapReportService';
import { getLocalDateKey } from '../../services/notificationService';
import {
  computeRegularity,
  daysSinceLastStudy,
  isInactiveAtLeastDays,
  sortByLastStudyDay,
  type LearnerRegularity,
} from '../../utils/regularity';
import { Badge, Chip } from '../ui';

interface TutorRegularityTableProps {
  members: RoadmapMember[];
  /** Ngày học hiện tại 'YYYY-MM-DD' (mặc định theo múi giờ người dùng). */
  todayKey?: string;
  /** Ô hành động cuối hàng (dành sẵn cho nút Nhắc học viên ở FR-76). */
  renderAction?: (member: RoadmapMember, regularity: LearnerRegularity) => ReactNode;
}

interface MemberRow {
  member: RoadmapMember;
  name: string;
  regularity: LearnerRegularity;
  inactive: boolean;
  gapDays: number | null;
}

function formatShortDate(day: string): string {
  const [, m, d] = day.split('-');
  return m && d ? `${d}/${m}` : day;
}

function formatLastStudyLabel(lastStudyDay: string | null, gapDays: number | null): string {
  if (!lastStudyDay || gapDays === null) return 'Chưa học';
  if (gapDays === 0) return `Hôm nay (${formatShortDate(lastStudyDay)})`;
  if (gapDays === 1) return `Hôm qua (${formatShortDate(lastStudyDay)})`;
  return `${gapDays} ngày trước (${formatShortDate(lastStudyDay)})`;
}

/** Bảng "học đều" cho gia sư: mỗi học viên 1 hàng với 5 chỉ số, lọc nghỉ ≥ 3 ngày, sắp theo ngày gần nhất (FR-75). */
export function TutorRegularityTable({ members, todayKey, renderAction }: TutorRegularityTableProps) {
  const [onlyInactive, setOnlyInactive] = useState(false);
  const today = todayKey ?? getLocalDateKey();

  const rows = useMemo<MemberRow[]>(() => {
    const computed = members.map((member) => {
      const regularity = computeRegularity(member.report, today);
      return {
        member,
        name: member.name,
        regularity,
        inactive: isInactiveAtLeastDays(regularity, today, 3),
        gapDays: daysSinceLastStudy(regularity.lastStudyDay, today),
      };
    });
    return sortByLastStudyDay(computed);
  }, [members, today]);

  if (members.length === 0) return null;

  const inactiveCount = rows.filter((row) => row.inactive).length;
  const visibleRows = onlyInactive ? rows.filter((row) => row.inactive) : rows;

  return (
    <section
      aria-labelledby="tutor-regularity-heading"
      className="space-y-2.5 rounded-xl border border-line bg-surface-2/40 p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <CalendarCheck2 className="size-4 text-primary-fg" aria-hidden />
          <h3 id="tutor-regularity-heading" className="text-sm font-bold text-fg">
            Mức độ học đều
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip selected={!onlyInactive} onClick={() => setOnlyInactive(false)}>
            Tất cả ({rows.length})
          </Chip>
          <Chip selected={onlyInactive} onClick={() => setOnlyInactive(true)}>
            Chưa học ≥ 3 ngày ({inactiveCount})
          </Chip>
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <p className="rounded-lg border border-line bg-surface px-3 py-2.5 text-xs text-muted">
          Tất cả học viên đều đã học trong 3 ngày gần đây.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs">
            <thead>
              <tr className="bg-surface-2/75 text-muted">
                <th scope="col" className="px-3 py-2 font-semibold">
                  Học viên
                </th>
                <th scope="col" className="px-2.5 py-2 text-right font-semibold">
                  7 ngày
                </th>
                <th scope="col" className="px-2.5 py-2 text-right font-semibold">
                  14 ngày
                </th>
                <th scope="col" className="px-2.5 py-2 font-semibold">
                  Gần nhất
                </th>
                <th scope="col" className="px-2.5 py-2 text-right font-semibold">
                  Phút (7n)
                </th>
                <th scope="col" className="px-2.5 py-2 text-right font-semibold">
                  Hoàn thành
                </th>
                {renderAction && (
                  <th scope="col" className="px-2.5 py-2 text-right font-semibold">
                    Thao tác
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map(({ member, regularity, inactive, gapDays }) => (
                <tr key={member.userId} className="border-t border-line transition-colors hover:bg-surface-2/40">
                  <td className="px-3 py-2 font-semibold text-fg">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="max-w-[160px] truncate">{member.name}</span>
                      {inactive && (
                        <Badge tone="warning" className="px-1.5 py-0 text-[10px]">
                          <AlertTriangle className="size-3" aria-hidden />
                          Nghỉ ≥ 3 ngày
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-2.5 py-2 text-right text-fg tabular-nums">{regularity.days7}/7</td>
                  <td className="px-2.5 py-2 text-right text-fg tabular-nums">{regularity.days14}/14</td>
                  <td
                    className={
                      inactive
                        ? 'px-2.5 py-2 font-medium text-warning-fg tabular-nums'
                        : 'px-2.5 py-2 text-muted tabular-nums'
                    }
                  >
                    {formatLastStudyLabel(regularity.lastStudyDay, gapDays)}
                  </td>
                  <td className="px-2.5 py-2 text-right text-fg tabular-nums">{regularity.minutes7}p</td>
                  <td className="px-2.5 py-2 text-right font-semibold text-fg tabular-nums">
                    {regularity.completionPct}%
                  </td>
                  {renderAction && (
                    <td className="px-2.5 py-2 text-right">{renderAction(member, regularity)}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
