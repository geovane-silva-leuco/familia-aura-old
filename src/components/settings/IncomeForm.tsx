import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Save, X } from 'lucide-react';
import { useState } from 'react';

interface IncomeSource {
  id?: string;
  name: string;
  type: string;
  amount: number;
  description: string;
}

export const IncomeForm = ({ 
  income, 
  onSave, 
  onCancel,
  incomeTypes 
}: { 
  income: IncomeSource; 
  onSave: (i: IncomeSource) => void; 
  onCancel: () => void;
  incomeTypes: { value: string; label: string }[];
}) => {
  const [form, setForm] = useState(income);
  return (
    <div className="p-4 rounded-lg border-2 border-primary/20 bg-primary/5 space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Nome *</Label>
          <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Salário Empresa X" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Tipo</Label>
          <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {incomeTypes.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Valor (R$)</Label>
          <Input type="number" value={form.amount || ''} onChange={e => setForm(f => ({ ...f, amount: Number(e.target.value) }))} placeholder="0,00" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Descrição</Label>
          <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Detalhes opcionais" />
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => form.name.trim() && onSave(form)} disabled={!form.name.trim()} className="gap-1.5">
          <Save className="w-3.5 h-3.5" /> Salvar
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel} className="gap-1.5">
          <X className="w-3.5 h-3.5" /> Cancelar
        </Button>
      </div>
    </div>
  );
};
