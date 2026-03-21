import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Wallet, TrendingUp, TrendingDown, Plus, PiggyBank, Building2, CreditCard, MessageCircle, X, Sparkles } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import ChatInterface from '@/components/ChatInterface';

const COLORS = ['hsl(168,60%,38%)', 'hsl(12,80%,62%)', 'hsl(220,60%,50%)', 'hsl(45,80%,55%)', 'hsl(280,60%,55%)', 'hsl(340,70%,55%)', 'hsl(160,50%,50%)', 'hsl(200,60%,45%)'];
const accountIcons: Record<string, any> = { wallet: Wallet, bank: Building2, savings: PiggyBank };

const RADIAN = Math.PI / 180;
const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, name }: any) => {
  const radius = outerRadius + 20;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  if (percent < 0.05) return null;
  return (
    <text x={x} y={y} fill="hsl(var(--foreground))" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize={11}>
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

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('accounts').select('*').eq('user_id', user!.id).order('created_at');
      return data || [];
    },
    enabled: !!user,
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['transactions', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('transactions').select('*').eq('user_id', user!.id).order('created_at', { ascending: false }).limit(50);
      return data || [];
    },
    enabled: !!user,
  });

  const createAccount = useMutation({
    mutationFn: async () => {
      if (!user || !accName) return;
      await supabase.from('accounts').insert({ user_id: user.id, name: accName, type: accType as any });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      toast.success('Conta criada! 🏦');
      setAccName(''); setAccType('wallet'); setDialogOpen(false);
    },
    onError: () => toast.error('Erro ao criar conta'),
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
  const pieData = Object.entries(expensesByCategory).map(([name, value]) => ({ name, value }));

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    return format(d, 'yyyy-MM-dd');
  });
  const barData = last7Days.map(day => {
    const dayExpenses = transactions.filter((t: any) => t.type === 'expense' && t.created_at.startsWith(day)).reduce((s, t: any) => s + Number(t.amount), 0);
    const dayIncome = transactions.filter((t: any) => t.type === 'income' && t.created_at.startsWith(day)).reduce((s, t: any) => s + Number(t.amount), 0);
    return { day: format(new Date(day + 'T12:00:00'), 'dd/MM'), gastos: dayExpenses, receitas: dayIncome };
  });

  return (
    <div className="relative h-full">
      <div className="p-6 h-full overflow-y-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-foreground">Financeiro</h1>
          <div className="flex gap-2">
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

        {/* Summary cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="p-4 shadow-soft border-border">
              <p className="text-xs text-muted-foreground">Saldo total</p>
              <p className={`text-2xl font-bold ${totalBalance >= 0 ? 'text-primary' : 'text-destructive'}`}>R$ {totalBalance.toFixed(2)}</p>
            </Card>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
            <Card className="p-4 shadow-soft border-border">
              <p className="text-xs text-muted-foreground flex items-center gap-1"><TrendingUp className="w-3 h-3 text-primary" /> Receitas</p>
              <p className="text-2xl font-bold text-primary">R$ {totalIncome.toFixed(2)}</p>
            </Card>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <Card className="p-4 shadow-soft border-border">
              <p className="text-xs text-muted-foreground flex items-center gap-1"><TrendingDown className="w-3 h-3 text-accent" /> Gastos</p>
              <p className="text-2xl font-bold text-accent">R$ {totalExpense.toFixed(2)}</p>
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
                      <p className={`text-lg font-bold ${Number(acc.balance) >= 0 ? 'text-primary' : 'text-destructive'}`}>R$ {Number(acc.balance).toFixed(2)}</p>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* Charts */}
        <div className="grid md:grid-cols-2 gap-6">
          {pieData.length > 0 && (
            <Card className="p-5 shadow-soft border-border">
              <h2 className="text-base font-semibold text-foreground mb-3">Gastos por categoria</h2>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={65}
                    label={renderCustomLabel}
                    labelLine={true}
                  >
                    {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </Card>
          )}

          {barData.some(d => d.gastos > 0 || d.receitas > 0) && (
            <Card className="p-5 shadow-soft border-border">
              <h2 className="text-base font-semibold text-foreground mb-3">Últimos 7 dias</h2>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip formatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                  <Bar dataKey="receitas" fill="hsl(168,60%,38%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="gastos" fill="hsl(12,80%,62%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          )}
        </div>

        {/* Transaction history */}
        <Card className="p-5 shadow-soft border-border">
          <h2 className="text-base font-semibold text-foreground mb-3">Histórico de transações</h2>
          {transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma transação. Diga à Aura: "Comprei pão por 5 reais" ou "Recebi 2000 de salário"</p>
          ) : (
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {transactions.map((tx: any) => (
                <div key={tx.id} className="flex items-center justify-between p-3 rounded-lg bg-muted">
                  <div className="flex items-center gap-3">
                    {tx.type === 'income' ? <TrendingUp className="w-4 h-4 text-primary" /> : <TrendingDown className="w-4 h-4 text-accent" />}
                    <div>
                      <p className="text-sm font-medium text-foreground">{tx.description || tx.category}</p>
                      <p className="text-xs text-muted-foreground">{tx.category} • {format(new Date(tx.created_at), "dd/MM 'às' HH:mm")}</p>
                    </div>
                  </div>
                  <span className={`text-sm font-semibold ${tx.type === 'income' ? 'text-primary' : 'text-accent'}`}>
                    {tx.type === 'income' ? '+' : '-'}R$ {Number(tx.amount).toFixed(2)}
                  </span>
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
