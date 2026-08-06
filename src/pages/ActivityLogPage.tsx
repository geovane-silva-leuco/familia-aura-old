import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Bot, User, Plus, Edit, Trash2, ArrowUpDown, LucideIcon } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Database } from '@/integrations/supabase/types';

type ActivityLog = Database['public']['Tables']['activity_logs']['Row'];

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

const actionIcon: Record<string, LucideIcon> = {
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
        .limit(200);
      return (data || []) as ActivityLog[];
    },
    enabled: !!user,
  });

  return (
    <div className="p-4 md:p-6 h-full overflow-y-auto space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Log de Atividades</h1>
        <p className="text-xs text-muted-foreground">Histórico de alterações e lançamentos</p>
      </div>

      {logs.length === 0 ? (
        <Card className="p-8 text-center shadow-soft border-border">
          <p className="text-muted-foreground text-sm">Nenhuma atividade registrada ainda.</p>
        </Card>
      ) : (
        <Card className="shadow-soft border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-[60px] text-[10px] font-semibold uppercase">Fonte</TableHead>
                <TableHead className="text-[10px] font-semibold uppercase">Ação</TableHead>
                <TableHead className="text-[10px] font-semibold uppercase">Tipo</TableHead>
                <TableHead className="text-[10px] font-semibold uppercase">Descrição</TableHead>
                <TableHead className="text-[10px] font-semibold uppercase text-right">Valor</TableHead>
                <TableHead className="text-[10px] font-semibold uppercase text-right w-[100px]">Data</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => {
                const isAura = log.source === 'aura';
                const details = (log.details as Record<string, string | number | boolean>) || {};
                const ActionIcon = actionIcon[log.action_type] || Edit;

                return (
                  <TableRow key={log.id} className="hover:bg-muted/30">
                    <TableCell className="py-2">
                      <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        isAura ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                      }`}>
                        {isAura ? <Bot className="w-3 h-3" /> : <User className="w-3 h-3" />}
                        {isAura ? 'Aura' : 'Manual'}
                      </span>
                    </TableCell>
                    <TableCell className="py-2">
                      <span className="text-xs flex items-center gap-1">
                        <ActionIcon className="w-3 h-3 text-muted-foreground" />
                        {actionLabel[log.action_type] || log.action_type}
                      </span>
                    </TableCell>
                    <TableCell className="py-2">
                      <span className="text-xs">{entityLabel[log.entity_type] || log.entity_type}</span>
                    </TableCell>
                    <TableCell className="py-2">
                      <p className="text-xs text-foreground truncate max-w-[200px]">
                        {details.description || details.title || details.name || '-'}
                      </p>
                      {details.old_account && details.new_account && (
                        <p className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                          <ArrowUpDown className="w-2.5 h-2.5" />
                          {details.old_account} → {details.new_account}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="py-2 text-right">
                      {details.amount ? (
                        <span className={`text-xs font-semibold ${details.type === 'income' ? 'text-primary' : 'text-accent'}`}>
                          {details.type === 'income' ? '+' : '-'}R$ {Number(details.amount).toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="py-2 text-right">
                      <span className="text-[10px] text-muted-foreground">
                        {format(new Date(log.created_at), "dd/MM HH:mm", { locale: ptBR })}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
};

export default ActivityLogPage;
