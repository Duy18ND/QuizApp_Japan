// Supabase Edge Function: delete-account (FR-78)
// Người dùng tự xóa tài khoản của mình. Dữ liệu ở các bảng public bị xóa theo nhờ ON DELETE CASCADE.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { handleDeleteAccount, jsonResponse, type SessionCheck } from './handler.ts';

Deno.serve(async (req) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) {
    console.error('delete-account: missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    return jsonResponse({ ok: false, reason: 'unavailable' }, 503);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return handleDeleteAccount(req, {
    async checkSession(jwt): Promise<SessionCheck> {
      const { data, error } = await admin.auth.getUser(jwt);
      if (data?.user) return { status: 'valid', uid: data.user.id };
      if (error?.code === 'user_not_found') return { status: 'user-gone' };
      const httpStatus = error?.status ?? 0;
      return { status: httpStatus === 401 || httpStatus === 403 ? 'invalid' : 'unavailable' };
    },

    async isLastSuperAdmin(uid) {
      const { data, error } = await admin.from('profiles').select('id').eq('role', 'SUPER_ADMIN').limit(2);
      if (error) throw new Error(error.message);
      return data.length === 1 && data[0].id === uid;
    },

    async deleteUser(uid) {
      const { error } = await admin.auth.admin.deleteUser(uid);
      if (error) throw new Error(error.message);
    },
  });
});
