import { useMemo, useState } from 'react';
import { useAuth } from '../../context/auth-context';
import {
  createCarryOverIo,
  discardCarryOver,
  keepDemoProgress,
  peekCarryOver,
  purgeStaleCarryOver,
  summarize,
} from '../../services/demoCarryOver';
import { isSupabaseAccountUuid } from '../../services/sessionScope';
import { useAppDispatch } from '../../store/hooks';
import { Button, Modal } from '../ui';

type Phase = 'ask' | 'saving' | 'error' | 'done';

const describe = (counts: ReturnType<typeof summarize>) =>
  [
    counts.reviews > 0 && `${counts.reviews} lượt ôn thẻ`,
    counts.stars > 0 && `${counts.stars} từ gắn sao`,
    counts.mistakes > 0 && `${counts.mistakes} câu sai`,
  ]
    .filter(Boolean)
    .join(', ');

/**
 * Hỏi người dùng có giữ tiến độ dùng thử sau khi đăng nhập tài khoản thật không.
 * Đặt trong AuthProvider nên không dùng được toast hay router: kết quả hiện ngay trong hộp thoại.
 */
export function KeepDemoProgressDialog() {
  const { user, isDemo, syncStatus } = useAuth();
  const dispatch = useAppDispatch();
  const [phase, setPhase] = useState<Phase>('ask');
  const [postponedFor, setPostponedFor] = useState<string | null>(null);

  const userId = user?.id ?? null;
  // Chỉ gộp khi dữ liệu tài khoản đã tải xong, nếu không sẽ gộp vào dữ liệu rỗng và ghi đè dữ liệu cũ
  const readyUserId = !isDemo && isSupabaseAccountUuid(userId) && syncStatus === 'synced' ? userId : null;
  const snapshot = useMemo(() => {
    if (!readyUserId) return null;
    purgeStaleCarryOver();
    return peekCarryOver();
  }, [readyUserId]);

  if (!snapshot || !userId || postponedFor === userId) return null;

  const close = () => {
    if (phase !== 'saving') setPostponedFor(userId);
  };

  const keep = async () => {
    setPhase('saving');
    try {
      await keepDemoProgress(userId, snapshot, createCarryOverIo(dispatch));
      setPhase('done');
    } catch (error) {
      console.warn('Không giữ được tiến độ dùng thử:', error);
      setPhase('error');
    }
  };

  const drop = () => {
    discardCarryOver();
    setPostponedFor(userId);
  };

  return (
    <Modal
      open
      size="sm"
      onClose={close}
      title={phase === 'done' ? 'Đã giữ tiến độ dùng thử' : 'Giữ tiến độ dùng thử?'}
      description={describe(summarize(snapshot)) || undefined}
      footer={
        phase === 'done' ? (
          <Button onClick={close}>Xong</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={drop} disabled={phase === 'saving'}>
              Bỏ
            </Button>
            <Button onClick={() => void keep()} loading={phase === 'saving'}>
              {phase === 'error' ? 'Thử lại' : 'Giữ'}
            </Button>
          </>
        )
      }
    >
      {phase === 'error' && (
        <p role="alert" className="text-sm text-danger-fg">
          Chưa lưu được, tiến độ dùng thử vẫn còn. Kiểm tra mạng rồi thử lại.
        </p>
      )}
    </Modal>
  );
}
