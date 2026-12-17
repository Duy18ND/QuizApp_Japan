import React from 'react';
import { Copy, Plus } from 'lucide-react';
import { Button, Card } from '../ui';

interface CustomRoadmapEmptyStateProps {
  onCreate: () => void;
  onClone: () => void;
}

/** Empty State when user opens "Lộ trình riêng (0)" */
export const CustomRoadmapEmptyState: React.FC<CustomRoadmapEmptyStateProps> = ({ onCreate, onClone }) => {
  return (
    <Card padding="lg" className="space-y-4 border-primary/40 bg-glass-soft">
      <h2 className="text-lg font-bold text-fg">Chưa có lộ trình riêng</h2>

      <div className="flex flex-wrap gap-2.5">
        <Button
          type="button"
          variant="primary"
          size="sm"
          leftIcon={<Plus className="size-4 shrink-0" aria-hidden />}
          onClick={onCreate}
        >
          Tạo lộ trình
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          leftIcon={<Copy className="size-4 shrink-0" aria-hidden />}
          onClick={onClone}
        >
          Nhân bản từ Giáo trình chuẩn
        </Button>
      </div>
    </Card>
  );
};
