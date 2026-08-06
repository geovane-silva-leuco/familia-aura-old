import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Folder, Plus, Trash2, Edit2, X, Check, MessageCircle, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';

interface ChatFolder {
  id: string;
  name: string;
  instructions: string;
  created_at: string;
}

interface ChatFolderSidebarProps {
  activeFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
}

const ChatFolderSidebar = ({ activeFolderId, onSelectFolder }: ChatFolderSidebarProps) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingFolder, setEditingFolder] = useState<ChatFolder | null>(null);
  const [editName, setEditName] = useState('');
  const [editInstructions, setEditInstructions] = useState('');

  const { data: folders = [] } = useQuery({
    queryKey: ['chat_folders', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase
        .from('chat_folders')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });
      return (data || []) as ChatFolder[];
    },
    enabled: !!user,
  });

  const createFolder = useMutation({
    mutationFn: async (name: string) => {
      if (!user) return;
      if (folders.length >= 5) {
        throw new Error('Limite de 5 pastas atingido. Exclua uma para criar outra.');
      }
      await supabase.from('chat_folders').insert({ user_id: user.id, name });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat_folders'] });
      setIsCreating(false);
      setNewName('');
      toast.success('Pasta criada!');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateFolder = useMutation({
    mutationFn: async ({ id, name, instructions }: { id: string; name: string; instructions: string }) => {
      await supabase.from('chat_folders').update({ name, instructions }).eq('id', id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat_folders'] });
      setEditingFolder(null);
      toast.success('Pasta atualizada!');
    },
  });

  const deleteFolder = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from('chat_folders').delete().eq('id', id);
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['chat_folders'] });
      if (activeFolderId === id) onSelectFolder(null);
      toast.success('Pasta excluída');
    },
  });

  return (
    <>
      <div className="p-2">
        <div className="rounded-2xl border border-border/70 bg-background/70 p-2 shadow-soft">
          <button
            onClick={() => onSelectFolder(null)}
            className={cn(
              'flex w-full items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold transition-all',
              activeFolderId === null
                ? 'bg-primary text-primary-foreground shadow-md'
                : 'text-foreground hover:bg-muted'
            )}
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">Chat principal</span>
          </button>

          <div className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Pastas salvas
          </div>

          <div className="ml-3 flex flex-col gap-1 border-l border-border/70 pl-3">
            {folders.map((folder) => (
              <div key={folder.id} className="group flex items-center gap-1">
                <button
                  onClick={() => onSelectFolder(folder.id)}
                  className={cn(
                    'flex-1 flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-all truncate',
                    activeFolderId === folder.id
                      ? 'bg-primary text-primary-foreground shadow-md'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <Folder className="w-4 h-4 shrink-0" />
                  <span className="truncate">{folder.name}</span>
                </button>
                <button
                  onClick={() => {
                    setEditingFolder(folder);
                    setEditName(folder.name);
                    setEditInstructions(folder.instructions || '');
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-muted transition-all"
                  title="Configurar"
                >
                  <Settings2 className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
                <button
                  onClick={() => deleteFolder.mutate(folder.id)}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-destructive/20 transition-all"
                  title="Excluir"
                >
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </button>
              </div>
            ))}

            {isCreating ? (
              <div className="flex items-center gap-1 mt-1">
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nome da pasta"
                  className="h-8 text-xs"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newName.trim()) createFolder.mutate(newName.trim());
                    if (e.key === 'Escape') setIsCreating(false);
                  }}
                />
                <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => newName.trim() && createFolder.mutate(newName.trim())}>
                  <Check className="w-3.5 h-3.5" />
                </Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => setIsCreating(false)}>
                  <X className="w-3.5 h-3.5" />
                </Button>
              </div>
            ) : (
              folders.length < 5 && (
                <button
                  onClick={() => setIsCreating(true)}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nova pasta ({folders.length}/5)
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* Edit folder dialog */}
      <Dialog open={!!editingFolder} onOpenChange={(open) => !open && setEditingFolder(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Configurar pasta</DialogTitle>
            <DialogDescription>Edite o nome e as instruções para a Aura nesta pasta.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Nome</label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Instruções para a Aura</label>
              <p className="text-xs text-muted-foreground mb-1">
                Ex: "Responda sempre como consultor financeiro" ou "Foque em receitas saudáveis"
              </p>
              <Textarea
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
                rows={4}
                placeholder="Instruções personalizadas para esta pasta..."
                className="mt-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingFolder(null)}>Cancelar</Button>
            <Button onClick={() => editingFolder && updateFolder.mutate({ id: editingFolder.id, name: editName, instructions: editInstructions })}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ChatFolderSidebar;
