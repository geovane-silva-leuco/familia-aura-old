import { Building2, Edit2, PiggyBank, Trash2, Wallet, LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AccountRecord, formatCurrency } from '@/lib/finance-dashboard';

const accountIcons: Record<string, LucideIcon> = {
  bank: Building2,
  savings: PiggyBank,
  wallet: Wallet,
};

interface AccountsListProps {
  accounts: AccountRecord[];
  onEdit: (account: AccountRecord) => void;
  onDelete: (id: string) => void;
}

export const AccountsList = ({ accounts, onEdit, onDelete }: AccountsListProps) => {
  return (
    <div className="space-y-3">
      {accounts.map((account) => {
        const Icon = accountIcons[account.type] || Wallet;
        return (
          <div
            key={account.id}
            className="flex items-center justify-between p-3 rounded-xl bg-muted/30 border border-border group hover:border-primary/50 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="font-semibold text-sm text-foreground">{account.name}</p>
                <p className="text-xs text-muted-foreground capitalize">
                  {account.type === 'bank' ? 'Bancária' : account.type === 'savings' ? 'Poupança' : 'Carteira'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span className="font-bold text-sm text-foreground">
                {formatCurrency(Number(account.balance))}
              </span>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button
                  variant="ghost"
                  size="icon"
                  className="w-8 h-8 rounded-full"
                  onClick={() => onEdit(account)}
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="w-8 h-8 rounded-full text-destructive"
                  onClick={() => onDelete(account.id)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
