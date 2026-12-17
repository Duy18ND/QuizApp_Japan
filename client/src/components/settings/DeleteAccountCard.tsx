import { useId, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { isDeleteConfirmed, requestAccountDeletion, wipeLocalAccountData } from '../../services/accountDeletion';
import { Button, Card, Field, Input, useToast } from '../ui';

export function DeleteAccountCard({ userId }: { userId: string }) {
  const { signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const inputId = useId();
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (deleting || !isDeleteConfirmed(typed)) return;
    setDeleting(true);
    setError(null);
    const failure = await requestAccountDeletion();
    if (failure) {
      setError(failure);
      setDeleting(false);
      return;
    }
    await signOut();
    await wipeLocalAccountData(userId);
    navigate('/login', { replace: true });
    toast({ title: 'Đã xóa tài khoản', tone: 'success' });
  };

  return (
    <Card padding="lg" className="space-y-4 border-danger-line">
      <div>
        <h2 className="text-base font-semibold text-danger-fg">Xóa tài khoản</h2>
        <p className="text-sm text-muted">
          Xóa vĩnh viễn tài khoản, tiến độ học, đánh giá và các lộ trình bạn đã chia sẻ. Không khôi phục được.
        </p>
      </div>
      <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label="Gõ XÓA để xác nhận" htmlFor={inputId} className="sm:w-56">
          <Input
            id={inputId}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            disabled={deleting}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </Field>
        <Button
          type="submit"
          variant="danger"
          loading={deleting}
          disabled={!isDeleteConfirmed(typed)}
          leftIcon={<Trash2 className="size-4" aria-hidden />}
        >
          Xóa tài khoản
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-danger-fg">
          {error}
        </p>
      )}
    </Card>
  );
}
