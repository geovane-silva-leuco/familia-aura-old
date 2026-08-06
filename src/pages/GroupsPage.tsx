import { useState } from 'react';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Users, Plus, Crown, User, Trash2, Mail, Check, X } from 'lucide-react';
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
  const [inviteEmail, setInviteEmail] = useState('');

  const { data: groups = [] } = useQuery({
    queryKey: ['groups', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('groups').select('*, group_members(*)');
      return data || [];
    },
    enabled: !!user,
  });

  // Fetch pending invitations for this user
  const { data: pendingInvitations = [] } = useQuery({
    queryKey: ['group-invitations', user?.email],
    queryFn: async () => {
      const { data } = await supabase
        .from('group_invitations')
        .select('*, groups(name, type)')
        .eq('status', 'pending');
      return data || [];
    },
    enabled: !!user?.email,
  });

  const memberIds = groups.flatMap((g) => g.group_members?.map((m) => m.user_id) || []);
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
    const p = memberProfiles.find((p) => (p as { user_id: string }).user_id === userId);
    return p ? `${p.name} ${p.last_name || ''}`.trim() : userId.slice(0, 8);
  };

  const createGroup = useMutation({
    mutationFn: async () => {
      if (!user || !groupName) return;
      const { data: group, error: gErr } = await supabase.from('groups').insert({
        name: groupName,
        type: groupType as 'family' | 'business',
        created_by: user.id,
      }).select('id').single();
      if (gErr) throw gErr;
      if (group) {
        const { error: mErr } = await supabase.from('group_members').insert({
          group_id: group.id,
          user_id: user.id,
          role: 'admin',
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
    onError: (e) => {
      const error = e as Error;
      toast.error(`Erro ao criar grupo: ${error.message}`);
    },
  });

  const sendInvite = useMutation({
    mutationFn: async () => {
      if (!user || !invitingGroupId || !inviteEmail.trim()) return;
      if (inviteEmail.toLowerCase() === user.email?.toLowerCase()) {
        throw new Error('Você não pode convidar a si mesmo.');
      }
      const { error } = await supabase.from('group_invitations').insert({
        group_id: invitingGroupId,
        invited_email: inviteEmail.trim().toLowerCase(),
        invited_by: user.id,
      });
      if (error) {
        if (error.code === '23505') throw new Error('Este e-mail já foi convidado para este grupo.');
        throw error;
      }
    },
    onSuccess: () => {
      toast.success('Convite enviado! O usuário verá na tela de Grupos.');
      setInviteEmail('');
      setInviteDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ['group-invitations'] });
    },
    onError: (e) => {
      const error = e as Error;
      toast.error(error.message);
    },
  });

  const respondInvitation = useMutation({
    mutationFn: async ({ invitationId, groupId, accept }: { invitationId: string; groupId: string; accept: boolean }) => {
      if (accept) {
        // Add as member
        const { error: mErr } = await supabase.from('group_members').insert({
          group_id: groupId,
          user_id: user!.id,
          role: 'member',
        });
        if (mErr) throw mErr;
      }
      // Update invitation status
      const { error } = await supabase.from('group_invitations')
        .update({ status: accept ? 'accepted' : 'rejected' })
        .eq('id', invitationId);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['group-invitations'] });
      toast.success(vars.accept ? 'Você entrou no grupo! 🎉' : 'Convite recusado.');
    },
    onError: (e) => {
      const error = e as Error;
      toast.error(error.message);
    },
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

      {/* Pending invitations */}
      {pendingInvitations.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Convites pendentes</h2>
          {pendingInvitations.map((inv: any) => (
            <motion.div key={inv.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="p-4 shadow-soft border-primary/20 bg-primary/5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Mail className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">
                        {inv.groups?.name || 'Grupo'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {inv.groups?.type === 'family' ? 'Família' : 'Empresa'} • Convite recebido
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => respondInvitation.mutate({ invitationId: inv.id, groupId: inv.group_id, accept: true })}
                      className="gap-1 gradient-primary text-primary-foreground"
                    >
                      <Check className="w-3.5 h-3.5" /> Aceitar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => respondInvitation.mutate({ invitationId: inv.id, groupId: inv.group_id, accept: false })}
                      className="gap-1"
                    >
                      <X className="w-3.5 h-3.5" /> Recusar
                    </Button>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      {/* Invite member dialog */}
      <Dialog open={inviteDialogOpen} onOpenChange={(o) => { setInviteDialogOpen(o); if (!o) setInviteEmail(''); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Convidar membro por e-mail</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>E-mail do usuário</Label>
              <Input
                type="email"
                value={inviteEmail}
                onChange={e => setInviteEmail(e.target.value)}
                placeholder="email@exemplo.com"
                onKeyDown={e => e.key === 'Enter' && sendInvite.mutate()}
              />
              <p className="text-xs text-muted-foreground mt-1">
                O convite aparecerá na tela de Grupos do usuário convidado.
              </p>
            </div>
            <Button
              onClick={() => sendInvite.mutate()}
              className="w-full gradient-primary text-primary-foreground gap-2"
              disabled={!inviteEmail.trim() || sendInvite.isPending}
            >
              <Mail className="w-4 h-4" /> Enviar convite
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {groups.length === 0 && pendingInvitations.length === 0 ? (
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
                          title="Convidar membro"
                        >
                          <Mail className="w-4 h-4" />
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
