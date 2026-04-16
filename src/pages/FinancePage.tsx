import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Building2, CreditCard, Edit2, MessageCircle, PiggyBank, Plus, Sparkles, Wallet, X, Tag, Upload, Landmark, Lock, LockOpen } from 'lucide-react';
import { CreditCardTab } from '@/components/finance/CreditCardTab';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';

import { AdvancedFinanceDashboard } from '@/components/finance/AdvancedFinanceDashboard';
import { BasicFinanceDashboard } from '@/components/finance/BasicFinanceDashboard';
import { StatementUpload } from '@/components/finance/StatementUpload';
import ChatInterface from '@/components/ChatInterface';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import {
  buildFinanceDashboardData,
  formatCurrency,
  PERIOD_OPTIONS,
  TYPE_OPTIONS,
  type AccountRecord,
  type FinanceMode,
  type FinancePeriod,
  type FinanceTypeFilter,
  type TransactionRecord,
} from '@/lib/finance-dashboard';

const accountIcons: Record<string, any> = {
  bank: Building2,
  savings: PiggyBank,
  wallet: Wallet,
};

const DEFAULT_CATEGORIES = [
  'alimentação', 'transporte', 'moradia', 'saúde', 'educação',
  'streaming', 'combustível', 'utilidades', 'lazer', 'vestuário',
  'transferência', 'salário', 'investimento', 'empréstimo', 'taxas',
  'pix com cartão', 'outros',
];

const FinancePage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [mode, setMode] = useState<FinanceMode>('advanced');
  const [period, setPeriod] = useState<FinancePeriod>('month');
  const [typeFilter, setTypeFilter] = useState<FinanceTypeFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedAccountId, setSelectedAccountId] = useState('all');
  const [customFrom, setCustomFrom] = useState(format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd'));
  const [customTo, setCustomTo] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [accountName, setAccountName] = useState('');
  const [accountType, setAccountType] = useState('wallet');
  const [activeTab, setActiveTab] = useState('dashboard');

  // Edit account state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('wallet');
  const [editLinkedCard, setEditLinkedCard] = useState<string>('none');

  // Edit transaction state
  const [editTxDialogOpen, setEditTxDialogOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [editTxCategory, setEditTxCategory] = useState('');
  const [editTxAmount, setEditTxAmount] = useState('');
  const [editTxDescription, setEditTxDescription] = useState('');
  const [editTxPrivate, setEditTxPrivate] = useState(false);
  // Transaction tab filters
  const [txFilterType, setTxFilterType] = useState('all');
  const [txFilterCategory, setTxFilterCategory] = useState('all');
  const [txFilterAccount, setTxFilterAccount] = useState('all');
  const [txFilterSearch, setTxFilterSearch] = useState('');
  const [txFilterMinValue, setTxFilterMinValue] = useState('');
  const [txFilterMaxValue, setTxFilterMaxValue] = useState('');
  const [txFilterDateFrom, setTxFilterDateFrom] = useState('');
  const [txFilterDateTo, setTxFilterDateTo] = useState('');
  // New category state
  const [newCategoryDialogOpen, setNewCategoryDialogOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryContext, setNewCategoryContext] = useState<'filter' | 'editTx'>('editTx');

  // Loan state
  const [loanDialogOpen, setLoanDialogOpen] = useState(false);
  const [loanDescription, setLoanDescription] = useState('');
  const [loanTotalAmount, setLoanTotalAmount] = useState('');
  const [loanInterestRate, setLoanInterestRate] = useState('');
  const [loanAccountId, setLoanAccountId] = useState('none');
  const [loanInstallments, setLoanInstallments] = useState('1');
  const [loanInstallmentAmount, setLoanInstallmentAmount] = useState('');
  const [loanType, setLoanType] = useState<'traditional' | 'pix_cartao'>('traditional');
  const [loanCalcMode, setLoanCalcMode] = useState<'rate' | 'installment'>('rate');

  // Custom categories query
  const { data: customCategories = [] } = useQuery({
    queryKey: ['custom_categories', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('custom_categories').select('name').eq('user_id', user!.id).order('name');
      return (data || []).map((c: any) => c.name as string);
    },
    enabled: !!user,
  });




  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('accounts').select('*').eq('user_id', user!.id).order('created_at');
      if (error) throw error;
      return (data || []) as AccountRecord[];
    },
    enabled: !!user,
  });

  const { data: creditCards = [] } = useQuery({
    queryKey: ['credit_cards', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('credit_cards').select('*').eq('user_id', user!.id).order('name');
      if (error) throw error;
      return data || [];
    },
    enabled: !!user,
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['transactions', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data || []) as TransactionRecord[];
    },
    enabled: !!user,
  });

  const allCategories = useMemo(() => {
    const mergedSet = new Set(DEFAULT_CATEGORIES.map(c => c.toLowerCase()));
    customCategories.forEach(c => mergedSet.add(c.toLowerCase()));
    const sorted = Array.from(mergedSet).sort((a, b) => a.localeCompare(b, 'pt-BR'));

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const recentTxs = transactions.filter(t => new Date(t.created_at) >= thirtyDaysAgo && t.category);
    const freq: Record<string, number> = {};
    recentTxs.forEach(t => {
      const cat = (t.category as string).toLowerCase();
      freq[cat] = (freq[cat] || 0) + 1;
    });
    const top3 = Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([cat]) => cat)
      .filter(cat => sorted.includes(cat));

    const rest = sorted.filter(c => !top3.includes(c));
    return [...top3, ...rest];
  }, [customCategories, transactions]);

  // Loans query
  const { data: loans = [] } = useQuery({
    queryKey: ['loans', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('loans').select('*').eq('user_id', user!.id).eq('is_active', true).order('created_at', { ascending: false });
      return data || [];
    },
    enabled: !!user,
  });

  const createAccount = useMutation({
    mutationFn: async () => {
      if (!user || !accountName.trim()) return;
      const { error } = await supabase.from('accounts').insert({
        name: accountName.trim(),
        type: accountType as 'wallet' | 'bank' | 'savings',
        user_id: user.id,
      });
      if (error) throw error;
      await logActivity(user.id, 'create', 'account', null, { name: accountName.trim(), type: accountType });
    },
    onError: () => toast.error('Não consegui criar a conta agora.'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      setAccountName('');
      setAccountType('wallet');
      setDialogOpen(false);
      toast.success('Conta criada com sucesso.');
    },
  });

  const updateAccount = useMutation({
    mutationFn: async () => {
      if (!editingAccount || !user) return;
      const updates: any = {
        name: editName.trim(),
        type: editType as 'wallet' | 'bank' | 'savings',
        linked_card_id: editLinkedCard === 'none' ? null : editLinkedCard,
      };
      const { error } = await supabase.from('accounts').update(updates).eq('id', editingAccount.id);
      if (error) throw error;
      await logActivity(user.id, 'update', 'account', editingAccount.id, updates);
    },
    onError: () => toast.error('Erro ao atualizar a conta.'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      setEditDialogOpen(false);
      setEditingAccount(null);
      toast.success('Conta atualizada!');
    },
  });

  const openEditDialog = (account: AccountRecord) => {
    setEditingAccount(account);
    setEditName(account.name);
    setEditType(account.type);
    setEditLinkedCard((account as any).linked_card_id || 'none');
    setEditDialogOpen(true);
  };

  const updateCategory = useMutation({
    mutationFn: async ({ id, category }: { id: string; category: string }) => {
      const { error } = await supabase.from('transactions').update({ category } as any).eq('id', id);
      if (error) throw error;
      await logActivity(user!.id, 'update', 'transaction', id, { category });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      toast.success('Categoria atualizada!');
    },
  });

  const updateTransaction = useMutation({
    mutationFn: async () => {
      if (!editingTx || !user) return;
      const isFromImport = (editingTx as any).source === 'import' || (editingTx as any).source === 'upload';
      const updates: any = {
        category: editTxCategory || null,
        description: editTxDescription.trim() || null,
        is_private: editTxPrivate,
      };
      if (!isFromImport) {
        updates.amount = parseFloat(editTxAmount);
        if (isNaN(updates.amount) || updates.amount <= 0) throw new Error('Valor inválido');
      }

      const { error } = await supabase.from('transactions').update(updates).eq('id', editingTx.id);
      if (error) throw error;
      await logActivity(user.id, 'update', 'transaction', editingTx.id, updates);
    },
    onError: (e: any) => toast.error(e.message || 'Erro ao atualizar lançamento.'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      setEditTxDialogOpen(false);
      setEditingTx(null);
      toast.success('Lançamento atualizado!');

      // If category was empréstimo, prompt loan dialog
      if (editTxCategory === 'empréstimo') {
        setLoanDialogOpen(true);
      }
    },
  });

  const openEditTxDialog = (tx: TransactionRecord) => {
    setEditingTx(tx);
    setEditTxCategory(tx.category || '');
    setEditTxAmount(String(tx.amount));
    setEditTxDescription(tx.description || '');
    setEditTxPrivate((tx as any).is_private || false);
    setEditTxDialogOpen(true);
  };

  const togglePrivate = useMutation({
    mutationFn: async ({ id, isPrivate }: { id: string; isPrivate: boolean }) => {
      const { error } = await supabase.from('transactions').update({ is_private: isPrivate } as any).eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      toast.success(vars.isPrivate ? 'Lançamento marcado como privado 🔒' : 'Lançamento visível para família 🔓');
    },
  });

  const createCustomCategory = useMutation({
    mutationFn: async () => {
      if (!user || !newCategoryName.trim()) return;
      const name = newCategoryName.trim().toLowerCase();
      const { error } = await supabase.from('custom_categories').insert({ user_id: user.id, name } as any);
      if (error) {
        if (error.code === '23505') throw new Error('Categoria já existe.');
        throw error;
      }
      return name;
    },
    onSuccess: (name) => {
      queryClient.invalidateQueries({ queryKey: ['custom_categories'] });
      toast.success(`Categoria "${name}" criada!`);
      if (newCategoryContext === 'editTx' && name) {
        setEditTxCategory(name);
      }
      setNewCategoryName('');
      setNewCategoryDialogOpen(false);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const createLoan = useMutation({
    mutationFn: async () => {
      if (!user || !loanDescription.trim() || !loanTotalAmount) return;
      const totalAmount = parseFloat(loanTotalAmount);
      if (isNaN(totalAmount) || totalAmount <= 0) throw new Error('Valor total inválido');
      const installments = Math.max(parseInt(loanInstallments) || 1, 1);
      let interestRate = 0;
      let installmentAmount = 0;

      if (loanType === 'pix_cartao') {
        // Pix com cartão: always 1 installment, the interest is the fee
        interestRate = parseFloat(loanInterestRate) || 0;
        installmentAmount = totalAmount + (totalAmount * interestRate / 100);
      } else if (loanCalcMode === 'rate') {
        interestRate = parseFloat(loanInterestRate) || 0;
        const totalWithInterest = totalAmount * (1 + interestRate / 100);
        installmentAmount = installments > 0 ? totalWithInterest / installments : totalWithInterest;
      } else {
        // calc from installment amount
        installmentAmount = parseFloat(loanInstallmentAmount) || 0;
        const totalPaid = installmentAmount * installments;
        interestRate = totalAmount > 0 ? ((totalPaid - totalAmount) / totalAmount) * 100 : 0;
      }

      const { error } = await supabase.from('loans').insert({
        user_id: user.id,
        description: loanDescription.trim(),
        total_amount: totalAmount,
        interest_rate: interestRate,
        account_id: loanAccountId === 'none' ? null : loanAccountId,
        installments: loanType === 'pix_cartao' ? 1 : installments,
        installment_amount: installmentAmount,
        loan_type: loanType,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['loans'] });
      toast.success('Empréstimo registrado!');
      setLoanDialogOpen(false);
      setLoanDescription('');
      setLoanTotalAmount('');
      setLoanInterestRate('');
      setLoanAccountId('none');
      setLoanInstallments('1');
      setLoanInstallmentAmount('');
      setLoanType('traditional');
      setLoanCalcMode('rate');
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteAccount = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('accounts').delete().eq('id', id);
      if (error) throw error;
      await logActivity(user!.id, 'delete', 'account', id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      toast.success('Conta removida');
    },
  });

  const dashboardData = useMemo(
    () =>
      buildFinanceDashboardData(accounts, transactions, {
        accountId: selectedAccountId,
        category: selectedCategory,
        from: customFrom,
        period,
        to: customTo,
        type: typeFilter,
      }),
    [accounts, customFrom, customTo, period, selectedAccountId, selectedCategory, transactions, typeFilter],
  );

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((account) => [account.id, account.name])),
    [accounts],
  );

  const uncategorizedTxs = transactions.filter(t => !t.category);

  // Loan summary for dashboard
  const loanSummary = useMemo(() => {
    const totalOwed = loans.reduce((s: number, l: any) => s + Number(l.total_amount) - Number(l.paid_amount), 0);
    const totalPaid = loans.reduce((s: number, l: any) => s + Number(l.paid_amount), 0);
    const totalInterest = loans.reduce((s: number, l: any) => {
      const rate = Number(l.interest_rate) / 100;
      return s + (Number(l.total_amount) * rate);
    }, 0);
    return { totalOwed, totalPaid, totalInterest, count: loans.length };
  }, [loans]);

  // Calculate paid amount for loans from transactions with category 'empréstimo'
  const loanTransactions = transactions.filter(t => t.category === 'empréstimo' && t.type === 'expense');
  const totalLoanPayments = loanTransactions.reduce((s, t) => s + Number(t.amount), 0);

  // Taxas summary (taxas category + pix com cartão fees)
  const taxasSummary = useMemo(() => {
    const taxaTxs = transactions.filter(t => t.category === 'taxas' && t.type === 'expense');
    const pixCartaoTxs = transactions.filter(t => t.category === 'pix com cartão' && t.type === 'expense');
    const totalTaxas = taxaTxs.reduce((s, t) => s + Number(t.amount), 0);
    const totalPixCartao = pixCartaoTxs.reduce((s, t) => s + Number(t.amount), 0);
    const loanFees = loans.reduce((s: number, l: any) => {
      const rate = Number(l.interest_rate) / 100;
      return s + (Number(l.total_amount) * rate);
    }, 0);
    return { totalTaxas, totalPixCartao, loanFees, total: totalTaxas + totalPixCartao + loanFees };
  }, [transactions, loans]);

  return (
    <div className="relative h-full overflow-hidden bg-background">
      <div className="h-full overflow-y-auto px-3 py-4 sm:px-4 md:px-6 md:py-6">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 sm:gap-5">

          {/* Header */}
          <section className="rounded-2xl sm:rounded-[2rem] border border-border/70 bg-card/95 p-4 sm:p-5 shadow-analytic backdrop-blur md:p-6">
            <div className="flex flex-col gap-3 sm:gap-5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-finance-neutral" />
                    Financeiro
                  </div>
                  <h1 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-foreground">Financeiro</h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <StatementUpload />
                  <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                    <DialogTrigger asChild>
                      <Button className="rounded-xl gradient-primary text-primary-foreground" size="sm">
                        <Plus className="h-4 w-4" /> Nova conta
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader><DialogTitle>Criar conta financeira</DialogTitle></DialogHeader>
                      <div className="mt-4 space-y-4">
                        <div className="space-y-2">
                          <Label>Nome da conta</Label>
                          <Input onChange={(e) => setAccountName(e.target.value)} placeholder="Ex: Nubank" value={accountName} />
                        </div>
                        <div className="space-y-2">
                          <Label>Tipo</Label>
                          <Select onValueChange={setAccountType} value={accountType}>
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="wallet">Carteira</SelectItem>
                              <SelectItem value="bank">Banco</SelectItem>
                              <SelectItem value="savings">Caixinha</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <Button className="w-full gradient-primary text-primary-foreground" onClick={() => createAccount.mutate()} disabled={createAccount.isPending || !accountName.trim()}>
                          {createAccount.isPending ? 'Criando...' : 'Criar conta'}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>

              {/* Tabs: Dashboard / Contas / Lançamentos / Empréstimos */}
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-5 max-w-2xl">
                  <TabsTrigger value="dashboard" className="text-xs sm:text-sm">Dashboard</TabsTrigger>
                  <TabsTrigger value="accounts" className="text-xs sm:text-sm">Contas</TabsTrigger>
                  <TabsTrigger value="cards" className="text-xs sm:text-sm">Cartões</TabsTrigger>
                  <TabsTrigger value="transactions" className="text-xs sm:text-sm">Lançamentos</TabsTrigger>
                  <TabsTrigger value="loans" className="text-xs sm:text-sm">Empréstimos</TabsTrigger>
                </TabsList>

                {/* Dashboard Tab */}
                <TabsContent value="dashboard" className="mt-4 space-y-4">
                  {/* Filters */}
                  <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-3">
                      <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Período</p>
                      <Select onValueChange={(v) => setPeriod(v as FinancePeriod)} value={period}>
                        <SelectTrigger className="mt-1.5 rounded-lg border-border/70 bg-background text-xs sm:text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {PERIOD_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-3">
                      <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Categoria</p>
                      <Select onValueChange={setSelectedCategory} value={selectedCategory}>
                        <SelectTrigger className="mt-1.5 rounded-lg border-border/70 bg-background text-xs sm:text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todas</SelectItem>
                          {dashboardData.categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-3">
                      <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Conta</p>
                      <Select onValueChange={setSelectedAccountId} value={selectedAccountId}>
                        <SelectTrigger className="mt-1.5 rounded-lg border-border/70 bg-background text-xs sm:text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todas</SelectItem>
                          {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-3">
                      <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Tipo</p>
                      <Select onValueChange={(v) => setTypeFilter(v as FinanceTypeFilter)} value={typeFilter}>
                        <SelectTrigger className="mt-1.5 rounded-lg border-border/70 bg-background text-xs sm:text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {TYPE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Loan summary card in dashboard */}
                  {loanSummary.count > 0 && (
                    <Card className="rounded-2xl border border-border/70 bg-card/95 p-4 shadow-soft">
                      <div className="flex items-center gap-2 mb-3">
                        <Landmark className="h-4 w-4 text-finance-neutral" />
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Empréstimos ativos</p>
                      </div>
                      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
                        <div>
                          <p className="text-xs text-muted-foreground">Total a pagar</p>
                          <p className="text-lg font-extrabold text-finance-negative">{formatCurrency(loanSummary.totalOwed)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Já pago (lançamentos)</p>
                          <p className="text-lg font-extrabold text-finance-positive">{formatCurrency(totalLoanPayments)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Juros estimados</p>
                          <p className="text-lg font-extrabold text-accent">{formatCurrency(loanSummary.totalInterest)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Empréstimos</p>
                          <p className="text-lg font-extrabold text-foreground">{loanSummary.count}</p>
                        </div>
                      </div>
                    </Card>
                  )}

                  {/* Taxas summary card */}
                  {taxasSummary.total > 0 && (
                    <Card className="rounded-2xl border border-border/70 bg-card/95 p-4 shadow-soft">
                      <div className="flex items-center gap-2 mb-3">
                        <CreditCard className="h-4 w-4 text-accent" />
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Taxas e custos</p>
                      </div>
                      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
                        <div>
                          <p className="text-xs text-muted-foreground">Total taxas</p>
                          <p className="text-lg font-extrabold text-finance-negative">{formatCurrency(taxasSummary.total)}</p>
                        </div>
                        {taxasSummary.totalTaxas > 0 && (
                          <div>
                            <p className="text-xs text-muted-foreground">Taxas bancárias</p>
                            <p className="text-lg font-extrabold text-foreground">{formatCurrency(taxasSummary.totalTaxas)}</p>
                          </div>
                        )}
                        {taxasSummary.totalPixCartao > 0 && (
                          <div>
                            <p className="text-xs text-muted-foreground">Pix com Cartão</p>
                            <p className="text-lg font-extrabold text-foreground">{formatCurrency(taxasSummary.totalPixCartao)}</p>
                          </div>
                        )}
                        {taxasSummary.loanFees > 0 && (
                          <div>
                            <p className="text-xs text-muted-foreground">Juros empréstimos</p>
                            <p className="text-lg font-extrabold text-foreground">{formatCurrency(taxasSummary.loanFees)}</p>
                          </div>
                        )}
                      </div>
                    </Card>
                  )}

                  {/* Mode toggle + summary */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="inline-flex rounded-xl border border-border/70 bg-background p-1 shadow-soft">
                      <Button className="rounded-lg text-xs" onClick={() => setMode('basic')} size="sm" variant={mode === 'basic' ? 'default' : 'ghost'}>Básico</Button>
                      <Button
                        className={`rounded-lg text-xs ${mode === 'advanced' ? 'gradient-analytic text-primary-foreground hover:opacity-95' : ''}`}
                        onClick={() => setMode('advanced')}
                        size="sm"
                        variant={mode === 'advanced' ? 'default' : 'ghost'}
                      >Avançado BI</Button>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 px-4 py-2">
                      <span className="text-xs text-muted-foreground mr-2">Saldo:</span>
                      <span className="text-lg font-extrabold text-foreground">{formatCurrency(dashboardData.summary.balance)}</span>
                    </div>
                  </div>

                  {mode === 'basic' ? (
                    <BasicFinanceDashboard expenses={dashboardData.summary.expenses} net={dashboardData.summary.net} revenue={dashboardData.summary.revenue} series={dashboardData.lineSeries} />
                  ) : (
                    <AdvancedFinanceDashboard
                      bestPeriod={dashboardData.bestPeriod}
                      channelSeries={dashboardData.channelSeries}
                      insights={dashboardData.insights}
                      kpis={dashboardData.kpis}
                      lineSeries={dashboardData.lineSeries}
                      marginSeries={dashboardData.marginSeries}
                      ranking={dashboardData.ranking}
                      worstPeriod={dashboardData.worstPeriod}
                      waterfallData={dashboardData.waterfallData}
                      heatmapData={dashboardData.heatmapData}
                      paretoData={dashboardData.paretoData}
                      runningTotalData={dashboardData.runningTotalData}
                      advancedKpis={dashboardData.advancedKpis}
                    />
                  )}
                </TabsContent>

                {/* Accounts Tab */}
                <TabsContent value="accounts" className="mt-4">
                  {accounts.length === 0 ? (
                    <Card className="p-8 text-center border-dashed">
                      <Wallet className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
                      <p className="text-muted-foreground">Nenhuma conta criada. Clique em "Nova conta" para começar.</p>
                    </Card>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {accounts.map((account) => {
                        const Icon = accountIcons[account.type] || Wallet;
                        const linkedCard = creditCards.find(c => c.id === (account as any).linked_card_id);
                        return (
                          <Card key={account.id} className="rounded-2xl border border-border/70 bg-card/95 p-4 shadow-soft">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-finance-neutral">
                                  <Icon className="h-5 w-5" />
                                </div>
                                <div>
                                  <p className="text-sm font-semibold text-foreground">{account.name}</p>
                                  <p className="text-xs text-muted-foreground">{account.type === 'wallet' ? 'Carteira' : account.type === 'bank' ? 'Banco' : 'Caixinha'}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1">
                                <button onClick={() => openEditDialog(account)} className="text-muted-foreground hover:text-primary p-1 rounded-lg hover:bg-muted transition-colors">
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button onClick={() => deleteAccount.mutate(account.id)} className="text-muted-foreground hover:text-destructive p-1 rounded-lg hover:bg-muted transition-colors">
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                            {linkedCard && (
                              <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                                <CreditCard className="h-3 w-3" />
                                <span>{linkedCard.name}</span>
                              </div>
                            )}
                            <p className={`mt-2 text-2xl font-extrabold ${Number(account.balance) >= 0 ? 'text-finance-positive' : 'text-finance-negative'}`}>
                              {formatCurrency(Number(account.balance))}
                            </p>
                          </Card>
                        );
                      })}
                    </div>
                  )}

                  {/* Edit Account Dialog */}
                  <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
                    <DialogContent>
                      <DialogHeader><DialogTitle>Editar conta</DialogTitle></DialogHeader>
                      <div className="mt-4 space-y-4">
                        <div className="space-y-2">
                          <Label>Nome da conta</Label>
                          <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Ex: Nubank" />
                        </div>
                        <div className="space-y-2">
                          <Label>Tipo</Label>
                          <Select onValueChange={setEditType} value={editType}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="wallet">Carteira</SelectItem>
                              <SelectItem value="bank">Banco</SelectItem>
                              <SelectItem value="savings">Caixinha</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Cartão vinculado</Label>
                          <Select onValueChange={setEditLinkedCard} value={editLinkedCard}>
                            <SelectTrigger><SelectValue placeholder="Nenhum" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Nenhum</SelectItem>
                              {creditCards.map(card => (
                                <SelectItem key={card.id} value={card.id}>
                                  {card.name}{card.bank ? ` (${card.bank})` : ''}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-muted-foreground">Vincule um cartão de crédito a esta conta</p>
                        </div>
                        <Button className="w-full gradient-primary text-primary-foreground" onClick={() => updateAccount.mutate()} disabled={!editName.trim()}>
                          Salvar alterações
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </TabsContent>

                {/* Cards Tab */}
                <TabsContent value="cards" className="mt-4">
                  <CreditCardTab />
                </TabsContent>

                {/* Transactions Tab */}
                <TabsContent value="transactions" className="mt-4 space-y-3">
                  {/* Filters */}
                  <div className="grid gap-2 grid-cols-2 md:grid-cols-4">
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground mb-1">Tipo</p>
                      <Select value={txFilterType} onValueChange={setTxFilterType}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todos</SelectItem>
                          <SelectItem value="income">Receitas</SelectItem>
                          <SelectItem value="expense">Despesas</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground mb-1">Categoria</p>
                      <Select value={txFilterCategory} onValueChange={setTxFilterCategory}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todas</SelectItem>
                          <SelectItem value="sem_categoria">Sem categoria</SelectItem>
                          {allCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground mb-1">Conta</p>
                      <Select value={txFilterAccount} onValueChange={setTxFilterAccount}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todas</SelectItem>
                          {accounts.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground mb-1">Valor mín.</p>
                      <Input className="h-8 text-xs" type="number" placeholder="0,00" value={txFilterMinValue} onChange={e => setTxFilterMinValue(e.target.value)} />
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground mb-1">Valor máx.</p>
                      <Input className="h-8 text-xs" type="number" placeholder="999999" value={txFilterMaxValue} onChange={e => setTxFilterMaxValue(e.target.value)} />
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground mb-1">Buscar</p>
                      <Input className="h-8 text-xs" placeholder="Descrição..." value={txFilterSearch} onChange={e => setTxFilterSearch(e.target.value)} />
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground mb-1">Data de</p>
                      <Input className="h-8 text-xs" type="date" value={txFilterDateFrom} onChange={e => setTxFilterDateFrom(e.target.value)} />
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/35 p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground mb-1">Data até</p>
                      <Input className="h-8 text-xs" type="date" value={txFilterDateTo} onChange={e => setTxFilterDateTo(e.target.value)} />
                    </div>
                  </div>

                  {uncategorizedTxs.length > 0 && (
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-accent/10 text-sm">
                      <Tag className="w-4 h-4 text-accent flex-shrink-0" />
                      <span className="text-muted-foreground">
                        <strong>{uncategorizedTxs.length}</strong> lançamentos sem categoria. Classifique abaixo ou peça à Aura.
                      </span>
                    </div>
                  )}

                  {/* Transaction list */}
                  <div className="space-y-2">
                    {(() => {
                      const sorted = [...transactions].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
                      const filtered = sorted.filter(tx => {
                        if (txFilterType !== 'all' && tx.type !== txFilterType) return false;
                        if (txFilterCategory === 'sem_categoria' && tx.category) return false;
                        if (txFilterCategory !== 'all' && txFilterCategory !== 'sem_categoria' && tx.category !== txFilterCategory) return false;
                        if (txFilterAccount !== 'all' && tx.account_id !== txFilterAccount) return false;
                        if (txFilterSearch && !(tx.description || '').toLowerCase().includes(txFilterSearch.toLowerCase())) return false;
                        const absAmount = Math.abs(Number(tx.amount));
                        if (txFilterMinValue && absAmount < parseFloat(txFilterMinValue)) return false;
                        if (txFilterMaxValue && absAmount > parseFloat(txFilterMaxValue)) return false;
                        if (txFilterDateFrom) {
                          const txDate = tx.created_at.slice(0, 10);
                          if (txDate < txFilterDateFrom) return false;
                        }
                        if (txFilterDateTo) {
                          const txDate = tx.created_at.slice(0, 10);
                          if (txDate > txFilterDateTo) return false;
                        }
                        return true;
                      });
                      if (filtered.length === 0) {
                        return (
                          <Card className="p-8 text-center border-dashed">
                            <p className="text-muted-foreground">Nenhuma transação encontrada com os filtros atuais.</p>
                          </Card>
                        );
                      }
                      return filtered.map((tx) => {
                        const txSource = (tx as any).source || 'manual';
                        const isFromImport = txSource === 'import' || txSource === 'upload';
                        return (
                        <div key={tx.id} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-xl bg-muted/35 px-3 py-3 text-sm border border-border/40">
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-foreground truncate">{tx.description || 'Sem descrição'}</p>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span>{format(new Date(tx.created_at), 'dd/MM/yyyy HH:mm')}</span>
                              <span>·</span>
                              <span>{accountMap[tx.account_id] || 'Conta'}</span>
                              {isFromImport && (
                                <span className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-medium">extrato</span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {tx.category && (
                              <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{tx.category}</span>
                            )}
                            {(tx as any).is_private && (
                              <span className="text-xs px-1.5 py-0.5 rounded bg-accent/10 text-accent" title="Privado">
                                <Lock className="h-3 w-3 inline" />
                              </span>
                            )}
                            <span className={`font-bold whitespace-nowrap ${tx.type === 'income' ? 'text-finance-positive' : 'text-finance-negative'}`}>
                              {tx.type === 'income' ? '+' : '-'}{formatCurrency(Number(tx.amount))}
                            </span>
                            <button
                              onClick={() => togglePrivate.mutate({ id: tx.id, isPrivate: !(tx as any).is_private })}
                              className={`p-1 rounded-lg hover:bg-muted transition-colors ${(tx as any).is_private ? 'text-accent' : 'text-muted-foreground hover:text-accent'}`}
                              title={(tx as any).is_private ? 'Tornar visível para família' : 'Marcar como privado'}
                            >
                              {(tx as any).is_private ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
                            </button>
                            <button onClick={() => openEditTxDialog(tx)} className="text-muted-foreground hover:text-primary p-1 rounded-lg hover:bg-muted transition-colors">
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        );
                      });
                    })()}
                  </div>

                  {/* Edit Transaction Dialog */}
                  <Dialog open={editTxDialogOpen} onOpenChange={setEditTxDialogOpen}>
                    <DialogContent>
                      <DialogHeader><DialogTitle>Editar lançamento</DialogTitle></DialogHeader>
                      {editingTx && (
                        <div className="mt-4 space-y-4">
                          <div className="space-y-2">
                            <Label>Descrição</Label>
                            <Input value={editTxDescription} onChange={(e) => setEditTxDescription(e.target.value)} />
                          </div>
                          <div className="space-y-2">
                            <Label>Categoria</Label>
                            <Select onValueChange={setEditTxCategory} value={editTxCategory}>
                              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                              <SelectContent>
                                {allCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                              </SelectContent>
                            </Select>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="gap-1 text-xs mt-1"
                              onClick={() => { setNewCategoryContext('editTx'); setNewCategoryDialogOpen(true); }}
                            >
                              <Plus className="h-3 w-3" /> Criar categoria
                            </Button>
                          </div>
                          {editTxCategory === 'empréstimo' && (
                            <div className="p-3 rounded-xl bg-accent/10 text-xs text-muted-foreground">
                              <Landmark className="h-3.5 w-3.5 inline mr-1 text-accent" />
                              Ao salvar, será solicitado o registro do empréstimo com valor total e juros.
                            </div>
                          )}
                          <div className="space-y-2">
                            <Label>Valor (R$)</Label>
                            {((editingTx as any).source === 'import' || (editingTx as any).source === 'upload') ? (
                              <div>
                                <Input value={editTxAmount} disabled className="bg-muted" />
                                <p className="text-xs text-muted-foreground mt-1">Valor de extrato não pode ser alterado</p>
                              </div>
                            ) : (
                              <Input type="number" step="0.01" value={editTxAmount} onChange={(e) => setEditTxAmount(e.target.value)} />
                            )}
                          </div>
                          <div className="flex items-center justify-between p-3 rounded-xl border border-border/60 bg-muted/20">
                            <div className="flex items-center gap-2">
                              {editTxPrivate ? <Lock className="h-4 w-4 text-accent" /> : <LockOpen className="h-4 w-4 text-muted-foreground" />}
                              <div>
                                <p className="text-sm font-medium text-foreground">Privado</p>
                                <p className="text-xs text-muted-foreground">Não compartilhar com a família</p>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant={editTxPrivate ? 'default' : 'outline'}
                              size="sm"
                              className={editTxPrivate ? 'gradient-primary text-primary-foreground' : ''}
                              onClick={() => setEditTxPrivate(!editTxPrivate)}
                            >
                              {editTxPrivate ? '🔒 Privado' : '🔓 Visível'}
                            </Button>
                          </div>
                          <Button className="w-full gradient-primary text-primary-foreground" onClick={() => updateTransaction.mutate()}>
                            Salvar alterações
                          </Button>
                        </div>
                      )}
                    </DialogContent>
                  </Dialog>
                </TabsContent>

                {/* Loans Tab */}
                <TabsContent value="loans" className="mt-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-foreground">Empréstimos</h2>
                    <Button size="sm" className="gap-1 gradient-primary text-primary-foreground" onClick={() => setLoanDialogOpen(true)}>
                      <Plus className="h-4 w-4" /> Novo empréstimo
                    </Button>
                  </div>

                  {/* Loan summary */}
                  {loanSummary.count > 0 && (
                    <div className="grid gap-3 grid-cols-2 md:grid-cols-3">
                      <Card className="rounded-2xl border border-border/70 bg-card/95 p-4 shadow-soft">
                        <p className="text-xs text-muted-foreground">Saldo devedor total</p>
                        <p className="text-2xl font-extrabold text-finance-negative">{formatCurrency(loanSummary.totalOwed)}</p>
                      </Card>
                      <Card className="rounded-2xl border border-border/70 bg-card/95 p-4 shadow-soft">
                        <p className="text-xs text-muted-foreground">Pago (lançamentos)</p>
                        <p className="text-2xl font-extrabold text-finance-positive">{formatCurrency(totalLoanPayments)}</p>
                      </Card>
                      <Card className="rounded-2xl border border-border/70 bg-card/95 p-4 shadow-soft">
                        <p className="text-xs text-muted-foreground">Juros estimados</p>
                        <p className="text-2xl font-extrabold text-accent">{formatCurrency(loanSummary.totalInterest)}</p>
                      </Card>
                    </div>
                  )}

                  {/* Loan list */}
                  {loans.length === 0 ? (
                    <Card className="p-8 text-center border-dashed">
                      <Landmark className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
                      <p className="text-muted-foreground">Nenhum empréstimo registrado.</p>
                    </Card>
                  ) : (
                    <div className="space-y-3">
                      {loans.map((loan: any) => {
                        const remaining = Number(loan.total_amount) - Number(loan.paid_amount);
                        const interest = Number(loan.total_amount) * (Number(loan.interest_rate) / 100);
                        const pct = Number(loan.total_amount) > 0 ? (Number(loan.paid_amount) / Number(loan.total_amount)) * 100 : 0;
                        return (
                          <Card key={loan.id} className="rounded-2xl border border-border/70 bg-card/95 p-4 shadow-soft">
                            <div className="flex items-center justify-between mb-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="font-semibold text-foreground">{loan.description}</p>
                                  {loan.loan_type === 'pix_cartao' && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent/15 text-accent font-medium">Pix Cartão</span>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  {loan.loan_type === 'pix_cartao'
                                    ? `Taxa: ${Number(loan.interest_rate).toFixed(1)}%`
                                    : `Juros: ${Number(loan.interest_rate).toFixed(1)}% · ${loan.installments || 1}x de ${formatCurrency(Number(loan.installment_amount || 0))}`
                                  }
                                  {' · '}{format(new Date(loan.created_at), 'dd/MM/yyyy')}
                                </p>
                              </div>
                              <span className="text-lg font-extrabold text-finance-negative">{formatCurrency(remaining)}</span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(pct, 100)}%` }} />
                            </div>
                            <div className="flex justify-between mt-1 text-xs text-muted-foreground">
                              <span>Pago: {formatCurrency(Number(loan.paid_amount))}</span>
                              <span>Total: {formatCurrency(Number(loan.total_amount))}</span>
                              {interest > 0 && <span>Juros: {formatCurrency(interest)}</span>}
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          </section>
        </div>
      </div>

      {/* New Category Dialog */}
      <Dialog open={newCategoryDialogOpen} onOpenChange={setNewCategoryDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Criar nova categoria</DialogTitle></DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <Label>Nome da categoria</Label>
              <Input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Ex: assinatura, pet, doação"
                onKeyDown={(e) => e.key === 'Enter' && createCustomCategory.mutate()}
              />
            </div>
            <Button
              className="w-full gradient-primary text-primary-foreground"
              onClick={() => createCustomCategory.mutate()}
              disabled={!newCategoryName.trim() || createCustomCategory.isPending}
            >
              Criar categoria
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Loan Dialog */}
      <Dialog open={loanDialogOpen} onOpenChange={setLoanDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Registrar empréstimo</DialogTitle></DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select onValueChange={(v: 'traditional' | 'pix_cartao') => setLoanType(v)} value={loanType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="traditional">Empréstimo / Financiamento</SelectItem>
                  <SelectItem value="pix_cartao">Pix com Cartão</SelectItem>
                </SelectContent>
              </Select>
              {loanType === 'pix_cartao' && (
                <p className="text-xs text-muted-foreground">Cartão credita na conta, debita para pagar o pix. Informe o valor do pix e a taxa cobrada. Sempre parcela única.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input value={loanDescription} onChange={(e) => setLoanDescription(e.target.value)} placeholder={loanType === 'pix_cartao' ? 'Ex: Pix cartão Nubank' : 'Ex: Financiamento carro'} />
            </div>
            <div className="space-y-2">
              <Label>{loanType === 'pix_cartao' ? 'Valor do Pix (R$)' : 'Valor total (R$)'}</Label>
              <Input type="number" step="0.01" value={loanTotalAmount} onChange={(e) => setLoanTotalAmount(e.target.value)} placeholder="Ex: 5000.00" />
            </div>

            {loanType === 'traditional' && (
              <>
                <div className="space-y-2">
                  <Label>Quantidade de parcelas</Label>
                  <Input type="number" min="1" step="1" value={loanInstallments} onChange={(e) => setLoanInstallments(e.target.value)} placeholder="Ex: 12" />
                </div>
                <div className="space-y-2">
                  <Label>Modo de cálculo</Label>
                  <Select onValueChange={(v: 'rate' | 'installment') => setLoanCalcMode(v)} value={loanCalcMode}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="rate">Informar taxa de juros (%)</SelectItem>
                      <SelectItem value="installment">Informar valor da parcela (R$)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {loanCalcMode === 'rate' ? (
                  <div className="space-y-2">
                    <Label>Taxa de juros total (%)</Label>
                    <Input type="number" step="0.1" value={loanInterestRate} onChange={(e) => setLoanInterestRate(e.target.value)} placeholder="Ex: 12.5" />
                    {loanTotalAmount && loanInstallments && loanInterestRate && (
                      <p className="text-xs text-muted-foreground">
                        Parcela estimada: {formatCurrency((parseFloat(loanTotalAmount) * (1 + parseFloat(loanInterestRate) / 100)) / Math.max(parseInt(loanInstallments), 1))}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label>Valor da parcela (R$)</Label>
                    <Input type="number" step="0.01" value={loanInstallmentAmount} onChange={(e) => setLoanInstallmentAmount(e.target.value)} placeholder="Ex: 450.00" />
                    {loanTotalAmount && loanInstallments && loanInstallmentAmount && (
                      <p className="text-xs text-muted-foreground">
                        Taxa calculada: {(((parseFloat(loanInstallmentAmount) * Math.max(parseInt(loanInstallments), 1) - parseFloat(loanTotalAmount)) / parseFloat(loanTotalAmount)) * 100).toFixed(2)}%
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            {loanType === 'pix_cartao' && (
              <div className="space-y-2">
                <Label>Taxa / custo (%)</Label>
                <Input type="number" step="0.1" value={loanInterestRate} onChange={(e) => setLoanInterestRate(e.target.value)} placeholder="Ex: 3.5" />
                {loanTotalAmount && loanInterestRate && (
                  <p className="text-xs text-muted-foreground">
                    Total a pagar: {formatCurrency(parseFloat(loanTotalAmount) * (1 + parseFloat(loanInterestRate) / 100))}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label>Conta vinculada</Label>
              <Select onValueChange={setLoanAccountId} value={loanAccountId}>
                <SelectTrigger><SelectValue placeholder="Nenhuma" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhuma</SelectItem>
                  {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button
              className="w-full gradient-primary text-primary-foreground"
              onClick={() => createLoan.mutate()}
              disabled={!loanDescription.trim() || !loanTotalAmount || createLoan.isPending}
            >
              Registrar {loanType === 'pix_cartao' ? 'pix com cartão' : 'empréstimo'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Aura chat FAB */}
      <AnimatePresence>
        {!chatOpen && (
          <motion.button
            animate={{ scale: 1 }}
            className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full gradient-primary text-primary-foreground shadow-analytic transition-transform hover:scale-105"
            exit={{ scale: 0 }}
            initial={{ scale: 0 }}
            onClick={() => setChatOpen(true)}
            title="Abrir chat financeiro da Aura"
          >
            <MessageCircle className="h-5 w-5 sm:h-6 sm:w-6" />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {chatOpen && (
          <motion.div
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-30 flex h-[min(500px,80vh)] w-[min(420px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl sm:rounded-[1.75rem] border border-border bg-background shadow-analytic"
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
          >
            <div className="flex items-center justify-between border-b border-border bg-muted/50 px-4 py-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Aura · Financeiro</span>
              </div>
              <button className="text-muted-foreground transition-colors hover:text-foreground" onClick={() => setChatOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <ChatInterface compact />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default FinancePage;
