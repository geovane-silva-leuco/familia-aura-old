import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { toast } from 'sonner';
import { Database } from '@/integrations/supabase/types';

type AccountUpdate = Database['public']['Tables']['accounts']['Update'];
type TransactionUpdate = Database['public']['Tables']['transactions']['Update'];
type LoanInsert = Database['public']['Tables']['loans']['Insert'];
type CustomCategoryInsert = Database['public']['Tables']['custom_categories']['Insert'];

export const useAccountMutations = (userId?: string) => {
  const queryClient = useQueryClient();

  const createAccount = useMutation({
    mutationFn: async ({ name, type }: { name: string; type: string }) => {
      if (!userId || !name.trim()) return;
      const { error } = await supabase.from('accounts').insert({
        name: name.trim(),
        type: type as 'wallet' | 'bank' | 'savings',
        user_id: userId,
      });
      if (error) throw error;
      await logActivity(userId, 'create', 'account', null, { name: name.trim(), type });
    },
    onError: () => toast.error('Não consegui criar a conta agora.'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      toast.success('Conta criada com sucesso.');
    },
  });

  const updateAccount = useMutation({
    mutationFn: async ({ id, name, type, linked_card_id }: { id: string; name: string; type: string; linked_card_id: string }) => {
      if (!userId) return;
      const updates: AccountUpdate = {
        name: name.trim(),
        type: type as 'wallet' | 'bank' | 'savings',
        linked_card_id: linked_card_id === 'none' ? null : linked_card_id,
      };
      const { error } = await supabase.from('accounts').update(updates).eq('id', id);
      if (error) throw error;
      await logActivity(userId, 'update', 'account', id, updates);
    },
    onError: () => toast.error('Erro ao atualizar a conta.'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      toast.success('Conta atualizada!');
    },
  });

  const deleteAccount = useMutation({
    mutationFn: async (id: string) => {
      if (!userId) return;
      const { error } = await supabase.from('accounts').delete().eq('id', id);
      if (error) throw error;
      await logActivity(userId, 'delete', 'account', id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      toast.success('Conta removida');
    },
  });

  return { createAccount, updateAccount, deleteAccount };
};

export const useTransactionMutations = (userId?: string) => {
  const queryClient = useQueryClient();

  const updateCategory = useMutation({
    mutationFn: async ({ id, category }: { id: string; category: string }) => {
      if (!userId) return;
      const { error } = await supabase.from('transactions').update({ category }).eq('id', id);
      if (error) throw error;
      await logActivity(userId, 'update', 'transaction', id, { category });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      toast.success('Categoria atualizada!');
    },
  });

  const updateTransaction = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: TransactionUpdate }) => {
      if (!userId) return;
      const { error } = await supabase.from('transactions').update(updates).eq('id', id);
      if (error) throw error;
      await logActivity(userId, 'update', 'transaction', id, updates);
    },
    onError: (e: Error) => toast.error(e.message || 'Erro ao atualizar lançamento.'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      toast.success('Lançamento atualizado!');
    },
  });

  const togglePrivate = useMutation({
    mutationFn: async ({ id, isPrivate }: { id: string; isPrivate: boolean }) => {
      if (!userId) return;
      const { error } = await supabase.from('transactions').update({ is_private: isPrivate }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      toast.success(vars.isPrivate ? 'Lançamento marcado como privado 🔒' : 'Lançamento visível para família 🔓');
    },
  });

  return { updateCategory, updateTransaction, togglePrivate };
};

export const useFinanceActions = (userId?: string) => {
  const queryClient = useQueryClient();

  const createCustomCategory = useMutation({
    mutationFn: async (name: string) => {
      if (!userId || !name.trim()) return;
      const cleanedName = name.trim().toLowerCase();
      const { error } = await supabase.from('custom_categories').insert({ user_id: userId, name: cleanedName } as CustomCategoryInsert);
      if (error) {
        if (error.code === '23505') throw new Error('Categoria já existe.');
        throw error;
      }
      return cleanedName;
    },
    onSuccess: (name) => {
      queryClient.invalidateQueries({ queryKey: ['custom_categories'] });
      toast.success(`Categoria "${name}" criada!`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createLoan = useMutation({
    mutationFn: async (loanData: Omit<LoanInsert, 'user_id'>) => {
      if (!userId) return;
      const { error } = await supabase.from('loans').insert({
        ...loanData,
        user_id: userId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['loans'] });
      toast.success('Empréstimo registrado!');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return { createCustomCategory, createLoan };
};
