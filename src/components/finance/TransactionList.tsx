import { format } from 'date-fns';
import { Edit2, Lock, LockOpen, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TransactionRecord, formatCurrency } from '@/lib/finance-dashboard';

interface TransactionListProps {
  transactions: TransactionRecord[];
  allCategories: string[];
  accountMap: Record<string, string>;
  onEdit: (tx: TransactionRecord) => void;
  onUpdateCategory: (id: string, category: string) => void;
  onTogglePrivate: (id: string, isPrivate: boolean) => void;
  onAddCategory: () => void;
}

export const TransactionList = ({
  transactions,
  allCategories,
  accountMap,
  onEdit,
  onUpdateCategory,
  onTogglePrivate,
  onAddCategory,
}: TransactionListProps) => {
  return (
    <div className="space-y-2">
      {transactions.map((tx) => (
        <div
          key={tx.id}
          className="flex items-center justify-between p-3 rounded-xl bg-muted/20 border border-border/50 group hover:border-primary/30 transition-all"
        >
          <div className="flex items-center gap-4 flex-1">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${tx.type === 'income' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
              <span className="text-lg font-bold">{tx.type === 'income' ? '+' : '-'}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-sm text-foreground truncate">
                  {tx.description || 'Sem descrição'}
                </p>
                {(tx as any).is_private && <Lock className="w-3 h-3 text-muted-foreground" title="Privado" />}
              </div>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                <span>{format(new Date(tx.created_at), 'dd/MM/yy HH:mm')}</span>
                <span>•</span>
                <span className="truncate max-w-[100px]">{accountMap[tx.account_id] || 'Conta removida'}</span>
                {(tx as any).source === 'notification' && (
                  <>
                    <span>•</span>
                    <span className="text-primary/70">Notificação</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className={`font-bold text-sm ${tx.type === 'income' ? 'text-emerald-500' : 'text-foreground'}`}>
                {formatCurrency(Number(tx.amount))}
              </p>
              <div className="flex items-center justify-end gap-1 mt-1">
                <Select
                  value={tx.category || 'all'}
                  onValueChange={(val) => val === 'new' ? onAddCategory() : onUpdateCategory(tx.id, val)}
                >
                  <SelectTrigger className="h-6 text-[10px] py-0 px-2 bg-transparent border-dashed border-muted-foreground/30 hover:border-primary/50 w-auto min-w-[80px]">
                    <SelectValue placeholder="Categoria" />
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
            </div>
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <Button
                variant="ghost"
                size="icon"
                className="w-7 h-7 rounded-full"
                onClick={() => onEdit(tx)}
              >
                <Edit2 className="w-3 h-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className={`w-7 h-7 rounded-full ${(tx as any).is_private ? 'text-primary' : 'text-muted-foreground'}`}
                onClick={() => onTogglePrivate(tx.id, !(tx as any).is_private)}
                title={(tx as any).is_private ? "Tornar público para família" : "Tornar privado"}
              >
                {(tx as any).is_private ? <Lock className="w-3 h-3" /> : <LockOpen className="w-3 h-3" />}
              </Button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
