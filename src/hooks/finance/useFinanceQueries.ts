import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AccountRecord, TransactionRecord } from '@/lib/finance-dashboard';
import { Database } from '@/integrations/supabase/types';

type CreditCard = Database['public']['Tables']['credit_cards']['Row'];
type Loan = Database['public']['Tables']['loans']['Row'];
type CustomCategory = Database['public']['Tables']['custom_categories']['Row'];

export const useAccounts = (userId?: string) => {
  return useQuery({
    queryKey: ['accounts', userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase.from('accounts').select('*').eq('user_id', userId).order('created_at');
      if (error) throw error;
      return (data || []) as AccountRecord[];
    },
    enabled: !!userId,
  });
};

export const useCreditCards = (userId?: string) => {
  return useQuery({
    queryKey: ['credit_cards', userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase.from('credit_cards').select('*').eq('user_id', userId).order('name');
      if (error) throw error;
      return (data || []) as CreditCard[];
    },
    enabled: !!userId,
  });
};

export const useTransactions = (userId?: string) => {
  return useQuery({
    queryKey: ['transactions', userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data || []) as TransactionRecord[];
    },
    enabled: !!userId,
  });
};

export const useCustomCategories = (userId?: string) => {
  return useQuery({
    queryKey: ['custom_categories', userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data } = await supabase.from('custom_categories').select('name').eq('user_id', userId).order('name');
      return (data || []).map((c) => (c as unknown as CustomCategory).name);
    },
    enabled: !!userId,
  });
};

export const useLoans = (userId?: string) => {
  return useQuery({
    queryKey: ['loans', userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data } = await supabase.from('loans').select('*').eq('user_id', userId).eq('is_active', true).order('created_at', { ascending: false });
      return (data || []) as Loan[];
    },
    enabled: !!userId,
  });
};
