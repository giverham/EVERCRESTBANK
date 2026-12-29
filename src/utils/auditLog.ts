import { supabaseAdmin } from '../lib/supabase';

/**
 * Records an administrative action in the Supabase audit_logs table.
 */
export async function recordAdminAudit(
  action: string,
  targetType: string,
  targetId: string,
  details?: Record<string, any>
) {
  try {
    const { data: { user } } = await supabaseAdmin.auth.getUser();
    await supabaseAdmin.from('audit_logs').insert([{
      admin_id: user?.id || null,
      admin_email: user?.email || 'unknown',
      action,
      target_type: targetType,
      target_id: targetId,
      details: details || {},
    }]);
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}
