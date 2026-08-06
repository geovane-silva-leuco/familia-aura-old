import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AccountRecord } from '@/lib/finance-dashboard';
import { Database } from '@/integrations/supabase/types';

type CreditCard = Database['public']['Tables']['credit_cards']['Row'];

interface AccountDialogsProps {
  isAddOpen: boolean;
  onAddOpenChange: (open: boolean) => void;
  isEditOpen: boolean;
  onEditOpenChange: (open: boolean) => void;
  editingAccount: AccountRecord | null;
  onAdd: (name: string, type: string) => void;
  onUpdate: (id: string, name: string, type: string, linkedCardId: string) => void;
  creditCards: CreditCard[];
}

export const AccountDialogs = ({
  isAddOpen,
  onAddOpenChange,
  isEditOpen,
  onEditOpenChange,
  editingAccount,
  onAdd,
  onUpdate,
  creditCards,
}: AccountDialogsProps) => {
  const [name, setName] = useState('');
  const [type, setType] = useState('wallet');
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('wallet');
  const [editLinkedCard, setEditLinkedCard] = useState('none');

  useEffect(() => {
    if (editingAccount) {
      setEditName(editingAccount.name);
      setEditType(editingAccount.type);
      setEditLinkedCard((editingAccount as any).linked_card_id || 'none');
    }
  }, [editingAccount]);

  return (
    <>
      <Dialog open={isAddOpen} onOpenChange={onAddOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Conta ou Carteira</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                placeholder="Ex: Nubank, Carteira, Safra"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank">Conta Bancária</SelectItem>
                  <SelectItem value="savings">Poupança / Investimento</SelectItem>
                  <SelectItem value="wallet">Dinheiro / Carteira</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={() => { onAdd(name, type); setName(''); }}>
              Criar Conta
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditOpen} onOpenChange={onEditOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Conta</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={editType} onValueChange={setEditType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank">Conta Bancária</SelectItem>
                  <SelectItem value="savings">Poupança / Investimento</SelectItem>
                  <SelectItem value="wallet">Dinheiro / Carteira</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Vincular a Cartão de Crédito</Label>
              <Select value={editLinkedCard} onValueChange={setEditLinkedCard}>
                <SelectTrigger>
                  <SelectValue placeholder="Nenhum" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {creditCards.map((card) => (
                    <SelectItem key={card.id} value={card.id}>
                      {card.name} ({card.bank})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              className="w-full"
              onClick={() => editingAccount && onUpdate(editingAccount.id, editName, editType, editLinkedCard)}
            >
              Salvar Alterações
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
