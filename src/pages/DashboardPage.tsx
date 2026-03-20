import { useAuth } from '@/hooks/useAuth';
import { Card } from '@/components/ui/card';
import { MessageCircle, Calendar, Wallet, Users } from 'lucide-react';
import { motion } from 'framer-motion';

const stats = [
  { icon: MessageCircle, label: 'Conversas', value: '—', color: 'text-primary' },
  { icon: Calendar, label: 'Eventos hoje', value: '—', color: 'text-accent' },
  { icon: Wallet, label: 'Saldo', value: '—', color: 'text-primary' },
  { icon: Users, label: 'Grupos', value: '—', color: 'text-accent' },
];

const DashboardPage = () => {
  const { user } = useAuth();
  const name = user?.user_metadata?.name || 'Usuário';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';

  return (
    <div className="p-6 space-y-8 overflow-y-auto h-full">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-bold text-foreground">
          {greeting}, {name.split(' ')[0]}! 👋
        </h1>
        <p className="text-muted-foreground mt-1">Aqui está um resumo do seu dia.</p>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
          >
            <Card className="p-5 shadow-soft border-border hover:shadow-card transition-shadow">
              <div className="flex items-center gap-3">
                <div className={`${stat.color}`}>
                  <stat.icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                  <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                </div>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      <Card className="p-6 shadow-soft border-border">
        <h2 className="text-lg font-semibold text-foreground mb-2">💡 Dica da Aura</h2>
        <p className="text-muted-foreground">
          Converse comigo pelo chat para organizar sua agenda, registrar gastos ou criar tarefas. 
          Basta digitar naturalmente como se estivesse falando com uma secretária!
        </p>
      </Card>
    </div>
  );
};

export default DashboardPage;
