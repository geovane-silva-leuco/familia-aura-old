import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface CategoryDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (name: string) => void;
}

export const CategoryDialog = ({ isOpen, onOpenChange, onAdd }: CategoryDialogProps) => {
  const [name, setName] = useState('');

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nova Categoria Personalizada</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label>Nome da Categoria</Label>
            <Input
              placeholder="Ex: Pets, Hobbies, Presentes"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <Button
            className="w-full"
            onClick={() => {
              if (name.trim()) {
                onAdd(name.trim());
                setName('');
              }
            }}
          >
            Criar Categoria
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
