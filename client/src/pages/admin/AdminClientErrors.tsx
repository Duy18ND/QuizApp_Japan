import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button, Card, EmptyState, Notice } from '../../components/ui';
import { supabase } from '../../services/supabaseClient';

interface ClientErrorRow {
  id: number;
  message: string;
  route: string | null;
  app_version: string | null;
  created_at: string;
}

const LIMIT = 50;

async function fetchRows(): Promise<{ rows: ClientErrorRow[]; error: string | null }> {
  if (!supabase) return { rows: [], error: 'Chưa kết nối Supabase.' };
  const { data, error } = await supabase
    .from('client_errors')
    .select('id, message, route, app_version, created_at')
    .order('created_at', { ascending: false })
    .limit(LIMIT);
  return error ? { rows: [], error: error.message } : { rows: (data ?? []) as ClientErrorRow[], error: null };
}

export function AdminClientErrors() {
  const [rows, setRows] = useState<ClientErrorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((result: { rows: ClientErrorRow[]; error: string | null }) => {
    setLoading(false);
    setRows(result.rows);
    setError(result.error);
  }, []);

  const reload = useCallback(() => {
    setLoading(true);
    void fetchRows().then(apply);
  }, [apply]);

  useEffect(() => {
    let cancelled = false;
    void fetchRows().then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
    };
  }, [apply]);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-fg">Lỗi ghi từ máy người dùng ({LIMIT} lỗi mới nhất)</h2>
        <Button variant="secondary" size="sm" loading={loading} onClick={reload}>
          <RefreshCw className="h-3.5 w-3.5" />
          Làm mới
        </Button>
      </div>

      {error && <Notice tone="danger">{error}</Notice>}
      {!error && !loading && rows.length === 0 && <EmptyState title="Chưa có lỗi nào" />}

      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-2 pr-3 font-medium">Thời gian</th>
                <th className="py-2 pr-3 font-medium">Trang</th>
                <th className="py-2 pr-3 font-medium">Lỗi</th>
                <th className="py-2 font-medium">Bản</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-line align-top">
                  <td className="whitespace-nowrap py-2 pr-3 text-muted">
                    {new Date(row.created_at).toLocaleString('vi-VN')}
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs">{row.route ?? ''}</td>
                  <td className="py-2 pr-3 break-words">{row.message}</td>
                  <td className="py-2 text-muted">{row.app_version ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
