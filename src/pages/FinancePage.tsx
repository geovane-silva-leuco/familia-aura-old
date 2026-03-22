import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Building2, MessageCircle, PiggyBank, Plus, Sparkles, Wallet, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';

import { AdvancedFinanceDashboard } from '@/components/finance/AdvancedFinanceDashboard';
import { BasicFinanceDashboard } from '@/components/finance/BasicFinanceDashboard';
import ChatInterface from '@/components/ChatInterface';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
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

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('accounts').select('*').eq('user_id', user!.id).order('created_at');
      if (error) throw error;
      return (data || []) as AccountRecord[];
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

      await supabase.from('activity_logs').insert({
        action_type: 'create',
        details: { name: accountName.trim(), type: accountType },
        entity_type: 'account',
        source: 'manual',
        user_id: user.id,
      });
    },
    onError: () => toast.error('Não consegui criar a conta agora.'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['activity_logs'] });
      setAccountName('');
      setAccountType('wallet');
      setDialogOpen(false);
      toast.success('Conta criada com sucesso.');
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

  return (
    <div className="relative h-full overflow-hidden bg-background">
      <div className="h-full overflow-y-auto px-4 py-5 md:px-6 md:py-6">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5">
          <section className="rounded-[2rem] border border-border/70 bg-card/95 p-5 shadow-analytic backdrop-blur md:p-6">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-finance-neutral" />
                  Financeiro FamilIA
                </div>

                <div>
                  <h1 className="text-3xl font-black tracking-tight text-foreground md:text-4xl">Dashboard Financeiro</h1>
                  <p className="mt-2 max-w-2xl text-sm text-muted-foreground md:text-base">
                    Visão rápida no modo básico e leitura estratégica no modo avançado, com filtros globais e insights automáticos.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
                <div className="inline-flex rounded-2xl border border-border/70 bg-background p-1 shadow-soft">
                  <Button className="rounded-xl" onClick={() => setMode('basic')} size="sm" variant={mode === 'basic' ? 'default' : 'ghost'}>
                    Básico
                  </Button>
                  <Button
                    className={`rounded-xl ${mode === 'advanced' ? 'gradient-analytic text-primary-foreground hover:opacity-95' : ''}`}
                    onClick={() => setMode('advanced')}
                    size="sm"
                    variant={mode === 'advanced' ? 'default' : 'ghost'}
                  >
                    Avançado BI
                  </Button>
                </div>

                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                  <DialogTrigger asChild>
                    <Button className="rounded-xl gradient-primary text-primary-foreground" size="sm">
                      <Plus className="h-4 w-4" />
                      Nova conta
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Criar conta financeira</DialogTitle>
                    </DialogHeader>

                    <div className="mt-4 space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="account-name">Nome da conta</Label>
                        <Input id="account-name" onChange={(event) => setAccountName(event.target.value)} placeholder="Ex: Nubank" value={accountName} />
                      </div>

                      <div className="space-y-2">
                        <Label>Tipo</Label>
                        <Select onValueChange={setAccountType} value={accountType}>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="wallet">Carteira</SelectItem>
                            <SelectItem value="bank">Banco</SelectItem>
                            <SelectItem value="savings">Caixinha</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <Button className="w-full gradient-primary text-primary-foreground" onClick={() => createAccount.mutate()}>
                        Criar conta
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </div>

            <div className="mt-5 grid gap-3 xl:grid-cols-[1.3fr_1fr]">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-border/60 bg-muted/35 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Período</p>
                  <Select onValueChange={(value) => setPeriod(value as FinancePeriod)} value={period}>
                    <SelectTrigger className="mt-2 rounded-xl border-border/70 bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PERIOD_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="rounded-2xl border border-border/60 bg-muted/35 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Categoria</p>
                  <Select onValueChange={setSelectedCategory} value={selectedCategory}>
                    <SelectTrigger className="mt-2 rounded-xl border-border/70 bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas</SelectItem>
                      {dashboardData.categories.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="rounded-2xl border border-border/60 bg-muted/35 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Conta</p>
                  <Select onValueChange={setSelectedAccountId} value={selectedAccountId}>
                    <SelectTrigger className="mt-2 rounded-xl border-border/70 bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas</SelectItem>
                      {accounts.map((account) => (
                        <SelectItem key={account.id} value={account.id}>
                          {account.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="rounded-2xl border border-border/60 bg-muted/35 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Tipo</p>
                  <Select onValueChange={(value) => setTypeFilter(value as FinanceTypeFilter)} value={typeFilter}>
                    <SelectTrigger className="mt-2 rounded-xl border-border/70 bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TYPE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-2xl border border-border/60 bg-muted/35 p-4 md:col-span-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Período customizado</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <Input className="rounded-xl border-border/70 bg-background" disabled={period !== 'custom'} onChange={(event) => setCustomFrom(event.target.value)} type="date" value={customFrom} />
                    <Input className="rounded-xl border-border/70 bg-background" disabled={period !== 'custom'} onChange={(event) => setCustomTo(event.target.value)} type="date" value={customTo} />
                  </div>
                </div>

                <div className="rounded-2xl border border-border/60 bg-muted/35 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Caixa atual</p>
                  <p className="mt-3 text-2xl font-extrabold text-foreground">{formatCurrency(dashboardData.summary.balance)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Saldo consolidado entre contas</p>
                </div>
              </div>
            </div>
          </section>

          {accounts.length > 0 && (
            <section className="flex gap-3 overflow-x-auto pb-1">
              {accounts.map((account) => {
                const Icon = accountIcons[account.type] || Wallet;

                return (
                  <Card key={account.id} className="min-w-[220px] rounded-[1.35rem] border border-border/70 bg-card/95 p-4 shadow-soft">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-muted text-finance-neutral">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">{account.name}</p>
                        <p className="text-xs text-muted-foreground">{account.type === 'wallet' ? 'Carteira' : account.type === 'bank' ? 'Banco' : 'Caixinha'}</p>
                      </div>
                    </div>

                    <p className={`mt-4 text-2xl font-extrabold ${Number(account.balance) >= 0 ? 'text-finance-positive' : 'text-finance-negative'}`}>
                      {formatCurrency(Number(account.balance))}
                    </p>
                  </Card>
                );
              })}
            </section>
          )}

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
            />
          )}

          <Card className="rounded-[1.75rem] border border-border/70 bg-card/95 p-5 shadow-card">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Últimas transações</p>
                <h3 className="mt-1 text-xl font-bold text-foreground">Movimentações recentes</h3>
              </div>
              <p className="text-xs text-muted-foreground">Somente visualização no dashboard</p>
            </div>

            <div className="grid grid-cols-[minmax(0,1.5fr)_0.8fr_0.8fr_0.9fr] gap-3 border-b border-border/70 pb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              <span>Lançamento</span>
              <span>Categoria</span>
              <span>Conta</span>
              <span>Valor</span>
            </div>

            <div className="mt-2 space-y-2">
              {dashboardData.latestTransactions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border/70 bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
                  Ainda não há transações no filtro selecionado.
                </div>
              ) : (
                dashboardData.latestTransactions.map((transaction) => (
                  <div key={transaction.id} className="grid grid-cols-[minmax(0,1.5fr)_0.8fr_0.8fr_0.9fr] items-center gap-3 rounded-2xl bg-muted/35 px-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{transaction.description || 'Lançamento sem descrição'}</p>
                      <p className="text-xs text-muted-foreground">{format(new Date(transaction.created_at), 'dd/MM/yyyy HH:mm')}</p>
                    </div>
                    <span className="truncate text-muted-foreground">{transaction.category || 'Sem categoria'}</span>
                    <span className="truncate text-muted-foreground">{accountMap[transaction.account_id] || 'Conta removida'}</span>
                    <span className={`font-bold ${transaction.type === 'income' ? 'text-finance-positive' : 'text-finance-negative'}`}>
                      {transaction.type === 'income' ? '+' : '-'}{formatCurrency(Number(transaction.amount))}
                    </span>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      <AnimatePresence>
        {!chatOpen && (
          <motion.button
            animate={{ scale: 1 }}
            className="absolute bottom-6 right-6 flex h-14 w-14 items-center justify-center rounded-full gradient-primary text-primary-foreground shadow-analytic transition-transform hover:scale-105"
            exit={{ scale: 0 }}
            initial={{ scale: 0 }}
            onClick={() => setChatOpen(true)}
            title="Abrir chat financeiro da Aura"
          >
            <MessageCircle className="h-6 w-6" />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {chatOpen && (
          <motion.div
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="absolute bottom-4 right-4 z-30 flex h-[500px] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[1.75rem] border border-border bg-background shadow-analytic"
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
