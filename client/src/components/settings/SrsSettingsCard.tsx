import React, { useState } from 'react';
import { loadSrsSettings, saveSrsSettings } from '../../services/srs/srsLocalStore';
import type { MaxReviewsPerDay, NewPerDay } from '../../types/srs';
import { Card, Chip } from '../ui';

const NEW_PER_DAY: readonly NewPerDay[] = [10, 20, 30];
const MAX_REVIEWS: readonly MaxReviewsPerDay[] = [50, 100, 150];

/** Giới hạn thẻ ôn mỗi ngày (lưu trên máy, áp dụng cho Phiên hôm nay và /review). */
export const SrsSettingsCard: React.FC<{ userId: string }> = ({ userId }) => {
  const [settings, setSettings] = useState(() => loadSrsSettings(userId));

  return (
    <Card padding="lg" className="space-y-4">
      <h2 className="text-base font-semibold text-fg">Ôn tập mỗi ngày</h2>

      <div className="space-y-2">
        <p className="text-sm text-muted">Thẻ mới mỗi ngày</p>
        <div className="flex flex-wrap gap-2.5" role="group" aria-label="Thẻ mới mỗi ngày">
          {NEW_PER_DAY.map((n) => (
            <Chip
              key={n}
              selected={settings.newPerDay === n}
              onClick={() => setSettings(saveSrsSettings(userId, { newPerDay: n }))}
            >
              {n} thẻ
            </Chip>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm text-muted">Tối đa thẻ ôn mỗi ngày</p>
        <div className="flex flex-wrap gap-2.5" role="group" aria-label="Tối đa thẻ ôn mỗi ngày">
          {MAX_REVIEWS.map((n) => (
            <Chip
              key={n}
              selected={settings.maxReviewsPerDay === n}
              onClick={() => setSettings(saveSrsSettings(userId, { maxReviewsPerDay: n }))}
            >
              {n} thẻ
            </Chip>
          ))}
        </div>
      </div>
    </Card>
  );
};
