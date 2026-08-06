import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tag } from 'lucide-react';
import { TransactionRecord } from '@/lib/finance-dashboard';
import { Database } from '@/integrations/supabase/types';

type TransactionUpdate = Database['public']['Tables']['transactions']['Update'];

interface TransactionEditDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  editingTx: TransactionRecord | null;
  allCategories: string[];
  onUpdate: (id: string, updates: TransactionUpdate) => void;
  onAddCategory: () => void;
}

export const TransactionEditDialog = ({
  isOpen,
  onOpenChange,
  editingTx,
  allCategories,
  onUpdate,
  onAddCategory,
}: TransactionEditDialogProps) => {
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);

  useEffect(() => {
    if (editingTx) {
      setCategory(editingTx.category || '');
      setAmount(String(editingTx.amount));
      setDescription(editingTx.description || '');
      setIsPrivate((editingTx as any).is_private || false);
    }
  }, [editingTx]);

  const isFromImport = editingTx && ((editingTx as any).source === 'import' || (editingTx as any).source === 'upload');

  const handleSave = () => {
    if (!editingTx) return;
    const updates: any = {
      category: category || null,
      description: description.trim() || null,
      is_private: isPrivate,
    };
    if (!isFromImport) {
      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) return;
      updates.amount = parsedAmount;
    }
    onUpdate(editingTx.id, updates);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar Lançamento</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-4">
          {!isFromImport && (
            <div className="space-y-2">
              <Label>Valor</Label>
              <Input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          )}
          <div className="space-y-2">
            <Label>Descrição</Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Categoria</Label>
            <Select
              value={category || 'all'}
              onValueChange={(val) => val === 'new' ? onAddCategory() : setCategory(val)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecionar..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" disabled>Selecionar...</SelectItem>
                {allCategories.map((cat) => (
                  <SelectItem key={cat} value={cat} className="capitalize">
                    {cat}
                  </SelectItem>
                ))}
                <SelectItem value="new" className="text-primary font-medium flex items-center gap-1">
                  <Tag className="w-3 h-3" /> + Nova Categoria
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
            <div className="space-y-0.5">
              <Label>Lançamento Privado</Label>
              <p className="text-xs text-muted-foreground">Ocultar este item dos resumos da família</p>
            </div>
            <Switch checked={isPrivate} onCheckedChange={setIsPrivate} />
          </div>
          <Button className="w-full" onClick={handleSave}>
            Salvar Alterações
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
