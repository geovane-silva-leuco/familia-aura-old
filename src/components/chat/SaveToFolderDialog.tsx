import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Database } from '@/integrations/supabase/types';

type MessageInsert = Database['public']['Tables']['messages']['Insert'];

interface FolderMessage {
  action: Database['public']['Tables']['messages']['Row']['action'];
  content: string;
  intent: string | null;
}

interface SaveToFolderDialogProps {
  message: FolderMessage | null;
  onFolderSelected?: (folderId: string | null) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

const suggestFolderName = (content: string) => {
  const normalized = content
    .replace(/[\n*#>`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return normalized.split(' ').slice(0, 4).join(' ').slice(0, 32) || 'Nova pasta';
};

const SaveToFolderDialog = ({ message, onFolderSelected, onOpenChange, open }: SaveToFolderDialogProps) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');

  const { data: folders = [] } = useQuery({
    queryKey: ['chat_folders', user?.id],
    queryFn: async () => {
      if (!user) return [];

      const { data, error } = await supabase
        .from('chat_folders')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return data || [];
    },
    enabled: open && !!user,
  });

  useEffect(() => {
    if (open && message) {
      setName(suggestFolderName(message.content));
      setInstructions('');
    }
  }, [message, open]);

  const isFull = folders.length >= 5;

  const helperText = useMemo(() => {
    if (isFull) return 'Você já atingiu o limite de 5 pastas. Exclua uma para salvar esta resposta.';
    return 'Crie uma pasta a partir desta resposta da Aura e adicione instruções específicas para os próximos chats.';
  }, [isFull]);

  const deleteFolder = useMutation({
    mutationFn: async (folderId: string) => {
      const { error } = await supabase.from('chat_folders').delete().eq('id', folderId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat_folders'] });
      toast.success('Pasta excluída.');
    },
    onError: (error: Error) => toast.error(error.message || 'Não consegui excluir esta pasta agora.'),
  });

  const createFolderFromMessage = useMutation({
    mutationFn: async () => {
      if (!user || !message) return null;
      if (folders.length >= 5) throw new Error('Exclua uma pasta antes de criar outra.');
      if (!name.trim()) throw new Error('Dê um nome para a pasta.');

      const { data: folder, error: folderError } = await supabase
        .from('chat_folders')
        .insert({
          instructions: instructions.trim(),
          name: name.trim(),
          user_id: user.id,
        })
        .select('id')
        .single();

      if (folderError) throw folderError;

      const { error: messageError } = await supabase.from('messages').insert({
        action: message.action,
        content: message.content,
        folder_id: folder.id,
        intent: message.intent as MessageInsert['intent'],
        role: 'assistant',
        user_id: user.id,
      });

      if (messageError) throw messageError;

      return folder.id;
    },
    onSuccess: (folderId) => {
      queryClient.invalidateQueries({ queryKey: ['chat_folders'] });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
      onFolderSelected?.(folderId ?? null);
      onOpenChange(false);
      toast.success('Resposta salva em uma nova pasta.');
    },
    onError: (error: Error) => toast.error(error.message || 'Não consegui criar a pasta agora.'),
  });

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-primary" />
            Transformar resposta em pasta
          </DialogTitle>
          <DialogDescription>{helperText}</DialogDescription>
        </DialogHeader>

        {isFull ? (
          <div className="space-y-3">
            {folders.map((folder) => (
              <div key={folder.id} className="flex items-center justify-between rounded-2xl border border-border bg-muted/30 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{folder.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{folder.instructions || 'Sem instruções adicionais'}</p>
                </div>
                <Button className="shrink-0" onClick={() => deleteFolder.mutate(folder.id)} size="icon" type="button" variant="ghost">
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Nome da pasta</label>
              <Input onChange={(event) => setName(event.target.value)} placeholder="Ex: Estratégia de investimento" value={name} />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Instruções para a Aura</label>
              <Textarea
                className="min-h-28"
                onChange={(event) => setInstructions(event.target.value)}
                placeholder="Ex: Nesta pasta, responda como consultora financeira, pesquise na internet quando necessário e gere documentos quando eu pedir."
                value={instructions}
              />
              <p className="text-xs text-muted-foreground">
                A Aura pode responder perguntas, pesquisar na internet e gerar documentos como PDF, Word e Excel dentro do limite atual do sistema.
              </p>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} type="button" variant="outline">
            Cancelar
          </Button>
          {!isFull && (
            <Button className="gradient-primary text-primary-foreground" onClick={() => createFolderFromMessage.mutate()} type="button">
              Criar pasta
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SaveToFolderDialog;