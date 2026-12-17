import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { snapshotDemoProgress } from '../../services/demoCarryOver';

export function DemoBanner() {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const handleCreateAccount = async () => {
    // Phải lưu trước signOut: kho thẻ ôn của dùng thử chỉ nằm trong bộ nhớ và mất khi thoát
    await snapshotDemoProgress();
    await signOut();
    navigate('/register');
  };

  return (
    <div
      role="status"
      className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-line bg-surface/90 px-3 py-2 text-xs text-muted"
    >
      <span>Đang dùng thử · tiến độ không lưu lên máy chủ</span>
      <button
        type="button"
        onClick={() => void handleCreateAccount()}
        className="font-medium text-primary-fg hover:underline"
      >
        Tạo tài khoản
      </button>
    </div>
  );
}
