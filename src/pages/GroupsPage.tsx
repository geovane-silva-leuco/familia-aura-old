import { useState } from 'react';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Users, Plus, Crown, User, Trash2, UserPlus } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const GroupsPage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupType, setGroupType] = useState<string>('family');
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [invitingGroupId, setInvitingGroupId] = useState<string | null>(null);
  const [searchEmail, setSearchEmail] = useState('');
  const [foundUsers, setFoundUsers] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

  const { data: groups = [] } = useQuery({
    queryKey: ['groups', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('groups').select('*, group_members(*)');
      return data || [];
    },
    enabled: !!user,
  });

  const memberIds = groups.flatMap((g: any) => g.group_members?.map((m: any) => m.user_id) || []);
  const { data: memberProfiles = [] } = useQuery({
    queryKey: ['member-profiles', ...memberIds],
    queryFn: async () => {
      if (memberIds.length === 0) return [];
      const { data } = await supabase.from('profiles').select('user_id, name, last_name').in('user_id', [...new Set(memberIds)]);
      return data || [];
    },
    enabled: memberIds.length > 0,
  });

  const getProfileName = (userId: string) => {
    if (userId === user?.id) return 'Você';
    const p = memberProfiles.find((p: any) => p.user_id === userId);
    return p ? `${p.name} ${p.last_name || ''}`.trim() : userId.slice(0, 8);
  };

  const createGroup = useMutation({
    mutationFn: async () => {
      if (!user || !groupName) return;
      const { data: group, error: gErr } = await supabase.from('groups').insert({
        name: groupName,
        type: groupType as any,
        created_by: user.id,
      }).select('id').single();
      if (gErr) throw gErr;
      if (group) {
        const { error: mErr } = await supabase.from('group_members').insert({
          group_id: group.id,
          user_id: user.id,
          role: 'admin' as any,
        });
        if (mErr) throw mErr;
        await logActivity(user.id, 'create', 'group', group.id, { name: groupName, type: groupType });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Grupo criado! 🎉');
      setGroupName(''); setGroupType('family'); setDialogOpen(false);
    },
    onError: (e: any) => toast.error(`Erro ao criar grupo: ${e.message}`),
  });

  const searchUsers = async () => {
    if (!searchEmail.trim()) return;
    setSearching(true);
    try {
      const { data } = await supabase
        .from('profiles')
        .select('user_id, name, last_name, phone')
        .or(`name.ilike.%${searchEmail}%,last_name.ilike.%${searchEmail}%,phone.ilike.%${searchEmail}%`);
      const filtered = (data || []).filter((p: any) => p.user_id !== user?.id);
      setFoundUsers(filtered);
      if (filtered.length === 0) toast.info('Nenhum usuário encontrado');
    } finally {
      setSearching(false);
    }
  };

  const addMember = useMutation({
    mutationFn: async ({ groupId, userId }: { groupId: string; userId: string }) => {
      const { data: existing } = await supabase
        .from('group_members')
        .select('id')
        .eq('group_id', groupId)
        .eq('user_id', userId)
        .maybeSingle();
      if (existing) throw new Error('Usuário já é membro deste grupo');
      const { error } = await supabase.from('group_members').insert({
        group_id: groupId,
        user_id: userId,
        role: 'member' as any,
      });
      if (error) throw error;
      await logActivity(user!.id, 'create', 'group_member', null, { groupId, userId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['member-profiles'] });
      toast.success('Membro adicionado! 🎉');
      setFoundUsers([]);
      setSearchEmail('');
      setInviteDialogOpen(false);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteGroup = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from('groups').delete().eq('id', id);
      await logActivity(user!.id, 'delete', 'group', id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Grupo removido');
    },
  });

  return (
    <div className="p-6 h-full overflow-y-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Grupos</h1>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2 gradient-primary text-primary-foreground"><Plus className="w-4 h-4" /> Novo grupo</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Criar grupo</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-4">
              <div><Label>Nome do grupo</Label><Input value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="Ex: Família Silva" /></div>
              <div>
                <Label>Tipo</Label>
                <Select value={groupType} onValueChange={setGroupType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="family">Família</SelectItem>
                    <SelectItem value="business">Empresa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={() => createGroup.mutate()} className="w-full gradient-primary text-primary-foreground" disabled={!groupName}>Criar grupo</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Invite member dialog */}
      <Dialog open={inviteDialogOpen} onOpenChange={(o) => { setInviteDialogOpen(o); if (!o) { setFoundUsers([]); setSearchEmail(''); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Adicionar membro</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>Buscar por nome ou telefone</Label>
              <div className="flex gap-2 mt-1">
                <Input value={searchEmail} onChange={e => setSearchEmail(e.target.value)} placeholder="Nome ou telefone do usuário" onKeyDown={e => e.key === 'Enter' && searchUsers()} />
                <Button onClick={searchUsers} disabled={searching} variant="outline">Buscar</Button>
              </div>
            </div>
            {foundUsers.length > 0 && (
              <div className="space-y-2">
                <Label>Usuários encontrados</Label>
                {foundUsers.map((u: any) => (
                  <div key={u.user_id} className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/30">
                    <div>
                      <p className="text-sm font-medium text-foreground">{u.name} {u.last_name || ''}</p>
                      {u.phone && <p className="text-xs text-muted-foreground">{u.phone}</p>}
                    </div>
                    <Button
                      size="sm"
                      onClick={() => invitingGroupId && addMember.mutate({ groupId: invitingGroupId, userId: u.user_id })}
                      className="gap-1"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Adicionar
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {groups.length === 0 ? (
        <Card className="p-8 shadow-soft border-border flex flex-col items-center justify-center text-center">
          <Users className="w-12 h-12 text-muted-foreground mb-4" />
          <h2 className="text-lg font-semibold text-foreground mb-2">Nenhum grupo ainda</h2>
          <p className="text-muted-foreground max-w-md">
            Crie um grupo para compartilhar agenda e finanças com sua família ou equipe.
          </p>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {groups.map((group: any) => (
            <motion.div key={group.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="p-5 shadow-soft border-border">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${group.type === 'family' ? 'bg-primary/10 text-primary' : 'bg-accent/10 text-accent'}`}>
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground">{group.name}</h3>
                      <p className="text-xs text-muted-foreground">{group.type === 'family' ? 'Família' : 'Empresa'} • {group.group_members?.length || 0} membros</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {group.created_by === user?.id && (
                      <>
                        <button
                          onClick={() => { setInvitingGroupId(group.id); setInviteDialogOpen(true); }}
                          className="p-1.5 text-muted-foreground hover:text-primary transition-colors rounded-md hover:bg-primary/10"
                          title="Adicionar membro"
                        >
                          <UserPlus className="w-4 h-4" />
                        </button>
                        <button onClick={() => deleteGroup.mutate(group.id)} className="p-1.5 text-muted-foreground hover:text-destructive transition-colors rounded-md hover:bg-destructive/10">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {group.group_members?.map((member: any) => (
                    <div key={member.id} className="flex items-center gap-2 text-sm">
                      {member.role === 'admin' ? <Crown className="w-3.5 h-3.5 text-accent" /> : <User className="w-3.5 h-3.5 text-muted-foreground" />}
                      <span className="text-foreground">{getProfileName(member.user_id)}</span>
                      <span className="text-xs text-muted-foreground">({member.role === 'admin' ? 'Admin' : 'Membro'})</span>
                    </div>
                  ))}
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};

export default GroupsPage;
