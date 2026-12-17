import React from 'react';
import {
  BookOpen,
  Calendar,
  CalendarPlus,
  Copy,
  Download,
  FileJson,
  MoreHorizontal,
  Pencil,
  Plus,
  Settings2,
  Share,
  Trash2,
  Users,
} from 'lucide-react';
import { Button, Card, Chip, Dropdown, Tabs } from '../ui';
import type { CustomRoadmapConfig, RoadmapMode } from '../../services/stageRoadmapService';
import { requestOpenLevelModal } from '../../services/userLevelService';
import { LearnerShareControl } from './LearnerShareControl';

interface RoadmapModeBarProps {
  viewTab: RoadmapMode;
  onModeChange: (tab: RoadmapMode) => void;
  customRoadmaps: CustomRoadmapConfig[];
  customConfig: CustomRoadmapConfig | null;
  activeCustomRoadmapId: string | null | undefined;
  /** The current stage is not scheduled for today */
  showSyncToday: boolean;
  isDemo: boolean;
  signedInUserId: string | null;
  activeSharedPlan: CustomRoadmapConfig | null;
  sharedUpdateAvailable: boolean;
  updatingShared: boolean;
  onCreate: () => void;
  onOpenSettings: () => void;
  onClone: () => void;
  onSyncToday: () => void;
  onShift: () => void;
  onShare: () => void;
  onMembers: () => void;
  onExportJson: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onImport: () => void;
  onSelectRoadmap: (roadmapId: string) => void;
  onUpdateShared: () => void;
}

/** Mode Switcher + Inline Quick Settings */
export const RoadmapModeBar: React.FC<RoadmapModeBarProps> = ({
  viewTab,
  onModeChange,
  customRoadmaps,
  customConfig,
  activeCustomRoadmapId,
  showSyncToday,
  isDemo,
  signedInUserId,
  activeSharedPlan,
  sharedUpdateAvailable,
  updatingShared,
  onCreate,
  onOpenSettings,
  onClone,
  onSyncToday,
  onShift,
  onShare,
  onMembers,
  onExportJson,
  onEdit,
  onDelete,
  onImport,
  onSelectRoadmap,
  onUpdateShared,
}) => {
  return (
    <Card padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            aria-label="Chế độ lộ trình"
            variant="pill"
            value={viewTab}
            onChange={onModeChange}
            className="max-w-full shrink-0"
            items={[
              { value: 'fixed', label: 'Giáo trình chuẩn' },
              {
                value: 'custom',
                label: `Lộ trình riêng (${customRoadmaps.length})`,
              },
            ]}
          />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            leftIcon={<Plus className="size-4" aria-hidden />}
            onClick={onCreate}
          >
            Tạo lộ trình
          </Button>
          {!(viewTab === 'custom' && !customConfig) && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Settings2 className="size-4" aria-hidden />}
              onClick={onOpenSettings}
            >
              Cài đặt lộ trình
            </Button>
          )}
          <Dropdown
            variant="ghost"
            size="sm"
            align="end"
            aria-label="Thêm tùy chọn lộ trình"
            label={<MoreHorizontal className="size-5" aria-hidden />}
            items={[
              ...(viewTab === 'fixed'
                ? [
                    {
                      id: 'clone-fixed',
                      label: 'Nhân bản sang Lộ trình riêng',
                      icon: <Copy className="size-4" aria-hidden />,
                      onSelect: onClone,
                    },
                  ]
                : []),
              ...(showSyncToday
                ? [
                    {
                      id: 'sync-today',
                      label: 'Đưa Màn hiện tại về hôm nay',
                      icon: <Calendar className="size-4" aria-hidden />,
                      onSelect: onSyncToday,
                    },
                  ]
                : []),
              {
                id: 'shift',
                label: 'Dời lịch thêm 1 ngày',
                icon: <CalendarPlus className="size-4" aria-hidden />,
                onSelect: onShift,
              },
              ...(customConfig && viewTab === 'custom'
                ? [
                    {
                      id: 'share',
                      label: 'Chia sẻ lộ trình',
                      icon: <Share className="size-4" aria-hidden />,
                      onSelect: onShare,
                    },
                    ...(isDemo
                      ? []
                      : [
                          {
                            id: 'members',
                            label: 'Học viên',
                            icon: <Users className="size-4" aria-hidden />,
                            onSelect: onMembers,
                          },
                        ]),
                    {
                      id: 'export-json',
                      label: 'Xuất file JSON',
                      icon: <FileJson className="size-4" aria-hidden />,
                      onSelect: onExportJson,
                    },
                  ]
                : []),
              ...(customConfig && viewTab === 'custom'
                ? [
                    {
                      id: 'edit-plan',
                      label: 'Sửa lộ trình',
                      icon: <Pencil className="size-4" aria-hidden />,
                      onSelect: onEdit,
                    },
                    {
                      id: 'delete-plan',
                      label: 'Xóa lộ trình',
                      icon: <Trash2 className="size-4 text-danger-fg" aria-hidden />,
                      onSelect: onDelete,
                    },
                  ]
                : []),
              {
                id: 'import',
                label: 'Nhập mã lộ trình',
                icon: <Download className="size-4" aria-hidden />,
                onSelect: onImport,
              },
              ...(viewTab === 'fixed'
                ? [
                    {
                      id: 'level',
                      label: 'Đổi trình độ / sách',
                      icon: <BookOpen className="size-4" aria-hidden />,
                      onSelect: requestOpenLevelModal,
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </div>

      {/* Multi-Roadmap Selector Strip (Thêm · Sửa · Xóa lộ trình riêng) */}
      {viewTab === 'custom' && customRoadmaps.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">Lộ trình của bạn:</span>
            {customRoadmaps.map((plan) => (
              <Chip
                key={plan.id}
                selected={activeCustomRoadmapId === plan.id}
                onClick={() => onSelectRoadmap(plan.id)}
              >
                {plan.name} ({plan.level})
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sharedUpdateAvailable && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={updatingShared}
                leftIcon={<Download className="size-4" aria-hidden />}
                onClick={onUpdateShared}
              >
                Cập nhật lộ trình
              </Button>
            )}
            {signedInUserId !== null && !isDemo && activeSharedPlan?.sharedCode && (
              <LearnerShareControl key={activeSharedPlan.id} plan={activeSharedPlan} userId={signedInUserId} />
            )}
          </div>
        </div>
      )}


    </Card>
  );
};
