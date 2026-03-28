import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Building2, CreditCard, Edit2, MessageCircle, PiggyBank, Plus, Sparkles, Wallet, X, Tag, Upload } from 'lucide-react';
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

const CATEGORY_OPTIONS = [
  'alimentação', 'transporte', 'moradia', 'saúde', 'educação',
  'streaming', 'combustível', 'utilidades', 'lazer', 'vestuário',
  'transferência', 'salário', 'investimento', 'outros',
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
    },
  });

  const openEditTxDialog = (tx: TransactionRecord) => {
    setEditingTx(tx);
    setEditTxCategory(tx.category || '');
    setEditTxAmount(String(tx.amount));
    setEditTxDescription(tx.description || '');
    setEditTxDialogOpen(true);
  };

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
                        <Button className="w-full gradient-primary text-primary-foreground" onClick={() => createAccount.mutate()}>Criar conta</Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>

              {/* Tabs: Dashboard / Contas / Lançamentos */}
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-3 max-w-md">
                  <TabsTrigger value="dashboard" className="text-xs sm:text-sm">Dashboard</TabsTrigger>
                  <TabsTrigger value="accounts" className="text-xs sm:text-sm">Contas</TabsTrigger>
                  <TabsTrigger value="transactions" className="text-xs sm:text-sm">Lançamentos</TabsTrigger>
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

                {/* Transactions Tab */}
                <TabsContent value="transactions" className="mt-4 space-y-3">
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
                    {dashboardData.latestTransactions.length === 0 ? (
                      <Card className="p-8 text-center border-dashed">
                        <p className="text-muted-foreground">Nenhuma transação ainda.</p>
                      </Card>
                    ) : (
                      dashboardData.latestTransactions.map((tx) => {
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
                            <span className={`font-bold whitespace-nowrap ${tx.type === 'income' ? 'text-finance-positive' : 'text-finance-negative'}`}>
                              {tx.type === 'income' ? '+' : '-'}{formatCurrency(Number(tx.amount))}
                            </span>
                            <button onClick={() => openEditTxDialog(tx)} className="text-muted-foreground hover:text-primary p-1 rounded-lg hover:bg-muted transition-colors">
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        );
                      })
                    )}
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
                                {CATEGORY_OPTIONS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>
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
                          <Button className="w-full gradient-primary text-primary-foreground" onClick={() => updateTransaction.mutate()}>
                            Salvar alterações
                          </Button>
                        </div>
                      )}
                    </DialogContent>
                  </Dialog>
                </TabsContent>
              </Tabs>
            </div>
          </section>
        </div>
      </div>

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
