import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Shield, Users, Search, Clock, AlertTriangle, Pencil, Save } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Database } from '@/integrations/supabase/types';

type Profile = Database['public']['Tables']['profiles']['Row'];
type AdminLog = Database['public']['Tables']['admin_logs']['Row'];

interface EditingProfile {
  id: string;
  user_id: string;
  name: string;
  last_name: string;
  phone: string;
  user_type: string;
  marital_status: string;
}

const AdminPage = () => {
  const { user } = useAuth();
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<EditingProfile | null>(null);

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ['admin-profiles'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
      return (data || []) as Profile[];
    },
    enabled: isAdmin,
  });

  const { data: logs = [] } = useQuery({
    queryKey: ['admin-logs'],
    queryFn: async () => {
      const { data } = await supabase.from('admin_logs').select('*').order('created_at', { ascending: false }).limit(20);
      return (data || []) as AdminLog[];
    },
    enabled: isAdmin,
  });

  const logAction = async (action: string, targetUserId?: string, details?: Record<string, unknown>) => {
    if (!user) return;
    await supabase.from('admin_logs').insert([{
      admin_id: user.id,
      action,
      target_user_id: targetUserId || null,
      details: (details as any) || null, // eslint-disable-line @typescript-eslint/no-explicit-any
    }]);
    queryClient.invalidateQueries({ queryKey: ['admin-logs'] });
  };

  const updateProfile = useMutation({
    mutationFn: async (profile: EditingProfile) => {
      const { error } = await supabase.from('profiles').update({
        name: profile.name,
        last_name: profile.last_name,
        phone: profile.phone,
        user_type: profile.user_type as Profile['user_type'],
        marital_status: profile.marital_status,
      }).eq('id', profile.id);
      if (error) throw error;
      await logAction('update_profile', profile.user_id, {
        updated_name: profile.name,
        updated_type: profile.user_type,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-profiles'] });
      setEditing(null);
      toast.success('Perfil atualizado com sucesso.');
    },
    onError: () => toast.error('Erro ao atualizar perfil.'),
  });

  if (!isAdmin) return <Navigate to="/app" replace />;

  const filtered = (profiles as Profile[]).filter((p) =>
    p.name?.toLowerCase().includes(search.toLowerCase()) ||
    p.last_name?.toLowerCase().includes(search.toLowerCase()) ||
    p.phone?.includes(search) ||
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
            {(profiles as Profile[]).filter((p) => p.user_type === 'individual').length} individual,{' '}
            {(profiles as Profile[]).filter((p) => p.user_type === 'family').length} família,{' '}
            {(profiles as Profile[]).filter((p) => p.user_type === 'business').length} empresa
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
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nome ou telefone..." className="pl-10 h-9" />
          </div>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : (
          <div className="space-y-2 max-h-[400px] overflow-y-auto">
            {(filtered as Profile[]).map((profile) => (
              <motion.div key={profile.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center justify-between p-3 rounded-lg bg-muted">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-background flex items-center justify-center text-sm font-bold text-foreground">
                    {profile.name?.[0]?.toUpperCase() || '?'}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{profile.name || 'Sem nome'} {profile.last_name || ''}</p>
                    <p className="text-xs text-muted-foreground">
                      {profile.user_type} • {profile.phone || 'Sem telefone'} • Desde {format(new Date(profile.created_at), 'dd/MM/yyyy')}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs gap-1"
                    onClick={() => setEditing({
                      id: profile.id,
                      user_id: profile.user_id,
                      name: profile.name || '',
                      last_name: profile.last_name || '',
                      phone: profile.phone || '',
                      user_type: profile.user_type || 'individual',
                      marital_status: profile.marital_status || '',
                    })}
                  >
                    <Pencil className="w-3.5 h-3.5" /> Editar
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </Card>

      {/* Edit Dialog */}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar perfil de {editing?.name}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Nome</Label>
                  <Input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Sobrenome</Label>
                  <Input value={editing.last_name} onChange={e => setEditing({ ...editing, last_name: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Telefone</Label>
                <Input value={editing.phone} onChange={e => setEditing({ ...editing, phone: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Tipo de usuário</Label>
                  <Select value={editing.user_type} onValueChange={v => setEditing({ ...editing, user_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="individual">Individual</SelectItem>
                      <SelectItem value="family">Família</SelectItem>
                      <SelectItem value="business">Empresa</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Estado civil</Label>
                  <Input value={editing.marital_status} onChange={e => setEditing({ ...editing, marital_status: e.target.value })} />
                </div>
              </div>
              <Button
                className="w-full gradient-primary text-primary-foreground gap-2"
                onClick={() => updateProfile.mutate(editing)}
                disabled={updateProfile.isPending}
              >
                <Save className="w-4 h-4" /> Salvar alterações
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Audit log */}
      <Card className="p-5 shadow-soft border-border">
        <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4" /> Log de auditoria
        </h2>
        {logs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma ação registrada ainda.</p>
        ) : (
          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            {(logs as AdminLog[]).map((log) => (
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
