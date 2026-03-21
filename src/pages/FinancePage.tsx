import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Wallet, TrendingUp, TrendingDown, Plus, PiggyBank, Building2, CreditCard, MessageCircle, X, Sparkles, Edit2, Check, XCircle, BarChart3, ArrowUpDown, Target, Percent } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { format, subDays, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, AreaChart, Area, LineChart, Line, RadialBarChart, RadialBar } from 'recharts';
import ChatInterface from '@/components/ChatInterface';

const COLORS = ['hsl(168,60%,38%)', 'hsl(12,80%,62%)', 'hsl(220,60%,50%)', 'hsl(45,80%,55%)', 'hsl(280,60%,55%)', 'hsl(340,70%,55%)', 'hsl(160,50%,50%)', 'hsl(200,60%,45%)'];
const accountIcons: Record<string, any> = { wallet: Wallet, bank: Building2, savings: PiggyBank };

const TIME_FILTERS = [
  { label: '7 dias', value: '7d', days: 7 },
  { label: '15 dias', value: '15d', days: 15 },
  { label: '30 dias', value: '30d', days: 30 },
  { label: '3 meses', value: '3m', days: 90 },
  { label: '6 meses', value: '6m', days: 180 },
  { label: '1 ano', value: '1y', days: 365 },
  { label: '2 anos', value: '2y', days: 730 },
  { label: '5 anos', value: '5y', days: 1825 },
  { label: 'Personalizado', value: 'custom', days: 0 },
];

const FinancePage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<string>('wallet');
  const [timeFilter, setTimeFilter] = useState('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [dashboardMode, setDashboardMode] = useState<'simple' | 'pro'>('simple');
  const [editingTx, setEditingTx] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ description: '', category: '', amount: '', account_id: '' });

  const getFilterDate = () => {
    if (timeFilter === 'custom' && customFrom) {
      return new Date(customFrom).toISOString();
    }
    const filterDays = TIME_FILTERS.find(f => f.value === timeFilter)?.days || 30;
    return subDays(new Date(), filterDays).toISOString();
  };
  const filterDate = getFilterDate();

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('accounts').select('*').eq('user_id', user!.id).order('created_at');
      return data || [];
    },
    enabled: !!user,
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['transactions', user?.id, timeFilter, customFrom, customTo],
    queryFn: async () => {
      let query = supabase.from('transactions').select('*').eq('user_id', user!.id).gte('created_at', filterDate);
      if (timeFilter === 'custom' && customTo) {
        query = query.lte('created_at', new Date(customTo + 'T23:59:59').toISOString());
      }
      const { data } = await query.order('created_at', { ascending: false }).limit(500);
      return data || [];
    },
    enabled: !!user,
  });

  const createAccount = useMutation({
    mutationFn: async () => {
      if (!user || !accName) return;
      await supabase.from('accounts').insert({ user_id: user.id, name: accName, type: accType as any });
      await supabase.from('activity_logs').insert({ user_id: user.id, action_type: 'create', entity_type: 'account', source: 'manual', details: { name: accName, type: accType } });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['activity_logs'] });
      toast.success('Conta criada! 🏦');
      setAccName(''); setAccType('wallet'); setDialogOpen(false);
    },
    onError: () => toast.error('Erro ao criar conta'),
  });

  const updateTransaction = useMutation({
    mutationFn: async (txId: string) => {
      if (!user) return;
      const oldTx = transactions.find((t: any) => t.id === txId);
      if (!oldTx) return;

      const updates: any = {};
      if (editForm.description) updates.description = editForm.description;
      if (editForm.category) updates.category = editForm.category;
      if (editForm.amount) updates.amount = Number(editForm.amount);

      if (editForm.account_id && editForm.account_id !== oldTx.account_id) {
        const { data: oldAcc } = await supabase.from('accounts').select('balance').eq('id', oldTx.account_id).single();
        if (oldAcc) {
          const reverseDelta = oldTx.type === 'income' ? -Number(oldTx.amount) : Number(oldTx.amount);
          await supabase.from('accounts').update({ balance: oldAcc.balance + reverseDelta }).eq('id', oldTx.account_id);
        }
        const newAmount = editForm.amount ? Number(editForm.amount) : Number(oldTx.amount);
        const { data: newAcc } = await supabase.from('accounts').select('balance').eq('id', editForm.account_id).single();
        if (newAcc) {
          const newDelta = oldTx.type === 'income' ? newAmount : -newAmount;
          await supabase.from('accounts').update({ balance: newAcc.balance + newDelta }).eq('id', editForm.account_id);
        }
        updates.account_id = editForm.account_id;
      } else if (editForm.amount && Number(editForm.amount) !== Number(oldTx.amount)) {
        const { data: acc } = await supabase.from('accounts').select('balance').eq('id', oldTx.account_id).single();
        if (acc) {
          const oldDelta = oldTx.type === 'income' ? -Number(oldTx.amount) : Number(oldTx.amount);
          const newDelta = oldTx.type === 'income' ? Number(editForm.amount) : -Number(editForm.amount);
          await supabase.from('accounts').update({ balance: acc.balance + oldDelta + newDelta }).eq('id', oldTx.account_id);
        }
      }

      await supabase.from('transactions').update(updates).eq('id', txId);
      await supabase.from('activity_logs').insert({ user_id: user.id, action_type: 'update', entity_type: 'transaction', entity_id: txId, source: 'manual', details: { ...updates, description: editForm.description || oldTx.description } });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['activity_logs'] });
      setEditingTx(null);
      toast.success('Transação atualizada! ✏️');
    },
    onError: () => toast.error('Erro ao atualizar'),
  });

  const totalBalance = accounts.reduce((s, a: any) => s + Number(a.balance), 0);
  const totalIncome = transactions.filter((t: any) => t.type === 'income').reduce((s, t: any) => s + Number(t.amount), 0);
  const totalExpense = transactions.filter((t: any) => t.type === 'expense').reduce((s, t: any) => s + Number(t.amount), 0);
  const netResult = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpense) / totalIncome * 100) : 0;

  const expensesByCategory = transactions
    .filter((t: any) => t.type === 'expense')
    .reduce((acc: Record<string, number>, t: any) => {
      const cat = t.category || 'outros';
      acc[cat] = (acc[cat] || 0) + Number(t.amount);
      return acc;
    }, {});
  const pieData = Object.entries(expensesByCategory).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  // Daily data for the selected period
  const filterDays = TIME_FILTERS.find(f => f.value === timeFilter)?.days || 30;
  const chartDays = timeFilter === 'custom' 
    ? Math.min(Math.ceil((Date.now() - new Date(customFrom || Date.now()).getTime()) / 86400000), 365)
    : Math.min(filterDays, 90);
  
  const dailyData = Array.from({ length: chartDays }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (chartDays - 1 - i));
    const dayStr = format(d, 'yyyy-MM-dd');
    const dayExpenses = transactions.filter((t: any) => t.type === 'expense' && t.created_at.startsWith(dayStr)).reduce((s, t: any) => s + Number(t.amount), 0);
    const dayIncome = transactions.filter((t: any) => t.type === 'income' && t.created_at.startsWith(dayStr)).reduce((s, t: any) => s + Number(t.amount), 0);
    return { day: format(d, 'dd/MM'), gastos: dayExpenses, receitas: dayIncome, saldo: dayIncome - dayExpenses };
  });

  // Monthly trend
  const monthCount = Math.min(12, Math.max(1, Math.ceil(filterDays / 30)));
  const monthlyData = Array.from({ length: monthCount }, (_, i) => {
    const d = subMonths(new Date(), monthCount - 1 - i);
    const monthStr = format(d, 'yyyy-MM');
    const monthExpenses = transactions.filter((t: any) => t.type === 'expense' && t.created_at.startsWith(monthStr)).reduce((s, t: any) => s + Number(t.amount), 0);
    const monthIncome = transactions.filter((t: any) => t.type === 'income' && t.created_at.startsWith(monthStr)).reduce((s, t: any) => s + Number(t.amount), 0);
    return { month: format(d, 'MMM/yy', { locale: ptBR }), gastos: monthExpenses, receitas: monthIncome, saldo: monthIncome - monthExpenses };
  });

  // Top expenses
  const topExpenses = [...transactions]
    .filter((t: any) => t.type === 'expense')
    .sort((a: any, b: any) => Number(b.amount) - Number(a.amount))
    .slice(0, 5);

  // Account breakdown
  const accountBreakdown = accounts.map((acc: any) => {
    const accExpenses = transactions.filter((t: any) => t.type === 'expense' && t.account_id === acc.id).reduce((s, t: any) => s + Number(t.amount), 0);
    const accIncome = transactions.filter((t: any) => t.type === 'income' && t.account_id === acc.id).reduce((s, t: any) => s + Number(t.amount), 0);
    return { name: acc.name, gastos: accExpenses, receitas: accIncome, saldo: Number(acc.balance) };
  });

  const startEditTx = (tx: any) => {
    setEditingTx(tx.id);
    setEditForm({ description: tx.description || '', category: tx.category || '', amount: String(tx.amount), account_id: tx.account_id });
  };

  const filterLabel = TIME_FILTERS.find(f => f.value === timeFilter)?.label || '30 dias';

  return (
    <div className="relative h-full">
      <div className="p-4 md:p-6 h-full overflow-y-auto space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h1 className="text-xl font-bold text-foreground">Financeiro</h1>
          <div className="flex gap-2 flex-wrap items-center">
            <Select value={timeFilter} onValueChange={setTimeFilter}>
              <SelectTrigger className="w-[130px] h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {TIME_FILTERS.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
              </SelectContent>
            </Select>

            {timeFilter === 'custom' && (
              <div className="flex gap-1 items-center">
                <Input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} className="h-8 text-xs w-[130px]" />
                <span className="text-xs text-muted-foreground">a</span>
                <Input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} className="h-8 text-xs w-[130px]" />
              </div>
            )}

            <Button
              variant={dashboardMode === 'pro' ? 'default' : 'outline'}
              size="sm"
              className={`gap-1 h-8 text-xs ${dashboardMode === 'pro' ? 'gradient-primary text-primary-foreground' : ''}`}
              onClick={() => setDashboardMode(dashboardMode === 'pro' ? 'simple' : 'pro')}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              {dashboardMode === 'pro' ? 'BI Pro' : 'Simples'}
            </Button>

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-1 h-8 text-xs gradient-primary text-primary-foreground"><Plus className="w-3.5 h-3.5" /> Conta</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Criar conta financeira</DialogTitle></DialogHeader>
                <div className="space-y-4 mt-4">
                  <div><Label>Nome</Label><Input value={accName} onChange={e => setAccName(e.target.value)} placeholder="Ex: Nubank" /></div>
                  <div>
                    <Label>Tipo</Label>
                    <Select value={accType} onValueChange={setAccType}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="wallet">Carteira</SelectItem>
                        <SelectItem value="bank">Banco</SelectItem>
                        <SelectItem value="savings">Caixinha</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button onClick={() => createAccount.mutate()} className="w-full gradient-primary text-primary-foreground" disabled={!accName}>Criar</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* KPI Cards Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-4 shadow-soft border-border bg-gradient-to-br from-primary/5 to-primary/15 relative overflow-hidden">
            <div className="absolute -top-2 -right-2 opacity-5"><Wallet className="w-16 h-16" /></div>
            <p className="text-[10px] text-muted-foreground font-semibold uppercase tracking-widest">Saldo</p>
            <p className={`text-2xl font-extrabold mt-0.5 ${totalBalance >= 0 ? 'text-primary' : 'text-destructive'}`}>
              R$ {totalBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{accounts.length} conta{accounts.length !== 1 ? 's' : ''}</p>
          </Card>
          <Card className="p-4 shadow-soft border-border">
            <p className="text-[10px] text-muted-foreground font-semibold uppercase tracking-widest flex items-center gap-1"><TrendingUp className="w-3 h-3 text-primary" />Receitas</p>
            <p className="text-2xl font-extrabold text-primary mt-0.5">R$ {totalIncome.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{filterLabel}</p>
          </Card>
          <Card className="p-4 shadow-soft border-border">
            <p className="text-[10px] text-muted-foreground font-semibold uppercase tracking-widest flex items-center gap-1"><TrendingDown className="w-3 h-3 text-accent" />Gastos</p>
            <p className="text-2xl font-extrabold text-accent mt-0.5">R$ {totalExpense.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{filterLabel}</p>
          </Card>
          <Card className="p-4 shadow-soft border-border">
            <p className="text-[10px] text-muted-foreground font-semibold uppercase tracking-widest flex items-center gap-1"><Percent className="w-3 h-3" />Resultado</p>
            <p className={`text-2xl font-extrabold mt-0.5 ${netResult >= 0 ? 'text-primary' : 'text-destructive'}`}>
              {netResult >= 0 ? '+' : ''}R$ {netResult.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {savingsRate >= 0 ? `${savingsRate.toFixed(0)}% poupado` : 'Déficit'}
            </p>
          </Card>
        </div>

        {/* Accounts row */}
        {accounts.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {accounts.map((acc: any) => {
              const Icon = accountIcons[acc.type] || CreditCard;
              return (
                <Card key={acc.id} className="p-3 shadow-soft border-border flex items-center gap-2 min-w-[160px] shrink-0">
                  <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center">
                    <Icon className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-foreground truncate">{acc.name}</p>
                    <p className={`text-sm font-bold ${Number(acc.balance) >= 0 ? 'text-primary' : 'text-destructive'}`}>
                      R$ {Number(acc.balance).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* Charts Grid - BI Style */}
        {dashboardMode === 'simple' ? (
          <div className="grid md:grid-cols-2 gap-4">
            {/* Pie chart */}
            {pieData.length > 0 && (
              <Card className="p-4 shadow-soft border-border">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Gastos por categoria</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} innerRadius={35}>
                      {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
            )}

            {/* Daily bar */}
            {dailyData.some(d => d.gastos > 0 || d.receitas > 0) && (
              <Card className="p-4 shadow-soft border-border">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Receitas vs Gastos</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={dailyData.slice(-30)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="day" tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} />
                    <YAxis tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} />
                    <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                    <Bar dataKey="receitas" fill="hsl(168,60%,38%)" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="gastos" fill="hsl(12,80%,62%)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            )}
          </div>
        ) : (
          /* PRO BI Dashboard */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Revenue vs Expense Area */}
            <Card className="p-4 shadow-soft border-border lg:col-span-2">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Fluxo de caixa diário</h3>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={dailyData.slice(-30)}>
                  <defs>
                    <linearGradient id="gIncome" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(168,60%,38%)" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="hsl(168,60%,38%)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gExpense" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(12,80%,62%)" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="hsl(12,80%,62%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="day" tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} contentStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="receitas" stroke="hsl(168,60%,38%)" fill="url(#gIncome)" strokeWidth={2} />
                  <Area type="monotone" dataKey="gastos" stroke="hsl(12,80%,62%)" fill="url(#gExpense)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </Card>

            {/* Donut chart */}
            {pieData.length > 0 && (
              <Card className="p-4 shadow-soft border-border">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Categorias</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={65} innerRadius={40}>
                      {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                    <Legend wrapperStyle={{ fontSize: 9 }} />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
            )}

            {/* Monthly trend line */}
            {monthlyData.length > 1 && (
              <Card className="p-4 shadow-soft border-border">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Tendência mensal</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="month" tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} />
                    <YAxis tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} />
                    <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                    <Line type="monotone" dataKey="receitas" stroke="hsl(168,60%,38%)" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="gastos" stroke="hsl(12,80%,62%)" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="saldo" stroke="hsl(220,60%,50%)" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </Card>
            )}

            {/* Account breakdown */}
            {accountBreakdown.length > 0 && (
              <Card className="p-4 shadow-soft border-border">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Por conta</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={accountBreakdown} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis type="number" tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} width={70} />
                    <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                    <Bar dataKey="receitas" fill="hsl(168,60%,38%)" radius={[0, 3, 3, 0]} />
                    <Bar dataKey="gastos" fill="hsl(12,80%,62%)" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            )}

            {/* Top expenses */}
            {topExpenses.length > 0 && (
              <Card className="p-4 shadow-soft border-border">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Maiores gastos</h3>
                <div className="space-y-2">
                  {topExpenses.map((tx: any, i) => (
                    <div key={tx.id} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] font-bold text-muted-foreground w-4">{i + 1}</span>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground truncate">{tx.description || tx.category}</p>
                          <p className="text-[10px] text-muted-foreground">{tx.category}</p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-accent shrink-0">R$ {Number(tx.amount).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}

        {/* Transaction history */}
        <Card className="p-4 shadow-soft border-border">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Histórico</h3>
          {transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma transação. Diga à Aura: "Comprei pão por 5 reais"</p>
          ) : (
            <div className="space-y-1.5 max-h-[350px] overflow-y-auto">
              {transactions.map((tx: any) => (
                <div key={tx.id} className="p-2.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors">
                  {editingTx === tx.id ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <Input value={editForm.description} onChange={e => setEditForm(p => ({ ...p, description: e.target.value }))} placeholder="Descrição" className="h-7 text-xs" />
                        <Input value={editForm.category} onChange={e => setEditForm(p => ({ ...p, category: e.target.value }))} placeholder="Categoria" className="h-7 text-xs" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Input value={editForm.amount} onChange={e => setEditForm(p => ({ ...p, amount: e.target.value }))} placeholder="Valor" type="number" step="0.01" className="h-7 text-xs" />
                        <Select value={editForm.account_id} onValueChange={v => setEditForm(p => ({ ...p, account_id: v }))}>
                          <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Conta" /></SelectTrigger>
                          <SelectContent>
                            {accounts.map((a: any) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex gap-1.5">
                        <Button size="sm" className="h-6 gap-1 text-[10px] gradient-primary text-primary-foreground" onClick={() => updateTransaction.mutate(tx.id)}>
                          <Check className="w-3 h-3" /> Salvar
                        </Button>
                        <Button size="sm" variant="ghost" className="h-6 gap-1 text-[10px]" onClick={() => setEditingTx(null)}>
                          <XCircle className="w-3 h-3" /> Cancelar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {tx.type === 'income' ? <TrendingUp className="w-3.5 h-3.5 text-primary shrink-0" /> : <TrendingDown className="w-3.5 h-3.5 text-accent shrink-0" />}
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground truncate">{tx.description || tx.category}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {tx.category} • {accounts.find((a: any) => a.id === tx.account_id)?.name || ''} • {format(new Date(tx.created_at), "dd/MM HH:mm")}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-bold ${tx.type === 'income' ? 'text-primary' : 'text-accent'}`}>
                          {tx.type === 'income' ? '+' : '-'}R$ {Number(tx.amount).toFixed(2)}
                        </span>
                        <button onClick={() => startEditTx(tx)} className="text-muted-foreground hover:text-foreground transition-colors p-0.5">
                          <Edit2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Floating chat */}
      <AnimatePresence>
        {!chatOpen && (
          <motion.button
            initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
            onClick={() => setChatOpen(true)}
            className="absolute bottom-6 right-6 w-14 h-14 rounded-full gradient-primary text-primary-foreground shadow-lg hover:shadow-xl hover:scale-105 transition-all flex items-center justify-center z-20"
            title="Falar com Aura"
          >
            <MessageCircle className="w-6 h-6" />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {chatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="absolute bottom-4 right-4 w-[380px] h-[500px] bg-background rounded-2xl shadow-2xl border border-border z-30 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/50">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Aura - Financeiro</span>
              </div>
              <button onClick={() => setChatOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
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
