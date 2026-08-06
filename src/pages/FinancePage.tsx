import { useMemo, useState } from 'react';
import { Building2, CreditCard, MessageCircle, PiggyBank, Plus, Sparkles, Upload, Landmark } from 'lucide-react';
import { CreditCardTab } from '@/components/finance/CreditCardTab';
import { AnimatePresence, motion } from 'framer-motion';

import { AdvancedFinanceDashboard } from '@/components/finance/AdvancedFinanceDashboard';
import { BasicFinanceDashboard } from '@/components/finance/BasicFinanceDashboard';
import { StatementUpload } from '@/components/finance/StatementUpload';
import ChatInterface from '@/components/ChatInterface';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import {
  formatCurrency,
  PERIOD_OPTIONS,
  TYPE_OPTIONS,
  type FinanceMode,
  type FinancePeriod,
  type FinanceTypeFilter,
  type AccountRecord,
  type TransactionRecord,
  buildFinanceDashboardData,
} from '@/lib/finance-dashboard';
import { useAccounts, useTransactions, useCustomCategories, useLoans, useCreditCards } from '@/hooks/finance/useFinanceQueries';
import { useAccountMutations, useTransactionMutations, useFinanceActions } from '@/hooks/finance/useFinanceMutations';
import { AccountsList } from '@/components/finance/AccountsList';
import { AccountDialogs } from '@/components/finance/AccountDialogs';
import { TransactionList } from '@/components/finance/TransactionList';
import { TransactionEditDialog } from '@/components/finance/TransactionEditDialog';
import { CategoryDialog } from '@/components/finance/CategoryDialog';
import { LoanDialog } from '@/components/finance/LoanDialog';
import { format } from 'date-fns';

const FinancePage = () => {
  const { user } = useAuth();
  const { data: accounts = [] } = useAccounts(user?.id);
  const { data: transactions = [] } = useTransactions(user?.id);
  const { data: customCategories = [] } = useCustomCategories(user?.id);
  const { data: loans = [] } = useLoans(user?.id);
  const { data: creditCards = [] } = useCreditCards(user?.id);

  const { createAccount, updateAccount, deleteAccount } = useAccountMutations(user?.id);
  const { updateCategory, updateTransaction, togglePrivate } = useTransactionMutations(user?.id);
  const { createCustomCategory, createLoan } = useFinanceActions(user?.id);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [mode, setMode] = useState<FinanceMode>('advanced');
  const [period, setPeriod] = useState<FinancePeriod>('month');
  const [typeFilter, setTypeFilter] = useState<FinanceTypeFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedAccountId, setSelectedAccountId] = useState('all');
  const [customFrom, setCustomFrom] = useState(format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd'));
  const [customTo, setCustomTo] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [activeTab, setActiveTab] = useState('dashboard');

  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountRecord | null>(null);

  const [editTxDialogOpen, setEditTxDialogOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);

  const [newCategoryDialogOpen, setNewCategoryDialogOpen] = useState(false);
  const [loanDialogOpen, setLoanDialogOpen] = useState(false);

  const DEFAULT_CATEGORIES = [
    'alimentação', 'transporte', 'moradia', 'saúde', 'educação',
    'streaming', 'combustível', 'utilidades', 'lazer', 'vestuário',
    'transferência', 'salário', 'investimento', 'empréstimo', 'taxas',
    'pix com cartão', 'outros',
  ];

  const allCategories = useMemo(() => {
    const mergedSet = new Set(DEFAULT_CATEGORIES.map(c => c.toLowerCase()));
    customCategories.forEach(c => mergedSet.add(c.toLowerCase()));
    return Array.from(mergedSet).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [customCategories]);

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

  const loanSummary = useMemo(() => {
    const totalOwed = loans.reduce((s: number, l: any) => s + Number(l.total_amount) - Number(l.paid_amount), 0);
    const totalPaid = loans.reduce((s: number, l: any) => s + Number(l.paid_amount), 0);
    return { totalOwed, totalPaid, count: loans.length };
  }, [loans]);

  const openEditTxDialog = (tx: TransactionRecord) => {
    setEditingTx(tx);
    setEditTxDialogOpen(true);
  };

  return (
    <div className="p-4 md:p-6 h-full overflow-y-auto bg-background/50 backdrop-blur-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground tracking-tight flex items-center gap-2">
            Gestão Financeira <Sparkles className="w-6 h-6 text-primary animate-pulse" />
          </h1>
          <p className="text-muted-foreground mt-1">Sua vida financeira organizada e inteligente.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setChatOpen(true)} className="gap-2 border-primary/20 hover:bg-primary/5">
            <MessageCircle className="w-4 h-4 text-primary" />
            Falar com Aura
          </Button>
          <Button onClick={() => setDialogOpen(true)} className="gap-2 shadow-lg shadow-primary/20">
            <Plus className="w-4 h-4" />
            Nova Conta
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid grid-cols-2 md:grid-cols-4 w-full max-w-2xl bg-muted/50 p-1">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="transactions">Lançamentos</TabsTrigger>
          <TabsTrigger value="accounts">Contas</TabsTrigger>
          <TabsTrigger value="cards">Cartões</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="p-4 bg-primary/5 border-primary/10">
              <p className="text-xs font-bold text-primary/70 uppercase tracking-wider mb-1">Saldo Geral</p>
              <p className="text-2xl font-black text-foreground">
                {formatCurrency(dashboardData.summary.balance)}
              </p>
            </Card>
            <Card className="p-4 bg-emerald-500/5 border-emerald-500/10">
              <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">Receitas Período</p>
              <p className="text-2xl font-black text-emerald-600">
                {formatCurrency(dashboardData.summary.revenue)}
              </p>
            </Card>
            <Card className="p-4 bg-rose-500/5 border-rose-500/10">
              <p className="text-xs font-bold text-rose-600 uppercase tracking-wider mb-1">Despesas Período</p>
              <p className="text-2xl font-black text-rose-600">
                {formatCurrency(dashboardData.summary.expenses)}
              </p>
            </Card>
            <Card className="p-4 bg-amber-500/5 border-amber-500/10">
              <p className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-1">Taxas e Custos</p>
              <p className="text-2xl font-black text-amber-600">
                {formatCurrency(taxasSummary.total)}
              </p>
              <p className="text-[10px] text-amber-600/70 mt-1">Inclui juros de empréstimos e taxas Pix</p>
            </Card>
          </div>

          <Card className="p-6 border-primary/10 overflow-hidden relative">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-4">
                <Button
                  variant={mode === 'basic' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setMode('basic')}
                  className="rounded-full px-6"
                >
                  Básico
                </Button>
                <Button
                  variant={mode === 'advanced' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setMode('advanced')}
                  className="rounded-full px-6"
                >
                  BI Dashboard
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2 bg-muted/30 p-1 rounded-xl">
                <select
                  className="bg-transparent text-sm font-medium focus:outline-none px-2 py-1"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as FinancePeriod)}
                >
                  {PERIOD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <span className="text-muted-foreground">|</span>
                <select
                  className="bg-transparent text-sm font-medium focus:outline-none px-2 py-1"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as FinanceTypeFilter)}
                >
                  {TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <AnimatePresence mode="wait">
              {mode === 'basic' ? (
                <motion.div
                  key="basic"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                >
                  <BasicFinanceDashboard 
                    expenses={dashboardData.summary.expenses}
                    net={dashboardData.summary.net}
                    revenue={dashboardData.summary.revenue}
                    series={dashboardData.lineSeries}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="advanced"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                >
                  <AdvancedFinanceDashboard {...dashboardData} />
                </motion.div>
              )}
            </AnimatePresence>
          </Card>
        </TabsContent>

        <TabsContent value="transactions" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-bold text-lg">Últimos Lançamentos</h3>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setNewCategoryDialogOpen(true)} className="gap-2">
                    <Plus className="w-3.5 h-3.5" /> Categorias
                  </Button>
                </div>
              </div>
              <TransactionList
                transactions={dashboardData.latestTransactions}
                allCategories={allCategories}
                accountMap={accountMap}
                onEdit={openEditTxDialog}
                onUpdateCategory={(id, cat) => updateCategory.mutate({ id, category: cat })}
                onTogglePrivate={(id, isPrivate) => togglePrivate.mutate({ id, isPrivate })}
                onAddCategory={() => setNewCategoryDialogOpen(true)}
              />
            </Card>

            <div className="space-y-6">
              <StatementUpload />
              <Card className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-lg">Sem Categoria</h3>
                  <div className="w-6 h-6 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center text-xs font-bold">
                    {uncategorizedTxs.length}
                  </div>
                </div>
                <div className="space-y-3">
                  {uncategorizedTxs.slice(0, 5).map((tx) => (
                    <div key={tx.id} className="p-3 rounded-xl bg-muted/30 border border-dashed border-border/50">
                      <p className="text-sm font-medium truncate">{tx.description}</p>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-xs font-bold">{formatCurrency(Number(tx.amount))}</span>
                        <Button variant="ghost" size="sm" className="h-7 text-[10px] text-primary" onClick={() => openEditTxDialog(tx)}>
                          Classificar
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="accounts" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="p-6">
              <h3 className="font-bold text-lg mb-6">Contas e Carteiras</h3>
              <AccountsList
                accounts={accounts}
                onEdit={(acc) => {
                  setEditingAccount(acc);
                  setEditDialogOpen(true);
                }}
                onDelete={(id) => deleteAccount.mutate(id)}
              />
            </Card>
            <div className="space-y-6">
              <Card className="p-6 bg-primary/5 border-primary/10 overflow-hidden relative">
                <Landmark className="absolute -right-6 -bottom-6 w-32 h-32 text-primary/5 -rotate-12" />
                <div className="flex items-center justify-between mb-6">
                  <h3 className="font-bold text-lg">Empréstimos e Pix Parcelados</h3>
                  <Button size="sm" onClick={() => setLoanDialogOpen(true)} className="gap-2">
                    <Plus className="w-3.5 h-3.5" /> Novo Registro
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-background/60 backdrop-blur-sm border border-primary/10">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">A Pagar Total</p>
                    <p className="text-lg font-black text-rose-600">{formatCurrency(loanSummary.totalOwed)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-background/60 backdrop-blur-sm border border-primary/10">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Total de Itens</p>
                    <p className="text-lg font-black text-foreground">{loanSummary.count}</p>
                  </div>
                </div>
                {loans.length > 0 && (
                  <div className="mt-6 space-y-3">
                    {loans.slice(0, 3).map((loan: any) => (
                      <div key={loan.id} className="p-3 rounded-lg bg-background/40 border border-border/50 text-xs flex justify-between items-center">
                        <span className="font-medium">{loan.description}</span>
                        <span className="text-rose-600 font-bold">{formatCurrency(Number(loan.total_amount) - Number(loan.paid_amount))}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="cards" className="space-y-6">
          <CreditCardTab />
        </TabsContent>
      </Tabs>

      <AccountDialogs
        isAddOpen={dialogOpen}
        onAddOpenChange={setDialogOpen}
        isEditOpen={editDialogOpen}
        onEditOpenChange={setEditDialogOpen}
        editingAccount={editingAccount}
        onAdd={(name, type) => createAccount.mutate({ name, type })}
        onUpdate={(id, name, type, linkedCardId) => updateAccount.mutate({ id, name, type, linked_card_id: linkedCardId })}
        creditCards={creditCards}
      />

      <TransactionEditDialog
        isOpen={editTxDialogOpen}
        onOpenChange={setEditTxDialogOpen}
        editingTx={editingTx}
        allCategories={allCategories}
        onUpdate={(id, updates) => updateTransaction.mutate({ id, updates })}
        onAddCategory={() => setNewCategoryDialogOpen(true)}
      />

      <CategoryDialog
        isOpen={newCategoryDialogOpen}
        onOpenChange={setNewCategoryDialogOpen}
        onAdd={(name) => createCustomCategory.mutate(name)}
      />

      <LoanDialog
        isOpen={loanDialogOpen}
        onOpenChange={setLoanDialogOpen}
        onAdd={(loanData) => createLoan.mutate(loanData)}
        accounts={accounts}
      />

      <Dialog open={chatOpen} onOpenChange={setChatOpen}>
        <DialogContent className="sm:max-w-[500px] h-[600px] p-0 overflow-hidden">
          <DialogHeader className="p-4 border-b">
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              Conversar com Aura
            </DialogTitle>
          </DialogHeader>
          <ChatInterface />
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FinancePage;
