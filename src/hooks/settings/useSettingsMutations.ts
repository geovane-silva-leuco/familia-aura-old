import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { toast } from 'sonner';
import { Database } from '@/integrations/supabase/types';

type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];
type IncomeSourceInsert = Database['public']['Tables']['income_sources']['Insert'];
type IncomeSourceUpdate = Database['public']['Tables']['income_sources']['Update'];
type CreditCardInsert = Database['public']['Tables']['credit_cards']['Insert'];
type CreditCardUpdate = Database['public']['Tables']['credit_cards']['Update'];
type AlertPreferencesUpdate = Database['public']['Tables']['alert_preferences']['Update'];

export const useSettingsMutations = (userId?: string) => {
  const queryClient = useQueryClient();

  const updateProfile = useMutation({
    mutationFn: async (profile: ProfileUpdate) => {
      if (!userId) throw new Error('User ID is required');
      const { error } = await supabase
        .from('profiles')
        .update(profile)
        .eq('user_id', userId);
      if (error) throw error;
      return profile;
    },
    onSuccess: (profile) => {
      queryClient.invalidateQueries({ queryKey: ['profile', userId] });
      logActivity(userId!, 'update', 'profile', null, { name: profile.name, phone: profile.phone }, 'settings');
      toast.success('Perfil atualizado!');
    },
    onError: (error: Error) => {
      toast.error('Erro ao atualizar perfil: ' + error.message);
    }
  });

  const incomeMutation = useMutation({
    mutationFn: async ({ payload, id }: { payload: Omit<IncomeSourceInsert, 'user_id'>; id?: string }) => {
      if (!userId) throw new Error('User ID is required');
      if (id) {
        const { error } = await supabase.from('income_sources').update(payload as IncomeSourceUpdate).eq('id', id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('income_sources').insert({ ...payload, user_id: userId });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['income_sources', userId] });
      toast.success('Fonte de renda salva!');
    },
  });

  const deleteIncome = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('income_sources').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['income_sources', userId] });
      toast.success('Fonte de renda removida');
    },
  });

  const cardMutation = useMutation({
    mutationFn: async ({ payload, id }: { payload: Omit<CreditCardInsert, 'user_id'>; id?: string }) => {
      if (!userId) throw new Error('User ID is required');
      if (id) {
        const { error } = await supabase.from('credit_cards').update(payload as CreditCardUpdate).eq('id', id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('credit_cards').insert({ ...payload, user_id: userId });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['credit_cards', userId] });
      toast.success('Cartão salvo!');
    },
  });

  const deleteCard = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('credit_cards').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['credit_cards', userId] });
      toast.success('Cartão removido');
    },
  });

  const updateAlerts = useMutation({
    mutationFn: async (alerts: Omit<AlertPreferencesUpdate, 'user_id' | 'id'>) => {
      if (!userId) throw new Error('User ID is required');
      const payload = { ...alerts, user_id: userId };
      const { data: existing } = await supabase.from('alert_preferences').select('id').eq('user_id', userId).maybeSingle();
      
      if (existing) {
        const { error } = await supabase.from('alert_preferences').update(payload).eq('user_id', userId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('alert_preferences').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alert_preferences', userId] });
      toast.success('Preferências de alerta atualizadas!');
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