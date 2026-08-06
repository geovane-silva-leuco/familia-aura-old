import { useMemo, useState } from 'react';
import { format, addMonths, startOfMonth, endOfMonth, isBefore, isAfter, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CreditCard, Plus, Edit2, X, ChevronLeft, ChevronRight, Calendar, ShoppingCart, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { formatCurrency } from '@/lib/finance-dashboard';

type CreditCardRecord = {
  id: string;
  name: string;
  bank: string | null;
  credit_limit: number | null;
  closing_day: number | null;
  due_day: number | null;
  high_spend_alert: number | null;
  limit_proximity_alert: number | null;
  reward_type: string | null;
  user_id: string;
  created_at: string;
};

type CardPurchase = {
  id: string;
  user_id: string;
  card_id: string;
  description: string;
  total_amount: number;
  installments: number;
  installment_amount: number;
  purchase_date: string;
  category: string | null;
  is_paid: boolean;
  created_at: string;
};

const DEFAULT_CATEGORIES = [
  'alimentação', 'transporte', 'moradia', 'saúde', 'educação',
  'streaming', 'combustível', 'utilidades', 'lazer', 'vestuário',
  'transferência', 'investimento', 'outros',
];

/**
 * Given a purchase date and the card's closing day,
 * determine which bill month each installment falls into.
 * If purchase is BEFORE closing_day of that month → falls in that month's bill.
 * If purchase is ON or AFTER closing_day → falls in next month's bill.
 */
function getInstallmentBillMonth(purchaseDate: Date, closingDay: number, installmentIndex: number): Date {
  const day = purchaseDate.getDate();
  // Base bill month
  let billMonth: Date;
  if (day < closingDay) {
    billMonth = startOfMonth(purchaseDate);
  } else {
    billMonth = startOfMonth(addMonths(purchaseDate, 1));
  }
  return addMonths(billMonth, installmentIndex);
}

function getBillPeriodLabel(date: Date): string {
  return format(date, 'MMM/yyyy', { locale: ptBR });
}

function getBestBuyDate(closingDay: number): string {
  const today = new Date();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();
  // Best day to buy is right after closing day (closingDay + 1)
  const bestDay = closingDay;
  // The idea: buying right after closing gives maximum time before payment
  let bestDate = new Date(currentYear, currentMonth, bestDay);
  if (isBefore(bestDate, today)) {
    bestDate = addMonths(bestDate, 1);
  }
  return format(bestDate, 'dd/MM/yyyy');
}

function getDaysUntilClosing(closingDay: number): { days: number; isOpen: boolean } {
  const today = new Date();
  const day = today.getDate();
  if (day < closingDay) {
    return { days: closingDay - day, isOpen: true };
  } else {
    const nextMonth = addMonths(today, 1);
    const closingDate = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), closingDay);
    const diff = Math.ceil((closingDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return { days: diff, isOpen: true };
  }
}

export function CreditCardTab() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Card management state
  const [cardDialogOpen, setCardDialogOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCardRecord | null>(null);
  const [cardName, setCardName] = useState('');
  const [cardBank, setCardBank] = useState('');
  const [cardLimit, setCardLimit] = useState('');
  const [cardClosingDay, setCardClosingDay] = useState('1');
  const [cardDueDay, setCardDueDay] = useState('10');

  // Purchase state
  const [purchaseDialogOpen, setPurchaseDialogOpen] = useState(false);
  const [purchaseCardId, setPurchaseCardId] = useState('');
  const [purchaseDescription, setPurchaseDescription] = useState('');
  const [purchaseAmount, setPurchaseAmount] = useState('');
  const [purchaseInstallments, setPurchaseInstallments] = useState('1');
  const [purchaseDate, setPurchaseDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [purchaseCategory, setPurchaseCategory] = useState('');

  // Bill navigation
  const [billMonthOffset, setBillMonthOffset] = useState(0);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  // Queries
  const { data: creditCards = [] } = useQuery({
    queryKey: ['credit_cards', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('credit_cards').select('*').eq('user_id', user!.id).order('name');
      if (error) throw error;
      return (data || []) as CreditCardRecord[];
    },
    enabled: !!user,
  });

  const { data: purchases = [] } = useQuery({
    queryKey: ['card_purchases', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('card_purchases').select('*').eq('user_id', user!.id).order('purchase_date', { ascending: false });
      if (error) throw error;
      return (data || []) as CardPurchase[];
    },
    enabled: !!user,
  });

  const { data: customCategories = [] } = useQuery({
    queryKey: ['custom_categories', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('custom_categories').select('name').eq('user_id', user!.id).order('name');
      return (data || []).map((c) => (c as { name: string }).name);
    },
    enabled: !!user,
  });

  const allCategories = useMemo(() => {
    const set = new Set(DEFAULT_CATEGORIES.map(c => c.toLowerCase()));
    customCategories.forEach(c => set.add(c.toLowerCase()));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [customCategories]);

  // Mutations
  const saveCard = useMutation({
    mutationFn: async () => {
      if (!user || !cardName.trim()) return;
      const payload: Omit<CreditCardRecord, 'id' | 'created_at'> = {
        name: cardName.trim(),
        bank: cardBank.trim() || null,
        credit_limit: parseFloat(cardLimit) || 0,
        closing_day: parseInt(cardClosingDay) || 1,
        due_day: parseInt(cardDueDay) || 10,
        user_id: user.id,
        high_spend_alert: null,
        limit_proximity_alert: null,
        reward_type: null,
      };
      if (editingCard) {
        const { error } = await supabase.from('credit_cards').update(payload).eq('id', editingCard.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('credit_cards').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['credit_cards'] });
      toast.success(editingCard ? 'Cartão atualizado!' : 'Cartão criado!');
      resetCardForm();
    },
    onError: () => toast.error('Erro ao salvar cartão.'),
  });

  const deleteCard = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('credit_cards').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['credit_cards'] });
      toast.success('Cartão removido.');
    },
  });

  const createPurchase = useMutation({
    mutationFn: async () => {
      if (!user || !purchaseCardId || !purchaseDescription.trim() || !purchaseAmount) return;
      const totalAmount = parseFloat(purchaseAmount);
      if (isNaN(totalAmount) || totalAmount <= 0) throw new Error('Valor inválido');
      const installments = Math.max(parseInt(purchaseInstallments) || 1, 1);
      const installmentAmount = totalAmount / installments;

      const { error } = await supabase.from('card_purchases').insert({
        user_id: user.id,
        card_id: purchaseCardId,
        description: purchaseDescription.trim(),
        total_amount: totalAmount,
        installments,
        installment_amount: Math.round(installmentAmount * 100) / 100,
        purchase_date: purchaseDate,
        category: purchaseCategory || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['card_purchases'] });
      toast.success('Compra registrada!');
      resetPurchaseForm();
    },
    onError: (e: any) => toast.error(e.message || 'Erro ao registrar compra.'),
  });

  const deletePurchase = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('card_purchases').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['card_purchases'] });
      toast.success('Compra removida.');
    },
  });

  function resetCardForm() {
    setCardDialogOpen(false);
    setEditingCard(null);
    setCardName('');
    setCardBank('');
    setCardLimit('');
    setCardClosingDay('1');
    setCardDueDay('10');
  }

  function resetPurchaseForm() {
    setPurchaseDialogOpen(false);
    setPurchaseCardId('');
    setPurchaseDescription('');
    setPurchaseAmount('');
    setPurchaseInstallments('1');
    setPurchaseDate(format(new Date(), 'yyyy-MM-dd'));
    setPurchaseCategory('');
  }

  function openEditCard(card: CreditCardRecord) {
    setEditingCard(card);
    setCardName(card.name);
    setCardBank(card.bank || '');
    setCardLimit(String(card.credit_limit || ''));
    setCardClosingDay(String(card.closing_day || 1));
    setCardDueDay(String(card.due_day || 10));
    setCardDialogOpen(true);
  }

  // Bill calculation
  const currentBillMonth = addMonths(startOfMonth(new Date()), billMonthOffset);
  const billLabel = format(currentBillMonth, 'MMMM yyyy', { locale: ptBR });

  const cardBills = useMemo(() => {
    const billMonth = currentBillMonth;
    const billYear = billMonth.getFullYear();
    const billMo = billMonth.getMonth();

    return creditCards.map(card => {
      const closingDay = card.closing_day || 1;
      const dueDay = card.due_day || 10;
      const limit = Number(card.credit_limit) || 0;

      // Find all installments that fall into this bill month
      const billItems: Array<{
        purchase: CardPurchase;
        installmentNumber: number;
        amount: number;
      }> = [];

      const cardPurchases = purchases.filter(p => p.card_id === card.id);

      cardPurchases.forEach(purchase => {
        const pDate = parseISO(purchase.purchase_date);
        for (let i = 0; i < purchase.installments; i++) {
          const instBillMonth = getInstallmentBillMonth(pDate, closingDay, i);
          if (instBillMonth.getFullYear() === billYear && instBillMonth.getMonth() === billMo) {
            billItems.push({
              purchase,
              installmentNumber: i + 1,
              amount: Number(purchase.installment_amount),
            });
          }
        }
      });

      const totalBill = billItems.reduce((s, item) => s + item.amount, 0);
      const usedPct = limit > 0 ? (totalBill / limit) * 100 : 0;

      // Closing and due dates for this bill
      const closingDate = new Date(billYear, billMo, Math.min(closingDay, 28));
      const dueDateMonth = dueDay > closingDay ? billMo : billMo + 1;
      const dueDate = new Date(billYear, dueDateMonth, Math.min(dueDay, 28));

      const closingInfo = getDaysUntilClosing(closingDay);
      const bestBuy = getBestBuyDate(closingDay);

      return {
        card,
        billItems,
        totalBill,
        usedPct,
        closingDate,
        dueDate,
        closingInfo,
        bestBuy,
        limit,
      };
    });
  }, [creditCards, purchases, currentBillMonth]);

  const filteredBills = selectedCardId
    ? cardBills.filter(b => b.card.id === selectedCardId)
    : cardBills;

  // Total across all cards for this bill month
  const totalAllCards = filteredBills.reduce((s, b) => s + b.totalBill, 0);

  return (
    <div className="space-y-4">
      {/* Header actions */}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" className="gap-1 gradient-primary text-primary-foreground" onClick={() => { setEditingCard(null); setCardDialogOpen(true); }}>
          <Plus className="h-4 w-4" /> Novo cartão
        </Button>
        <Button size="sm" variant="outline" className="gap-1" onClick={() => { if (creditCards.length > 0) { setPurchaseCardId(creditCards[0].id); setPurchaseDialogOpen(true); } else toast.error('Crie um cartão primeiro.'); }}>
          <ShoppingCart className="h-4 w-4" /> Nova compra
        </Button>
        {creditCards.length > 1 && (
          <Select value={selectedCardId || 'all'} onValueChange={v => setSelectedCardId(v === 'all' ? null : v)}>
            <SelectTrigger className="w-40 h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os cartões</SelectItem>
              {creditCards.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Cards overview */}
      {creditCards.length === 0 ? (
        <Card className="p-8 text-center border-dashed">
          <CreditCard className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">Nenhum cartão cadastrado. Crie um cartão para começar.</p>
        </Card>
      ) : (
        <>
          {/* Card chips */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {creditCards.map(card => {
              const bill = cardBills.find(b => b.card.id === card.id);
              const limit = Number(card.credit_limit) || 0;
              const used = bill?.totalBill || 0;
              const pct = limit > 0 ? Math.min((used / limit) * 100, 100) : 0;
              const closingInfo = bill?.closingInfo;

              return (
                <Card key={card.id} className="rounded-2xl border border-border/70 bg-card/95 p-4 shadow-soft">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-5 w-5 text-primary" />
                      <div>
                        <p className="text-sm font-semibold text-foreground">{card.name}</p>
                        {card.bank && <p className="text-[10px] text-muted-foreground">{card.bank}</p>}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => openEditCard(card)} className="p-1 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted transition-colors">
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => deleteCard.mutate(card.id)} className="p-1 rounded-lg text-muted-foreground hover:text-destructive hover:bg-muted transition-colors">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {limit > 0 && (
                    <div className="space-y-1 mb-2">
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Usado: {formatCurrency(used)}</span>
                        <span>Limite: {formatCurrency(limit)}</span>
                      </div>
                      <Progress value={pct} className="h-2" />
                      {pct >= (Number(card.limit_proximity_alert) || 80) && (
                        <div className="flex items-center gap-1 text-xs text-finance-negative">
                          <AlertTriangle className="h-3 w-3" />
                          <span>Limite próximo ({pct.toFixed(0)}%)</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                    <div>
                      <p className="font-medium text-foreground">Fecha dia {card.closing_day || 1}</p>
                      {closingInfo && <p>{closingInfo.days} dias p/ fechar</p>}
                    </div>
                    <div>
                      <p className="font-medium text-foreground">Vence dia {card.due_day || 10}</p>
                      <p>Melhor compra: {bill?.bestBuy}</p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Bill navigation */}
          <Card className="rounded-2xl border border-border/70 bg-card/95 p-4 shadow-soft">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                <h3 className="text-lg font-bold text-foreground">Fatura</h3>
              </div>
              <div className="flex items-center gap-2">
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setBillMonthOffset(o => o - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm font-semibold capitalize min-w-[120px] text-center">{billLabel}</span>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setBillMonthOffset(o => o + 1)}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
                {billMonthOffset !== 0 && (
                  <Button size="sm" variant="outline" className="text-xs h-7" onClick={() => setBillMonthOffset(0)}>Hoje</Button>
                )}
              </div>
            </div>

            <div className="mb-4 p-3 rounded-xl bg-muted/40 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Total da fatura</span>
              <span className="text-2xl font-extrabold text-finance-negative">{formatCurrency(totalAllCards)}</span>
            </div>

            {/* Bill items per card */}
            {filteredBills.map(bill => (
              <div key={bill.card.id} className="mb-4 last:mb-0">
                {filteredBills.length > 1 && (
                  <div className="flex items-center gap-2 mb-2">
                    <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-sm font-semibold text-foreground">{bill.card.name}</span>
                    <span className="text-xs text-muted-foreground">— {formatCurrency(bill.totalBill)}</span>
                  </div>
                )}

                {bill.billItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground pl-5">Nenhuma compra nesta fatura.</p>
                ) : (
                  <div className="space-y-1.5">
                    {bill.billItems.map((item, idx) => (
                      <div key={`${item.purchase.id}-${item.installmentNumber}-${idx}`} className="flex items-center gap-3 rounded-xl bg-muted/25 px-3 py-2 text-sm border border-border/30">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-foreground truncate">{item.purchase.description}</p>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span>{format(parseISO(item.purchase.purchase_date), 'dd/MM/yyyy')}</span>
                            {item.purchase.installments > 1 && (
                              <span className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-medium">
                                {item.installmentNumber}/{item.purchase.installments}
                              </span>
                            )}
                            {item.purchase.category && <span className="px-1.5 py-0.5 rounded-full bg-muted">{item.purchase.category}</span>}
                          </div>
                        </div>
                        <span className="font-bold text-finance-negative whitespace-nowrap">{formatCurrency(item.amount)}</span>
                        <button onClick={() => deletePurchase.mutate(item.purchase.id)} className="p-1 text-muted-foreground hover:text-destructive rounded-lg hover:bg-muted transition-colors">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </Card>
        </>
      )}

      {/* Card Dialog (create/edit) */}
      <Dialog open={cardDialogOpen} onOpenChange={(open) => { if (!open) resetCardForm(); else setCardDialogOpen(true); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingCard ? 'Editar cartão' : 'Novo cartão de crédito'}</DialogTitle></DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <Label>Nome do cartão</Label>
              <Input value={cardName} onChange={e => setCardName(e.target.value)} placeholder="Ex: Nubank Platinum" />
            </div>
            <div className="space-y-2">
              <Label>Banco</Label>
              <Input value={cardBank} onChange={e => setCardBank(e.target.value)} placeholder="Ex: Nubank" />
            </div>
            <div className="space-y-2">
              <Label>Limite (R$)</Label>
              <Input type="number" step="0.01" value={cardLimit} onChange={e => setCardLimit(e.target.value)} placeholder="Ex: 5000" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Dia de fechamento</Label>
                <Input type="number" min="1" max="28" value={cardClosingDay} onChange={e => setCardClosingDay(e.target.value)} />
                <p className="text-[10px] text-muted-foreground">Dia que a fatura fecha</p>
              </div>
              <div className="space-y-2">
                <Label>Dia de vencimento</Label>
                <Input type="number" min="1" max="28" value={cardDueDay} onChange={e => setCardDueDay(e.target.value)} />
                <p className="text-[10px] text-muted-foreground">Dia de pagar a fatura</p>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-muted/40 text-xs text-muted-foreground">
              <CheckCircle2 className="h-3.5 w-3.5 inline mr-1 text-finance-positive" />
              Melhor dia para comprar: <strong>dia {parseInt(cardClosingDay) || 1}</strong> (logo após o fechamento, máximo prazo até o vencimento)
            </div>
            <Button className="w-full gradient-primary text-primary-foreground" onClick={() => saveCard.mutate()} disabled={!cardName.trim() || saveCard.isPending}>
              {editingCard ? 'Salvar alterações' : 'Criar cartão'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Purchase Dialog */}
      <Dialog open={purchaseDialogOpen} onOpenChange={(open) => { if (!open) resetPurchaseForm(); else setPurchaseDialogOpen(true); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova compra no cartão</DialogTitle></DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <Label>Cartão</Label>
              <Select value={purchaseCardId} onValueChange={setPurchaseCardId}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {creditCards.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}{c.bank ? ` (${c.bank})` : ''}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input value={purchaseDescription} onChange={e => setPurchaseDescription(e.target.value)} placeholder="Ex: Supermercado" />
            </div>
            <div className="space-y-2">
              <Label>Valor total (R$)</Label>
              <Input type="number" step="0.01" value={purchaseAmount} onChange={e => setPurchaseAmount(e.target.value)} placeholder="Ex: 350.00" />
            </div>
            <div className="space-y-2">
              <Label>Parcelas</Label>
              <Input type="number" min="1" max="48" value={purchaseInstallments} onChange={e => setPurchaseInstallments(e.target.value)} />
              {parseInt(purchaseInstallments) > 1 && purchaseAmount && (
                <p className="text-xs text-muted-foreground">
                  {purchaseInstallments}x de {formatCurrency(parseFloat(purchaseAmount) / Math.max(parseInt(purchaseInstallments), 1))}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Data da compra</Label>
              <Input type="date" value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)} />
              {purchaseCardId && purchaseDate && (() => {
                const card = creditCards.find(c => c.id === purchaseCardId);
                if (!card) return null;
                const closingDay = card.closing_day || 1;
                const pDate = parseISO(purchaseDate);
                const billMonth = getInstallmentBillMonth(pDate, closingDay, 0);
                return (
                  <p className="text-xs text-muted-foreground">
                    Entra na fatura de <strong className="capitalize">{getBillPeriodLabel(billMonth)}</strong>
                  </p>
                );
              })()}
            </div>
            <div className="space-y-2">
              <Label>Categoria</Label>
              <Select value={purchaseCategory} onValueChange={setPurchaseCategory}>
                <SelectTrigger><SelectValue placeholder="Selecione (opcional)" /></SelectTrigger>
                <SelectContent>
                  {allCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button
              className="w-full gradient-primary text-primary-foreground"
              onClick={() => createPurchase.mutate()}
              disabled={!purchaseCardId || !purchaseDescription.trim() || !purchaseAmount || createPurchase.isPending}
            >
              Registrar compra
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
