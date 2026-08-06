import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Save, X } from 'lucide-react';
import { useState } from 'react';

interface CreditCardData {
  id?: string;
  name: string;
  bank: string;
  closing_day: number;
  due_day: number;
  credit_limit: number;
  reward_type: string;
  high_spend_alert: number;
  limit_proximity_alert: number;
}

export const CardForm = ({ 
  card, 
  onSave, 
  onCancel,
  rewardTypes 
}: { 
  card: CreditCardData; 
  onSave: (c: CreditCardData) => void; 
  onCancel: () => void;
  rewardTypes: { value: string; label: string }[];
}) => {
  const [form, setForm] = useState(card);
  return (
    <div className="p-4 rounded-lg border-2 border-primary/20 bg-primary/5 space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Nome do Cartão *</Label>
          <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Nubank Platinum" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Banco / Emissor</Label>
          <Input value={form.bank} onChange={e => setForm(f => ({ ...f, bank: e.target.value }))} placeholder="Ex: Nubank" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Dia de Fechamento</Label>
          <Input type="number" min={1} max={31} value={form.closing_day} onChange={e => setForm(f => ({ ...f, closing_day: Number(e.target.value) }))} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Dia de Vencimento</Label>
          <Input type="number" min={1} max={31} value={form.due_day} onChange={e => setForm(f => ({ ...f, due_day: Number(e.target.value) }))} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Limite (R$)</Label>
          <Input type="number" value={form.credit_limit || ''} onChange={e => setForm(f => ({ ...f, credit_limit: Number(e.target.value) }))} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Benefício</Label>
          <Select value={form.reward_type} onValueChange={v => setForm(f => ({ ...f, reward_type: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {rewardTypes.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Alerta gasto alto (R$)</Label>
          <Input type="number" value={form.high_spend_alert || ''} onChange={e => setForm(f => ({ ...f, high_spend_alert: Number(e.target.value) }))} placeholder="Ex: 500" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Alerta proximidade limite (%)</Label>
          <Input type="number" min={0} max={100} value={form.limit_proximity_alert} onChange={e => setForm(f => ({ ...f, limit_proximity_alert: Number(e.target.value) }))} />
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
