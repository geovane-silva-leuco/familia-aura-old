import { useAuth } from '@/hooks/useAuth';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LogOut, User } from 'lucide-react';

const SettingsPage = () => {
  const { user, signOut } = useAuth();

  return (
    <div className="p-6 h-full overflow-y-auto space-y-6">
      <h1 className="text-2xl font-bold text-foreground">Configurações</h1>

      <Card className="p-6 shadow-soft border-border">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center">
            <User className="w-6 h-6 text-muted-foreground" />
          </div>
          <div>
            <p className="text-lg font-semibold text-foreground">
              {user?.user_metadata?.name || 'Usuário'}
            </p>
            <p className="text-sm text-muted-foreground">{user?.email}</p>
          </div>
        </div>
      </Card>

      <Card className="p-6 shadow-soft border-border">
        <h2 className="text-base font-semibold text-foreground mb-4">Conta</h2>
        <Button variant="destructive" onClick={signOut} className="gap-2">
          <LogOut className="w-4 h-4" />
          Sair da conta
        </Button>
      </Card>
    </div>
  );
};

export default SettingsPage;
