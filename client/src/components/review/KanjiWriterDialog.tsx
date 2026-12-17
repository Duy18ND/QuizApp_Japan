import { Suspense, lazy, useRef, useState } from 'react';
import { Eraser, Play } from 'lucide-react';
import type { KanjiCanvasRef } from '../kanji/KanjiCanvas';
import { Button, Modal, Spinner } from '../ui';

// hanzi-writer nặng nên chỉ tải khi người học mở hộp tập viết
const KanjiCanvas = lazy(() => import('../kanji/KanjiCanvas').then((m) => ({ default: m.KanjiCanvas })));

type WriterMode = 'trace' | 'test';

interface KanjiWriterDialogProps {
  /** Chữ cần tập viết; null thì đóng */
  char: string | null;
  onClose: () => void;
}

export function KanjiWriterDialog({ char, onClose }: KanjiWriterDialogProps) {
  const canvasRef = useRef<KanjiCanvasRef>(null);
  const [mode, setMode] = useState<WriterMode>('trace');

  return (
    <Modal
      open={char !== null}
      onClose={onClose}
      size="sm"
      title="Tập viết"
      footer={
        <>
          <Button variant="secondary" leftIcon={<Play className="size-4" aria-hidden />} onClick={() => canvasRef.current?.animate()}>
            Xem nét
          </Button>
          <Button variant="secondary" leftIcon={<Eraser className="size-4" aria-hidden />} onClick={() => canvasRef.current?.clear()}>
            Viết lại
          </Button>
        </>
      }
    >
      {char && (
        <div className="flex flex-col items-center gap-3">
          <div role="group" aria-label="Kiểu tập viết" className="flex gap-1.5">
            {(
              [
                ['trace', 'Viết theo mẫu'],
                ['test', 'Tự viết'],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                size="sm"
                variant={mode === value ? 'soft' : 'ghost'}
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
              >
                {label}
              </Button>
            ))}
          </div>
          <Suspense fallback={<Spinner className="my-24 size-8" />}>
            <KanjiCanvas ref={canvasRef} kanji={char} size={260} mode={mode} />
          </Suspense>
        </div>
      )}
    </Modal>
  );
}
