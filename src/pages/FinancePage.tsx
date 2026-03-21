import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Wallet, TrendingUp, TrendingDown, Plus, PiggyBank, Building2, CreditCard, MessageCircle, X, Sparkles, Edit2, Check, XCircle, BarChart3 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { format, subDays, subMonths, subYears } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, AreaChart, Area } from 'recharts';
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
];

const RADIAN = Math.PI / 180;
const renderCustomLabel = ({ cx, cy, midAngle, outerRadius, percent, name }: any) => {
  if (percent < 0.05) return null;
  const radius = outerRadius + 24;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="hsl(var(--foreground))" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize={10}>
      {`${name} ${(percent * 100).toFixed(0)}%`}
    </text>
  );
};

const FinancePage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<string>('wallet');
  const [timeFilter, setTimeFilter] = useState('30d');
  const [dashboardMode, setDashboardMode] = useState<'simple' | 'pro'>('simple');
  const [editingTx, setEditingTx] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ description: '', category: '', amount: '', account_id: '' });

  const filterDays = TIME_FILTERS.find(f => f.value === timeFilter)?.days || 30;
  const filterDate = subDays(new Date(), filterDays).toISOString();

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('accounts').select('*').eq('user_id', user!.id).order('created_at');
      return data || [];
    },
    enabled: !!user,
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['transactions', user?.id, timeFilter],
    queryFn: async () => {
      const { data } = await supabase.from('transactions').select('*').eq('user_id', user!.id).gte('created_at', filterDate).order('created_at', { ascending: false }).limit(500);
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

      // Handle account change
      if (editForm.account_id && editForm.account_id !== oldTx.account_id) {
        // Reverse old balance
        const { data: oldAcc } = await supabase.from('accounts').select('balance').eq('id', oldTx.account_id).single();
        if (oldAcc) {
          const reverseDelta = oldTx.type === 'income' ? -Number(oldTx.amount) : Number(oldTx.amount);
          await supabase.from('accounts').update({ balance: oldAcc.balance + reverseDelta }).eq('id', oldTx.account_id);
        }
        // Apply new balance
        const newAmount = editForm.amount ? Number(editForm.amount) : Number(oldTx.amount);
        const { data: newAcc } = await supabase.from('accounts').select('balance').eq('id', editForm.account_id).single();
        if (newAcc) {
          const newDelta = oldTx.type === 'income' ? newAmount : -newAmount;
          await supabase.from('accounts').update({ balance: newAcc.balance + newDelta }).eq('id', editForm.account_id);
        }
        updates.account_id = editForm.account_id;
      } else if (editForm.amount && Number(editForm.amount) !== Number(oldTx.amount)) {
        // Amount changed, same account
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

  const expensesByCategory = transactions
    .filter((t: any) => t.type === 'expense')
    .reduce((acc: Record<string, number>, t: any) => {
      const cat = t.category || 'outros';
      acc[cat] = (acc[cat] || 0) + Number(t.amount);
      return acc;
    }, {});
  const pieData = Object.entries(expensesByCategory).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  // Build bar data based on filter
  const barDays = Math.min(filterDays, 30);
  const barData = Array.from({ length: barDays }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (barDays - 1 - i));
    const dayStr = format(d, 'yyyy-MM-dd');
    const dayExpenses = transactions.filter((t: any) => t.type === 'expense' && t.created_at.startsWith(dayStr)).reduce((s, t: any) => s + Number(t.amount), 0);
    const dayIncome = transactions.filter((t: any) => t.type === 'income' && t.created_at.startsWith(dayStr)).reduce((s, t: any) => s + Number(t.amount), 0);
    return { day: format(d, 'dd/MM'), gastos: dayExpenses, receitas: dayIncome };
  });

  // Monthly trend for pro dashboard
  const monthlyData = Array.from({ length: Math.min(12, Math.ceil(filterDays / 30)) }, (_, i) => {
    const d = subMonths(new Date(), Math.min(12, Math.ceil(filterDays / 30)) - 1 - i);
    const monthStr = format(d, 'yyyy-MM');
    const monthExpenses = transactions.filter((t: any) => t.type === 'expense' && t.created_at.startsWith(monthStr)).reduce((s, t: any) => s + Number(t.amount), 0);
    const monthIncome = transactions.filter((t: any) => t.type === 'income' && t.created_at.startsWith(monthStr)).reduce((s, t: any) => s + Number(t.amount), 0);
    return { month: format(d, 'MMM', { locale: ptBR }), gastos: monthExpenses, receitas: monthIncome, saldo: monthIncome - monthExpenses };
  });

  // Account breakdown for pro dashboard
  const accountBreakdown = accounts.map((acc: any) => {
    const accExpenses = transactions.filter((t: any) => t.type === 'expense' && t.account_id === acc.id).reduce((s, t: any) => s + Number(t.amount), 0);
    const accIncome = transactions.filter((t: any) => t.type === 'income' && t.account_id === acc.id).reduce((s, t: any) => s + Number(t.amount), 0);
    return { name: acc.name, gastos: accExpenses, receitas: accIncome, saldo: Number(acc.balance) };
  });

  const startEditTx = (tx: any) => {
    setEditingTx(tx.id);
    setEditForm({ description: tx.description || '', category: tx.category || '', amount: String(tx.amount), account_id: tx.account_id });
  };

  return (
    <div className="relative h-full">
      <div className="p-6 h-full overflow-y-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h1 className="text-2xl font-bold text-foreground">Financeiro</h1>
          <div className="flex gap-2 flex-wrap">
            {/* Time filter */}
            <Select value={timeFilter} onValueChange={setTimeFilter}>
              <SelectTrigger className="w-[120px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {TIME_FILTERS.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
              </SelectContent>
            </Select>

            {/* Dashboard mode toggle */}
            <Button
              variant={dashboardMode === 'pro' ? 'default' : 'outline'}
              size="sm"
              className={`gap-1.5 ${dashboardMode === 'pro' ? 'gradient-primary text-primary-foreground' : ''}`}
              onClick={() => setDashboardMode(dashboardMode === 'pro' ? 'simple' : 'pro')}
            >
              <BarChart3 className="w-4 h-4" />
              {dashboardMode === 'pro' ? 'Pro' : 'Simples'}
            </Button>

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 gradient-primary text-primary-foreground"><Plus className="w-4 h-4" /> Nova conta</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Criar conta financeira</DialogTitle></DialogHeader>
                <div className="space-y-4 mt-4">
                  <div><Label>Nome da conta</Label><Input value={accName} onChange={e => setAccName(e.target.value)} placeholder="Ex: Nubank, Caixinha Viagem" /></div>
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

        {/* Summary cards - Pro style */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="p-5 shadow-soft border-border bg-gradient-to-br from-primary/5 to-primary/10 relative overflow-hidden">
              <div className="absolute top-3 right-3 opacity-10"><Wallet className="w-12 h-12 text-primary" /></div>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Saldo total</p>
              <p className={`text-3xl font-bold mt-1 ${totalBalance >= 0 ? 'text-primary' : 'text-destructive'}`}>R$ {totalBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
              <p className="text-xs text-muted-foreground mt-1">{accounts.length} conta{accounts.length !== 1 ? 's' : ''}</p>
            </Card>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
            <Card className="p-5 shadow-soft border-border bg-gradient-to-br from-emerald-500/5 to-emerald-500/10 relative overflow-hidden">
              <div className="absolute top-3 right-3 opacity-10"><TrendingUp className="w-12 h-12 text-primary" /></div>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider flex items-center gap-1"><TrendingUp className="w-3 h-3 text-primary" /> Receitas</p>
              <p className="text-3xl font-bold text-primary mt-1">R$ {totalIncome.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
              <p className="text-xs text-muted-foreground mt-1">Últimos {TIME_FILTERS.find(f => f.value === timeFilter)?.label}</p>
            </Card>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <Card className="p-5 shadow-soft border-border bg-gradient-to-br from-accent/5 to-accent/10 relative overflow-hidden">
              <div className="absolute top-3 right-3 opacity-10"><TrendingDown className="w-12 h-12 text-accent" /></div>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider flex items-center gap-1"><TrendingDown className="w-3 h-3 text-accent" /> Gastos</p>
              <p className="text-3xl font-bold text-accent mt-1">R$ {totalExpense.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
              <p className="text-xs text-muted-foreground mt-1">Últimos {TIME_FILTERS.find(f => f.value === timeFilter)?.label}</p>
            </Card>
          </motion.div>
        </div>

        {/* Accounts */}
        {accounts.length > 0 && (
          <div>
            <h2 className="text-base font-semibold text-foreground mb-3">Contas</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {accounts.map((acc: any) => {
                const Icon = accountIcons[acc.type] || CreditCard;
                return (
                  <Card key={acc.id} className="p-4 shadow-soft border-border flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center"><Icon className="w-5 h-5 text-muted-foreground" /></div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{acc.name}</p>
                      <p className={`text-lg font-bold ${Number(acc.balance) >= 0 ? 'text-primary' : 'text-destructive'}`}>R$ {Number(acc.balance).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* Charts */}
        <div className={`grid ${dashboardMode === 'pro' ? 'md:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-2'} gap-6`}>
          {pieData.length > 0 && (
            <Card className="p-5 shadow-soft border-border">
              <h2 className="text-base font-semibold text-foreground mb-3">Gastos por categoria</h2>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={60} label={renderCustomLabel} labelLine={true}>
                    {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                </PieChart>
              </ResponsiveContainer>
            </Card>
          )}

          {barData.some(d => d.gastos > 0 || d.receitas > 0) && (
            <Card className="p-5 shadow-soft border-border">
              <h2 className="text-base font-semibold text-foreground mb-3">Receitas vs Gastos</h2>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                  <Bar dataKey="receitas" fill="hsl(168,60%,38%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="gastos" fill="hsl(12,80%,62%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          )}

          {/* Pro: Monthly trend */}
          {dashboardMode === 'pro' && monthlyData.length > 1 && (
            <Card className="p-5 shadow-soft border-border">
              <h2 className="text-base font-semibold text-foreground mb-3">Tendência mensal</h2>
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                  <Area type="monotone" dataKey="receitas" stroke="hsl(168,60%,38%)" fill="hsl(168,60%,38%)" fillOpacity={0.2} />
                  <Area type="monotone" dataKey="gastos" stroke="hsl(12,80%,62%)" fill="hsl(12,80%,62%)" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            </Card>
          )}

          {/* Pro: Account breakdown */}
          {dashboardMode === 'pro' && accountBreakdown.length > 0 && (
            <Card className="p-5 shadow-soft border-border col-span-full">
              <h2 className="text-base font-semibold text-foreground mb-3">Por conta</h2>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={accountBreakdown} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis type="number" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} width={100} />
                  <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="receitas" fill="hsl(168,60%,38%)" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="gastos" fill="hsl(12,80%,62%)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          )}
        </div>

        {/* Transaction history with edit */}
        <Card className="p-5 shadow-soft border-border">
          <h2 className="text-base font-semibold text-foreground mb-3">Histórico de transações</h2>
          {transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma transação. Diga à Aura: "Comprei pão por 5 reais" ou "Recebi 2000 de salário"</p>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {transactions.map((tx: any) => (
                <div key={tx.id} className="p-3 rounded-lg bg-muted">
                  {editingTx === tx.id ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <Input value={editForm.description} onChange={e => setEditForm(p => ({ ...p, description: e.target.value }))} placeholder="Descrição" className="h-8 text-sm" />
                        <Input value={editForm.category} onChange={e => setEditForm(p => ({ ...p, category: e.target.value }))} placeholder="Categoria" className="h-8 text-sm" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Input value={editForm.amount} onChange={e => setEditForm(p => ({ ...p, amount: e.target.value }))} placeholder="Valor" type="number" step="0.01" className="h-8 text-sm" />
                        <Select value={editForm.account_id} onValueChange={v => setEditForm(p => ({ ...p, account_id: v }))}>
                          <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Conta" /></SelectTrigger>
                          <SelectContent>
                            {accounts.map((a: any) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" className="h-7 gap-1 gradient-primary text-primary-foreground" onClick={() => updateTransaction.mutate(tx.id)}>
                          <Check className="w-3 h-3" /> Salvar
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 gap-1" onClick={() => setEditingTx(null)}>
                          <XCircle className="w-3 h-3" /> Cancelar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {tx.type === 'income' ? <TrendingUp className="w-4 h-4 text-primary" /> : <TrendingDown className="w-4 h-4 text-accent" />}
                        <div>
                          <p className="text-sm font-medium text-foreground">{tx.description || tx.category}</p>
                          <p className="text-xs text-muted-foreground">
                            {tx.category} • {accounts.find((a: any) => a.id === tx.account_id)?.name || ''} • {format(new Date(tx.created_at), "dd/MM 'às' HH:mm")}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-semibold ${tx.type === 'income' ? 'text-primary' : 'text-accent'}`}>
                          {tx.type === 'income' ? '+' : '-'}R$ {Number(tx.amount).toFixed(2)}
                        </span>
                        <button onClick={() => startEditTx(tx)} className="text-muted-foreground hover:text-foreground transition-colors p-1">
                          <Edit2 className="w-3.5 h-3.5" />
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

      {/* Floating chat button */}
      <AnimatePresence>
        {!chatOpen && (
          <motion.button
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            onClick={() => setChatOpen(true)}
            className="absolute bottom-6 right-6 w-14 h-14 rounded-full gradient-primary text-primary-foreground shadow-lg hover:shadow-xl hover:scale-105 transition-all flex items-center justify-center z-20"
            title="Falar com Aura"
          >
            <MessageCircle className="w-6 h-6" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat panel */}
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
