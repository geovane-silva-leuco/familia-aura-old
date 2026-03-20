import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Users, Plus, Crown, User, Trash2, Mail } from 'lucide-react';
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
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitingGroupId, setInvitingGroupId] = useState<string | null>(null);

  const { data: groups = [] } = useQuery({
    queryKey: ['groups', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('groups').select('*, group_members(*)');
      return data || [];
    },
    enabled: !!user,
  });

  const createGroup = useMutation({
    mutationFn: async () => {
      if (!user || !groupName) return;
      const { data: group } = await supabase.from('groups').insert({
        name: groupName,
        type: groupType as any,
        created_by: user.id,
      }).select('id').single();
      if (group) {
        await supabase.from('group_members').insert({
          group_id: group.id,
          user_id: user.id,
          role: 'admin' as any,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Grupo criado! 🎉');
      setGroupName(''); setGroupType('family'); setDialogOpen(false);
    },
    onError: () => toast.error('Erro ao criar grupo'),
  });

  const deleteGroup = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from('groups').delete().eq('id', id);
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
                  {group.created_by === user?.id && (
                    <button onClick={() => deleteGroup.mutate(group.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {group.group_members?.map((member: any) => (
                    <div key={member.id} className="flex items-center gap-2 text-sm">
                      {member.role === 'admin' ? <Crown className="w-3.5 h-3.5 text-accent" /> : <User className="w-3.5 h-3.5 text-muted-foreground" />}
                      <span className="text-foreground">{member.user_id === user?.id ? 'Você' : member.user_id.slice(0, 8)}</span>
                      <span className="text-xs text-muted-foreground">({member.role})</span>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-muted-foreground mt-3 pt-3 border-t border-border">
                  💡 Convites por email estarão disponíveis em breve
                </p>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};

export default GroupsPage;
