import { Card } from '@/components/ui/card';
import { Users } from 'lucide-react';

const GroupsPage = () => (
  <div className="p-6 h-full overflow-y-auto">
    <h1 className="text-2xl font-bold text-foreground mb-6">Grupos</h1>
    <Card className="p-8 shadow-soft border-border flex flex-col items-center justify-center text-center min-h-[300px]">
      <Users className="w-12 h-12 text-muted-foreground mb-4" />
      <h2 className="text-lg font-semibold text-foreground mb-2">Gestão Familiar e Empresarial</h2>
      <p className="text-muted-foreground max-w-md">
        Crie grupos para compartilhar agenda e finanças com família ou equipe. Em breve!
      </p>
    </Card>
  </div>
);

export default GroupsPage;
