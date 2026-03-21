import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Bot, User, TrendingUp, TrendingDown, Calendar, CreditCard, Edit, Plus, Trash2 } from 'lucide-react';

const iconMap: Record<string, any> = {
  transaction: CreditCard,
  event: Calendar,
  account: CreditCard,
};

const actionLabel: Record<string, string> = {
  create: 'Criação',
  update: 'Edição',
  delete: 'Exclusão',
};

const entityLabel: Record<string, string> = {
  transaction: 'Transação',
  event: 'Evento',
  account: 'Conta',
};

const actionIcon: Record<string, any> = {
  create: Plus,
  update: Edit,
  delete: Trash2,
};

const ActivityLogPage = () => {
  const { user } = useAuth();

  const { data: logs = [] } = useQuery({
    queryKey: ['activity_logs', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('activity_logs')
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(100);
      return data || [];
    },
    enabled: !!user,
  });

  return (
    <div className="p-6 h-full overflow-y-auto space-y-6">
      <h1 className="text-2xl font-bold text-foreground">Log de Atividades</h1>
      <p className="text-sm text-muted-foreground">Histórico de todas as alterações e lançamentos do sistema</p>

      {logs.length === 0 ? (
        <Card className="p-8 text-center shadow-soft border-border">
          <p className="text-muted-foreground">Nenhuma atividade registrada ainda.</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {logs.map((log: any) => {
            const EntityIcon = iconMap[log.entity_type] || CreditCard;
            const ActionIcon = actionIcon[log.action_type] || Edit;
            const isAura = log.source === 'aura';
            const details = log.details || {};

            return (
              <Card key={log.id} className="p-4 shadow-soft border-border">
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${isAura ? 'bg-primary/10' : 'bg-muted'}`}>
                    {isAura ? <Bot className="w-5 h-5 text-primary" /> : <User className="w-5 h-5 text-muted-foreground" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${isAura ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                        {isAura ? '🤖 Aura' : '👤 Manual'}
                      </span>
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <ActionIcon className="w-3 h-3" />
                        {actionLabel[log.action_type] || log.action_type}
                      </span>
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <EntityIcon className="w-3 h-3" />
                        {entityLabel[log.entity_type] || log.entity_type}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-foreground mt-1">
                      {details.description || details.title || `${entityLabel[log.entity_type] || log.entity_type} ${actionLabel[log.action_type]?.toLowerCase() || ''}`}
                    </p>
                    {details.amount && (
                      <p className={`text-sm font-semibold ${details.type === 'income' ? 'text-primary' : 'text-accent'}`}>
                        {details.type === 'income' ? '+' : '-'}R$ {Number(details.amount).toFixed(2)}
                        {details.category && <span className="text-xs text-muted-foreground ml-2">• {details.category}</span>}
                      </p>
                    )}
                    {details.old_account && details.new_account && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Conta: {details.old_account} → {details.new_account}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {format(new Date(log.created_at), "dd/MM HH:mm", { locale: ptBR })}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ActivityLogPage;
