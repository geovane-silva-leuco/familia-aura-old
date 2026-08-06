import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MessageCircle, Calendar, Wallet, Users, TrendingUp, TrendingDown, Smartphone, Download, User } from 'lucide-react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { FamilyDashboard } from '@/components/finance/FamilyDashboard';
import { formatCurrency } from '@/lib/finance-dashboard';

const DashboardPage = () => {
  const { user } = useAuth();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null); // Keep any for BeforeInstallPromptEvent as it's non-standard
  const [isInstalled, setIsInstalled] = useState(false);
  const [viewMode, setViewMode] = useState<'personal' | 'family'>('personal');

  useEffect(() => {
    const handler = (e: Event) => { e.preventDefault(); setDeferredPrompt(e); };
    window.addEventListener('beforeinstallprompt', handler);
    if (window.matchMedia('(display-mode: standalone)').matches) setIsInstalled(true);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const name = user?.user_metadata?.name || 'Usuário';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';

  // Check if user has family groups
  const { data: hasFamilyGroup = false } = useQuery({
    queryKey: ['has-family-group', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('group_members')
        .select('group_id, groups!inner(type)')
        .eq('user_id', user!.id);
      return (data || []).some((g) => (g.groups as { type: string }).type === 'family');
    },
    enabled: !!user,
  });

  const { data: messageCount = 0 } = useQuery({
    queryKey: ['messageCount', user?.id],
    queryFn: async () => {
      const { count } = await supabase.from('messages').select('*', { count: 'exact', head: true }).eq('user_id', user!.id);
      return count || 0;
    },
    enabled: !!user,
  });

  const { data: todayEvents = [] } = useQuery({
    queryKey: ['todayEvents', user?.id],
    queryFn: async () => {
      const today = new Date();
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
      const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).toISOString();
      const { data } = await supabase.from('events').select('*').eq('user_id', user!.id).gte('start_time', start).lt('start_time', end).order('start_time');
      return data || [];
    },
    enabled: !!user,
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('accounts').select('*').eq('user_id', user!.id);
      return data || [];
    },
    enabled: !!user,
  });

  const { data: recentTransactions = [] } = useQuery({
    queryKey: ['recentTransactions', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('transactions').select('*').eq('user_id', user!.id).order('created_at', { ascending: false }).limit(5);
      return data || [];
    },
    enabled: !!user,
  });

  const totalBalance = accounts.reduce((sum, a) => sum + Number(a.balance), 0);

  const stats = [
    { icon: MessageCircle, label: 'Mensagens', value: String(messageCount), color: 'text-primary', link: '/app' },
    { icon: Calendar, label: 'Eventos hoje', value: String(todayEvents.length), color: 'text-accent', link: '/app/calendar' },
    { icon: Wallet, label: 'Saldo total', value: formatCurrency(totalBalance), color: 'text-primary', link: '/app/finance' },
    { icon: Users, label: 'Contas', value: String(accounts.length), color: 'text-accent', link: '/app/finance' },
  ];

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6 overflow-y-auto h-full">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{greeting}, {name.split(' ')[0]}! 👋</h1>
          <p className="text-muted-foreground mt-1 text-sm">{format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR })}</p>
        </div>

        {/* Personal / Family toggle */}
        {hasFamilyGroup && (
          <div className="inline-flex rounded-xl border border-border/70 bg-background p-1 shadow-soft self-start">
            <Button
              className="rounded-lg text-xs gap-1.5"
              onClick={() => setViewMode('personal')}
              size="sm"
              variant={viewMode === 'personal' ? 'default' : 'ghost'}
            >
              <User className="w-3.5 h-3.5" /> Pessoal
            </Button>
            <Button
              className={`rounded-lg text-xs gap-1.5 ${viewMode === 'family' ? 'gradient-primary text-primary-foreground hover:opacity-95' : ''}`}
              onClick={() => setViewMode('family')}
              size="sm"
              variant={viewMode === 'family' ? 'default' : 'ghost'}
            >
              <Users className="w-3.5 h-3.5" /> Família
            </Button>
          </div>
        )}
      </motion.div>

      {viewMode === 'family' && hasFamilyGroup ? (
        /* Full family view */
        <FamilyDashboard />
      ) : (
        /* Personal view */
        <>
          {/* Stats grid */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {stats.map((stat, i) => (
              <motion.div key={stat.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
                <Link to={stat.link}>
                  <Card className="p-3 sm:p-4 shadow-soft border-border hover:shadow-card transition-all cursor-pointer">
                    <div className={`${stat.color} mb-1 sm:mb-2`}><stat.icon className="w-4 h-4 sm:w-5 sm:h-5" /></div>
                    <p className="text-[10px] sm:text-xs text-muted-foreground">{stat.label}</p>
                    <p className="text-lg sm:text-xl font-bold text-foreground truncate">{stat.value}</p>
                  </Card>
                </Link>
              </motion.div>
            ))}
          </div>

          {/* Events and Transactions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <Card className="p-4 sm:p-5 shadow-soft border-border">
              <h2 className="text-sm sm:text-base font-semibold text-foreground mb-3 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-accent" /> Agenda de hoje
              </h2>
              {todayEvents.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum evento hoje. Aproveite! 🎉</p>
              ) : (
                <div className="space-y-2">
                  {todayEvents.map((ev) => (
                    <div key={ev.id} className="flex items-center gap-3 p-2 rounded-lg bg-muted">
                      <div className="w-1 h-8 rounded-full bg-primary flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{ev.title}</p>
                        <p className="text-xs text-muted-foreground">{format(new Date(ev.start_time), 'HH:mm')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-4 sm:p-5 shadow-soft border-border">
              <h2 className="text-sm sm:text-base font-semibold text-foreground mb-3 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-primary" /> Últimas movimentações
              </h2>
              {recentTransactions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma transação ainda. Diga à Aura: "Comprei café por 5 reais"</p>
              ) : (
                <div className="space-y-2">
                  {recentTransactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between p-2 rounded-lg bg-muted gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {tx.type === 'income' ? <TrendingUp className="w-4 h-4 text-primary flex-shrink-0" /> : <TrendingDown className="w-4 h-4 text-accent flex-shrink-0" />}
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{tx.description || tx.category}</p>
                          <p className="text-xs text-muted-foreground truncate">{tx.category}</p>
                        </div>
                      </div>
                      <span className={`text-sm font-semibold flex-shrink-0 ${tx.type === 'income' ? 'text-primary' : 'text-accent'}`}>
                        {tx.type === 'income' ? '+' : '-'}R$ {Number(tx.amount).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {/* Install App Section */}
      {!isInstalled && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <Card className="p-4 sm:p-6 shadow-soft border-border bg-gradient-to-br from-primary/5 to-accent/5">
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
              <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl gradient-primary flex items-center justify-center flex-shrink-0">
                <Smartphone className="w-6 h-6 sm:w-8 sm:h-8 text-primary-foreground" />
              </div>
              <div className="flex-1 text-center sm:text-left">
                <h2 className="text-base sm:text-lg font-bold text-foreground">Instale o FamilIA</h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1">Tenha a Aura sempre na palma da mão!</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                {deferredPrompt ? (
                  <Button
                    size="sm"
                    className="gap-2 gradient-primary text-primary-foreground"
                    onClick={async () => {
                      deferredPrompt.prompt();
                      const { outcome } = await deferredPrompt.userChoice;
                      if (outcome === 'accepted') setIsInstalled(true);
                      setDeferredPrompt(null);
                    }}
                  >
                    <Download className="w-4 h-4" /> Instalar
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" className="gap-2" asChild>
                    <a href="https://familia-aura.lovable.app" target="_blank" rel="noopener noreferrer">
                      <Download className="w-4 h-4" /> Instalar PWA
                    </a>
                  </Button>
                )}
              </div>
            </div>
            <p className="text-[10px] sm:text-xs text-muted-foreground mt-3 text-center sm:text-left">
              📱 Android: Chrome → ⋮ → "Adicionar à tela inicial" · 🍎 iOS: Safari → ↑ → "Adicionar à Tela de Início"
            </p>
          </Card>
        </motion.div>
      )}
    </div>
  );
};

export default DashboardPage;
