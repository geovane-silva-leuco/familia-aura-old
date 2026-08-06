import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Database } from '@/integrations/supabase/types';

type Profile = Database['public']['Tables']['profiles']['Row'];
type CreditCard = Database['public']['Tables']['credit_cards']['Row'];

export const useProfile = (userId?: string) => {
  return useQuery({
    queryKey: ['profile', userId],
    queryFn: async () => {
      if (!userId) return null;
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId)
        .single();
      if (error) throw error;
      return data as Profile;
    },
    enabled: !!userId,
  });
};

export const useIncomeSources = (userId?: string) => {
  return useQuery({
    queryKey: ['income_sources', userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from('income_sources' as any)
        .select('*')
        .eq('user_id', userId)
        .order('created_at');
      if (error) throw error;
      return data as any[];
    },
    enabled: !!userId,
  });
};

export const useUserCards = (userId?: string) => {
  return useQuery({
    queryKey: ['credit_cards', userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from('credit_cards')
        .select('*')
        .eq('user_id', userId)
        .order('created_at');
      if (error) throw error;
      return data as CreditCard[];
    },
    enabled: !!userId,
  });
};

export const useAlertPreferences = (userId?: string) => {
  return useQuery({
    queryKey: ['alert_preferences', userId],
    queryFn: async () => {
      if (!userId) return null;
      const { data, error } = await supabase
        .from('alert_preferences' as any)
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data as any;
    },
    enabled: !!userId,
  });
};