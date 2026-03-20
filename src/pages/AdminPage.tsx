import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Shield, Users, Search, Clock, AlertTriangle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';

const AdminPage = () => {
  const { user } = useAuth();
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ['admin-profiles'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
      return data || [];
    },
    enabled: isAdmin,
  });

  const { data: logs = [] } = useQuery({
    queryKey: ['admin-logs'],
    queryFn: async () => {
      const { data } = await supabase.from('admin_logs').select('*').order('created_at', { ascending: false }).limit(20);
      return data || [];
    },
    enabled: isAdmin,
  });

  const logAction = async (action: string, targetUserId?: string, details?: any) => {
    if (!user) return;
    await supabase.from('admin_logs').insert({
      admin_id: user.id,
      action,
      target_user_id: targetUserId || null,
      details: details || null,
    });
    queryClient.invalidateQueries({ queryKey: ['admin-logs'] });
  };

  if (!isAdmin) return <Navigate to="/app" replace />;

  const filtered = profiles.filter((p: any) =>
    p.name?.toLowerCase().includes(search.toLowerCase()) ||
    p.user_id?.includes(search)
  );

  return (
    <div className="p-6 h-full overflow-y-auto space-y-6">
      <div className="flex items-center gap-3">
        <Shield className="w-6 h-6 text-primary" />
        <h1 className="text-2xl font-bold text-foreground">Painel Admin</h1>
      </div>

      <Card className="p-4 shadow-soft border-border bg-accent/5">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <AlertTriangle className="w-4 h-4 text-accent" />
          <span><strong>LGPD:</strong> Este painel mostra apenas dados básicos. Dados financeiros e mensagens são protegidos.</span>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <Card className="p-4 shadow-soft border-border">
          <p className="text-xs text-muted-foreground">Total de usuários</p>
          <p className="text-2xl font-bold text-foreground">{profiles.length}</p>
        </Card>
        <Card className="p-4 shadow-soft border-border">
          <p className="text-xs text-muted-foreground">Ações registradas</p>
          <p className="text-2xl font-bold text-foreground">{logs.length}</p>
        </Card>
        <Card className="p-4 shadow-soft border-border">
          <p className="text-xs text-muted-foreground">Tipos de usuário</p>
          <p className="text-sm text-foreground mt-1">
            {profiles.filter((p: any) => p.user_type === 'individual').length} individual,{' '}
            {profiles.filter((p: any) => p.user_type === 'family').length} família,{' '}
            {profiles.filter((p: any) => p.user_type === 'business').length} empresa
          </p>
        </Card>
      </div>

      {/* Users */}
      <Card className="p-5 shadow-soft border-border">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
            <Users className="w-4 h-4" /> Usuários
          </h2>
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nome..." className="pl-10 h-9" />
          </div>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : (
          <div className="space-y-2 max-h-[400px] overflow-y-auto">
            {filtered.map((profile: any) => (
              <motion.div key={profile.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center justify-between p-3 rounded-lg bg-muted">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-background flex items-center justify-center text-sm font-bold text-foreground">
                    {profile.name?.[0]?.toUpperCase() || '?'}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{profile.name || 'Sem nome'}</p>
                    <p className="text-xs text-muted-foreground">
                      {profile.user_type} • Desde {format(new Date(profile.created_at), 'dd/MM/yyyy')}
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs"
                  onClick={async () => {
                    await logAction('view_profile', profile.user_id, { viewed_name: profile.name });
                    toast.info(`Perfil de ${profile.name} visualizado. Ação registrada.`);
                  }}
                >
                  Ver detalhes
                </Button>
              </motion.div>
            ))}
          </div>
        )}
      </Card>

      {/* Audit log */}
      <Card className="p-5 shadow-soft border-border">
        <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4" /> Log de auditoria
        </h2>
        {logs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma ação registrada ainda.</p>
        ) : (
          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            {logs.map((log: any) => (
              <div key={log.id} className="flex items-center gap-3 p-2 rounded-lg bg-muted text-sm">
                <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="text-foreground">{log.action}</span>
                <span className="text-xs text-muted-foreground ml-auto">{format(new Date(log.created_at), 'dd/MM HH:mm')}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default AdminPage;
