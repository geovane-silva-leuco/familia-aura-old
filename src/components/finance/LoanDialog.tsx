import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AccountRecord } from '@/lib/finance-dashboard';
import { Database } from '@/integrations/supabase/types';

type LoanInsert = Database['public']['Tables']['loans']['Insert'];

interface LoanDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (loanData: Omit<LoanInsert, 'user_id'>) => void;
  accounts: AccountRecord[];
}

export const LoanDialog = ({ isOpen, onOpenChange, onAdd, accounts }: LoanDialogProps) => {
  const [description, setDescription] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [accountId, setAccountId] = useState('none');
  const [installments, setInstallments] = useState('1');
  const [installmentAmount, setInstallmentAmount] = useState('');
  const [type, setType] = useState<'traditional' | 'pix_cartao'>('traditional');
  const [calcMode, setLoanCalcMode] = useState<'rate' | 'installment'>('rate');

  const handleSave = () => {
    const amount = parseFloat(totalAmount);
    if (isNaN(amount) || amount <= 0) return;
    const instCount = Math.max(parseInt(installments) || 1, 1);
    let rate = 0;
    let instAmount = 0;

    if (type === 'pix_cartao') {
      rate = parseFloat(interestRate) || 0;
      instAmount = amount + (amount * rate / 100);
    } else if (calcMode === 'rate') {
      rate = parseFloat(interestRate) || 0;
      const totalWithInterest = amount * (1 + rate / 100);
      instAmount = instCount > 0 ? totalWithInterest / instCount : totalWithInterest;
    } else {
      instAmount = parseFloat(installmentAmount) || 0;
      const totalPaid = instAmount * instCount;
      rate = amount > 0 ? ((totalPaid - amount) / amount) * 100 : 0;
    }

    onAdd({
      description: description.trim(),
      total_amount: amount,
      interest_rate: rate,
      account_id: accountId === 'none' ? null : accountId,
      installments: type === 'pix_cartao' ? 1 : instCount,
      installment_amount: instAmount,
      loan_type: type,
    });

    // Reset fields
    setDescription('');
    setTotalAmount('');
    setInterestRate('');
    setAccountId('none');
    setInstallments('1');
    setInstallmentAmount('');
    setType('traditional');
    setLoanCalcMode('rate');
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle>Registrar Novo Empréstimo / Financiamento</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-4">
          <Tabs value={type} onValueChange={(v) => setType(v as 'traditional' | 'pix_cartao')} className="w-full">
            <TabsList className="grid grid-cols-2 w-full">
              <TabsTrigger value="traditional">Empréstimo Tradicional</TabsTrigger>
              <TabsTrigger value="pix_cartao">Pix com Cartão</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="space-y-2">
            <Label>Descrição / Nome</Label>
            <Input
              placeholder="Ex: Empréstimo Pessoal, Pix com Cartão Jan"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Valor {type === 'pix_cartao' ? 'do Pix' : 'Principal'}</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Conta Destino</Label>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhuma (Sem ajuste de saldo)</SelectItem>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>{acc.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {type === 'traditional' ? (
            <>
              <div className="space-y-2">
                <Label>Quantidade de Parcelas</Label>
                <Input
                  type="number"
                  value={installments}
                  onChange={(e) => setInstallments(e.target.value)}
                />
              </div>

              <div className="p-3 rounded-lg bg-muted/30 space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground font-bold">Cálculo por:</Label>
                  <Tabs value={calcMode} onValueChange={(v) => setLoanCalcMode(v as 'rate' | 'installment')}>
                    <TabsList className="h-7">
                      <TabsTrigger value="rate" className="text-[10px] px-2">Taxa %</TabsTrigger>
                      <TabsTrigger value="installment" className="text-[10px] px-2">Valor Parcela</TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>

                {calcMode === 'rate' ? (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Taxa de Juros Total (%)</Label>
                    <Input
                      type="number"
                      placeholder="0.00"
                      className="h-8"
                      value={interestRate}
                      onChange={(e) => setInterestRate(e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Valor de Cada Parcela</Label>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      className="h-8"
                      value={installmentAmount}
                      onChange={(e) => setInstallmentAmount(e.target.value)}
                    />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-2 p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/10">
              <Label>Taxa / Juros do Pix (%)</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="Ex: 12.5"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
              />
              <p className="text-[10px] text-emerald-600 mt-1">O Pix com cartão é tratado como uma única parcela (o valor total que virá na fatura).</p>
            </div>
          )}

          <Button className="w-full" onClick={handleSave}>
            Registrar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
