import { Card } from '@/components/ui/card';
import { Wallet } from 'lucide-react';

const FinancePage = () => (
  <div className="p-6 h-full overflow-y-auto">
    <h1 className="text-2xl font-bold text-foreground mb-6">Financeiro</h1>
    <Card className="p-8 shadow-soft border-border flex flex-col items-center justify-center text-center min-h-[300px]">
      <Wallet className="w-12 h-12 text-muted-foreground mb-4" />
      <h2 className="text-lg font-semibold text-foreground mb-2">Gestão Financeira Inteligente</h2>
      <p className="text-muted-foreground max-w-md">
        Diga à Aura no chat: "Comprei pão por 5 reais" ou "Recebi 2000". 
        Ela registra tudo automaticamente e classifica por categoria.
      </p>
    </Card>
  </div>
);

export default FinancePage;
