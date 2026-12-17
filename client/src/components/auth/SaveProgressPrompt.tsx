import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { isSavePromptSnoozed, snapshotDemoProgress, snoozeSavePrompt } from '../../services/demoCarryOver';
import { Button, Card } from '../ui';

/** Thẻ mời ở màn tổng kết của người dùng thử. Không hiện cho người đã đăng nhập. */
export function SaveProgressPrompt() {
  const { isDemo, signOut } = useAuth();
  const navigate = useNavigate();
  const [hidden, setHidden] = useState(() => isSavePromptSnoozed());
  const [busy, setBusy] = useState(false);

  if (!isDemo || hidden) return null;

  const createAccount = async () => {
    setBusy(true);
    // Lưu trước signOut: kho thẻ ôn của dùng thử chỉ nằm trong bộ nhớ
    await snapshotDemoProgress();
    await signOut();
    navigate('/register');
  };

  return (
    <Card as="section" aria-labelledby="save-progress-heading" padding="md" className="mt-4 space-y-3 text-center">
      <h2 id="save-progress-heading" className="text-base font-semibold text-fg">
        Lưu tiến độ và nhận nhắc học
      </h2>
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Button loading={busy} onClick={() => void createAccount()} className="w-full sm:w-auto">
          Tạo tài khoản
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => {
            snoozeSavePrompt();
            setHidden(true);
          }}
          className="w-full sm:w-auto"
        >
          Để sau
        </Button>
      </div>
    </Card>
  );
}
