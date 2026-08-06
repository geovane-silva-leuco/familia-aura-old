import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { toast } from 'sonner';

export const useSettingsMutations = (userId?: string) => {
  const queryClient = useQueryClient();

  const updateProfile = useMutation({
    mutationFn: async (profile: {
      name: string;
      last_name: string;
      birth_date: string | null;
      marital_status: string;
      phone: string;
    }) => {
      if (!userId) throw new Error('User ID is required');
      const { error } = await supabase
        .from('profiles')
        .update({
          name: profile.name,
          last_name: profile.last_name,
          birth_date: profile.birth_date,
          marital_status: profile.marital_status,
          phone: profile.phone,
        } as any)
        .eq('user_id', userId);
      if (error) throw error;
      return profile;
    },
    onSuccess: (profile) => {
      queryClient.invalidateQueries({ queryKey: ['profile', userId] });
      logActivity(userId!, 'update', 'profile', null, { name: profile.name, phone: profile.phone }, 'settings');
      toast.success('Perfil atualizado!');
    },
    onError: (error: any) => {
      toast.error('Erro ao salvar perfil: ' + error.message);
    },
  });

  const incomeMutation = useMutation({
    mutationFn: async ({ payload, id }: { payload: any; id?: string }) => {
      if (!userId) throw new Error('User ID is required');
      if (id) {
        const { error } = await supabase.from('income_sources' as any).update(payload).eq('id', id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('income_sources' as any).insert({ ...payload, user_id: userId });
        if (error) throw error;
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['income_sources', userId] });
      logActivity(userId!, variables.id ? 'update' : 'create', 'income_source', variables.id || null, { name: variables.payload.name }, 'settings');
      toast.success(variables.id ? 'Entrada atualizada!' : 'Entrada adicionada!');
    },
    onError: () => toast.error('Erro ao salvar renda.'),
  });

  const deleteIncome = useMutation({
    mutationFn: async (id: string) => {
      if (!userId) throw new Error('User ID is required');
      const { error } = await supabase.from('income_sources' as any).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['income_sources', userId] });
      logActivity(userId!, 'delete', 'income_source', id, {}, 'settings');
      toast.success('Entrada removida');
    },
  });

  const cardMutation = useMutation({
    mutationFn: async ({ payload, id }: { payload: any; id?: string }) => {
      if (!userId) throw new Error('User ID is required');
      if (id) {
        const { error } = await supabase.from('credit_cards' as any).update(payload).eq('id', id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('credit_cards' as any).insert({ ...payload, user_id: userId });
        if (error) throw error;
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['credit_cards', userId] });
      logActivity(userId!, variables.id ? 'update' : 'create', 'credit_card', variables.id || null, { name: variables.payload.name }, 'settings');
      toast.success(variables.id ? 'Cartão atualizado!' : 'Cartão adicionado!');
    },
    onError: () => toast.error('Erro ao salvar cartão.'),
  });

  const deleteCard = useMutation({
    mutationFn: async (id: string) => {
      if (!userId) throw new Error('User ID is required');
      const { error } = await supabase.from('credit_cards' as any).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['credit_cards', userId] });
      logActivity(userId!, 'delete', 'credit_card', id, {}, 'settings');
      toast.success('Cartão removido');
    },
  });

  const updateAlerts = useMutation({
    mutationFn: async (alerts: any) => {
      if (!userId) throw new Error('User ID is required');
      const payload = { user_id: userId, ...alerts, updated_at: new Date().toISOString() };
      const { data: existing } = await supabase.from('alert_preferences' as any).select('id').eq('user_id', userId).maybeSingle();
      if (existing) {
        const { error } = await supabase.from('alert_preferences' as any).update(payload).eq('user_id', userId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('alert_preferences' as any).insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: (_, alerts) => {
      queryClient.invalidateQueries({ queryKey: ['alert_preferences', userId] });
      logActivity(userId!, 'update', 'alert_preferences', null, alerts, 'settings');
      toast.success('Alertas atualizados!');
    },
  });

  return {
    updateProfile,
    incomeMutation,
    deleteIncome,
    cardMutation,
    deleteCard,
    updateAlerts,
  };
};
