import { supabase } from '@/integrations/supabase/client';

export const logActivity = async (
  userId: string,
  actionType: string,
  entityType: string,
  entityId: string | null = null,
  details: Record<string, unknown> = {},
  source: string = 'manual'
) => {
  try {
    const { error } = await supabase.from('activity_logs').insert([{
      user_id: userId,
      action_type: actionType,
      entity_type: entityType,
      entity_id: entityId,
      source,
      details: details as any, // eslint-disable-line @typescript-eslint/no-explicit-any
    }]);
    if (error) throw error;
  } catch (e) {
    console.error('[ActivityLog] Failed to log:', e);
  }
};
