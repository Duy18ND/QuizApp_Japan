import React from 'react';
import { Button, Modal } from '../ui';
import {
  getFixedStageCount,
  type CustomRoadmapConfig,
  type RoadmapMode,
  type TotalStagesOption,
  type UserStageRoadmapState,
} from '../../services/stageRoadmapService';
import type { StudyLevel } from '../../services/userLevelService';
import { SchedulePicker } from './SchedulePicker';

interface RoadmapSettingsModalProps {
  open: boolean;
  onClose: () => void;
  viewTab: RoadmapMode;
  roadmapState: UserStageRoadmapState;
  level: StudyLevel;
  textbookId: string;
  weekdays: number[];
  stageCount: number;
  completionLabel: string;
  updateState: (next: UserStageRoadmapState) => void;
  updateActiveCustomConfig: (updater: (cfg: CustomRoadmapConfig) => CustomRoadmapConfig) => void;
}

/** Roadmap settings (start date, daily minutes -> dynamic timeline sessions, study days) */
export const RoadmapSettingsModal: React.FC<RoadmapSettingsModalProps> = ({
  open,
  onClose,
  viewTab,
  roadmapState,
  level,
  textbookId,
  weekdays,
  stageCount,
  completionLabel,
  updateState,
  updateActiveCustomConfig,
}) => {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Cài đặt lộ trình"
      footer={
        <Button type="button" variant="primary" onClick={onClose}>
          Xong
        </Button>
      }
    >
      {(() => {
        const customPlan = viewTab === 'custom' ? roadmapState.customConfig : null;
        // Hand-built plans keep their own sessions: pace must not generate or drop any
        const builtSessions = customPlan
          ? Object.values(customPlan.stageOverrides ?? {}).filter((o) => o?.replaceBaseTasks).length
          : 0;
        return (
          <div className="space-y-4">
            <SchedulePicker
              idPrefix="plan-settings"
              minutes={customPlan ? customPlan.dailyMinutesTarget : roadmapState.fixedDailyMinutesTarget}
              showStageCount={builtSessions === 0}
              stagesFor={
                customPlan
                  ? undefined
                  : (minutes) =>
                      getFixedStageCount(level, textbookId, {
                        ...roadmapState,
                        fixedDailyMinutesTarget: minutes,
                      })
              }
              onMinutesChange={(minutes, recommendedStages) => {
                if (customPlan) {
                  updateActiveCustomConfig((cfg) => ({
                    ...cfg,
                    dailyMinutesTarget: minutes,
                    totalStages: (builtSessions > 0 ? builtSessions : recommendedStages) as TotalStagesOption,
                  }));
                } else {
                  updateState({ ...roadmapState, fixedDailyMinutesTarget: minutes });
                }
              }}
              startDate={customPlan ? customPlan.startDate : roadmapState.fixedStartDate}
              onStartDateChange={(date) => {
                if (customPlan) updateActiveCustomConfig((cfg) => ({ ...cfg, startDate: date }));
                else updateState({ ...roadmapState, fixedStartDate: date });
              }}
              weekdays={weekdays}
              onWeekdaysChange={(days) => {
                if (customPlan) updateActiveCustomConfig((cfg) => ({ ...cfg, studyWeekdays: days }));
                else updateState({ ...roadmapState, fixedStudyWeekdays: days });
              }}
            />

            <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-2.5 text-sm text-muted">
              {stageCount} buổi · xong {completionLabel}
            </div>
          </div>
        );
      })()}
    </Modal>
  );
};
