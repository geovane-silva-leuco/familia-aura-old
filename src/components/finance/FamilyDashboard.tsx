import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Users, TrendingUp, TrendingDown, Lock, Wallet } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import { formatCurrency } from '@/lib/finance-dashboard';
import { Database } from '@/integrations/supabase/types';

type GroupRow = Database['public']['Tables']['groups']['Row'];

type Transaction = Database['public']['Tables']['transactions']['Row'];
type Account = Database['public']['Tables']['accounts']['Row'];

interface FamilyMember {
  user_id: string;
  profiles: {
    name: string | null;
    last_name: string | null;
    avatar_url: string | null;
  } | null;
}

export const FamilyDashboard = () => {
  const { user } = useAuth();

  // Check if user is in any family group
  const { data: familyMembers = [] } = useQuery({
    queryKey: ['family-members', user?.id],
    queryFn: async () => {
      // Get all family groups user belongs to
      const { data: myGroups } = await supabase
        .from('group_members')
        .select('group_id, groups!inner(type)')
        .eq('user_id', user!.id);

      const familyGroupIds = (myGroups || [])
        .filter((g) => (g.groups as unknown as GroupRow)?.type === 'family')
        .map((g) => g.group_id);

      if (familyGroupIds.length === 0) return [];

      // Get all members from those family groups
      const { data: members } = await supabase
        .from('group_members')
        .select('user_id, profiles!inner(name, last_name, avatar_url)')
        .in('group_id', familyGroupIds)
        .neq('user_id', user!.id);

      // Deduplicate by user_id
      const seen = new Set<string>();
      return (members as unknown as FamilyMember[] || []).filter((m) => {
        if (seen.has(m.user_id)) return false;
        seen.add(m.user_id);
        return true;
      });
    },
    enabled: !!user,
  });

  // Fetch family transactions (non-private, from family members)
  const { data: familyTransactions = [] } = useQuery({
    queryKey: ['family-transactions', user?.id, familyMembers.length],
    queryFn: async () => {
      if (familyMembers.length === 0) return [];
      const memberIds = familyMembers.map((m) => m.user_id);
      const { data } = await supabase
        .from('transactions')
        .select('*')
        .in('user_id', memberIds)
        .order('created_at', { ascending: false })
        .limit(50);
      return (data || []) as Transaction[];
    },
    enabled: !!user && familyMembers.length > 0,
  });

  // Fetch family accounts
  const { data: familyAccounts = [] } = useQuery({
    queryKey: ['family-accounts', user?.id, familyMembers.length],
    queryFn: async () => {
      if (familyMembers.length === 0) return [];
      const memberIds = familyMembers.map((m) => m.user_id);
      const { data } = await supabase
        .from('accounts')
        .select('*')
        .in('user_id', memberIds);
      return (data || []) as Account[];
    },
    enabled: !!user && familyMembers.length > 0,
  });

  // Fetch own data for unified view
  const { data: myAccounts = [] } = useQuery({
    queryKey: ['accounts', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('accounts').select('*').eq('user_id', user!.id);
      return (data || []) as Account[];
    },
    enabled: !!user,
  });

  const { data: myTransactions = [] } = useQuery({
    queryKey: ['my-transactions-family', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(50);
      return (data || []) as Transaction[];
    },
    enabled: !!user,
  });

  if (familyMembers.length === 0) return null;

  const allAccounts = [...myAccounts, ...familyAccounts];
  const totalFamilyBalance = allAccounts.reduce((s, a) => s + Number(a.balance), 0);

  // Combine non-private own + family transactions
  const myPublicTransactions = (myTransactions as Transaction[]).filter((t) => !t.is_private);
  const allTransactions = [...myPublicTransactions, ...(familyTransactions as Transaction[])]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 20);

  const familyIncome = allTransactions.filter(t => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
  const familyExpense = allTransactions.filter(t => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);

  const memberNameMap: Record<string, string> = {};
  familyMembers.forEach((m) => {
    memberNameMap[m.user_id] = m.profiles?.name || 'Membro';
  });
  memberNameMap[user!.id] = 'Você';

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <Card className="p-5 shadow-soft border-border bg-gradient-to-br from-primary/5 to-accent/5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Users className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">Dashboard Familiar</h2>
            <p className="text-xs text-muted-foreground">{familyMembers.length + 1} membros • Visão unificada</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-background p-3 text-center">
            <Wallet className="w-4 h-4 text-primary mx-auto mb-1" />
            <p className="text-xs text-muted-foreground">Saldo familiar</p>
            <p className="text-lg font-bold text-foreground">{formatCurrency(totalFamilyBalance)}</p>
          </div>
          <div className="rounded-xl bg-background p-3 text-center">
            <TrendingUp className="w-4 h-4 text-finance-positive mx-auto mb-1" />
            <p className="text-xs text-muted-foreground">Receitas</p>
            <p className="text-lg font-bold text-finance-positive">{formatCurrency(familyIncome)}</p>
          </div>
          <div className="rounded-xl bg-background p-3 text-center">
            <TrendingDown className="w-4 h-4 text-finance-negative mx-auto mb-1" />
            <p className="text-xs text-muted-foreground">Despesas</p>
            <p className="text-lg font-bold text-finance-negative">{formatCurrency(familyExpense)}</p>
          </div>
        </div>
      </Card>

      {/* Family members */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary/10 text-primary text-sm font-medium shrink-0">
          <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold">
            {user?.user_metadata?.name?.[0] || 'V'}
          </div>
          Você
        </div>
        {familyMembers.map((m) => (
          <div key={m.user_id} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-muted text-foreground text-sm font-medium shrink-0">
            <div className="w-7 h-7 rounded-full bg-accent/20 flex items-center justify-center text-xs font-bold text-accent">
              {m.profiles?.name?.[0]?.toUpperCase() || '?'}
            </div>
            {m.profiles?.name || 'Membro'}
          </div>
        ))}
      </div>

      {/* Recent family transactions */}
      <Card className="p-5 shadow-soft border-border">
        <h3 className="text-sm font-semibold text-foreground mb-3">Movimentações recentes da família</h3>
        {allTransactions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem movimentações compartilhadas.</p>
        ) : (
          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            {allTransactions.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between p-2 rounded-lg bg-muted">
                <div className="flex items-center gap-2">
                  {tx.type === 'income' ? <TrendingUp className="w-4 h-4 text-finance-positive" /> : <TrendingDown className="w-4 h-4 text-finance-negative" />}
                  <div>
                    <p className="text-sm font-medium text-foreground">{tx.description || tx.category || 'Lançamento'}</p>
                    <p className="text-xs text-muted-foreground">
                      {memberNameMap[tx.user_id] || 'Membro'} • {format(new Date(tx.created_at), 'dd/MM HH:mm')}
                    </p>
                  </div>
                </div>
                <span className={`text-sm font-semibold ${tx.type === 'income' ? 'text-finance-positive' : 'text-finance-negative'}`}>
                  {tx.type === 'income' ? '+' : '-'}{formatCurrency(Number(tx.amount))}
                </span>
              </div>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1">
          <Lock className="w-3 h-3" /> Transações marcadas como privadas não aparecem aqui.
        </p>
      </Card>
    </motion.div>
  );
};
