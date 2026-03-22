import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { cn } from '@/lib/utils';
import { MessageCircle, Calendar, Wallet, Users, Settings, LogOut, LayoutDashboard, Sparkles, Shield, ClipboardList, MessageSquare } from 'lucide-react';
import { useLocation, Link } from 'react-router-dom';

const navItems = [
  { icon: MessageCircle, label: 'Chat com Aura', path: '/app' },
  { icon: LayoutDashboard, label: 'Home', path: '/app/dashboard' },
  { icon: Calendar, label: 'Agenda', path: '/app/calendar' },
  { icon: Wallet, label: 'Financeiro', path: '/app/finance' },
  { icon: Users, label: 'Grupos', path: '/app/groups' },
  { icon: ClipboardList, label: 'Log de Atividades', path: '/app/logs' },
  { icon: Settings, label: 'Configurações', path: '/app/settings' },
];

interface AppSidebarProps {
  onClose?: () => void;
}

const AppSidebar = ({ onClose }: AppSidebarProps) => {
  const { user, signOut } = useAuth();
  const isAdmin = useIsAdmin();
  const location = useLocation();

  const handleNav = () => onClose?.();

  return (
    <aside className="w-64 h-full bg-sidebar flex flex-col">
      <div className="p-6 flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center">
          <Sparkles className="w-4 h-4 text-primary-foreground" />
        </div>
        <span className="text-xl font-bold text-sidebar-foreground">
          Famil<span className="text-sidebar-primary">IA</span>
        </span>
      </div>

      <nav className="flex-1 px-3 space-y-2">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={handleNav}
              className={cn(
                'flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200',
                isActive
                  ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-lg shadow-primary/30 scale-[1.02]'
                  : 'bg-sidebar-accent/50 text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground hover:shadow-md hover:scale-[1.01] active:scale-[0.98]'
              )}
            >
              <div className={cn(
                'w-8 h-8 rounded-lg flex items-center justify-center transition-colors',
                isActive ? 'bg-white/20' : 'bg-sidebar-accent'
              )}>
                <item.icon className="w-4 h-4" />
              </div>
              {item.label}
            </Link>
          );
        })}

        {isAdmin && (
          <>
            {[
              { icon: MessageSquare, label: 'WhatsApp', path: '/app/whatsapp' },
              { icon: Shield, label: 'Admin', path: '/app/admin' },
            ].map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={handleNav}
                  className={cn(
                    'flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200',
                    isActive
                      ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-lg shadow-primary/30 scale-[1.02]'
                      : 'bg-sidebar-accent/50 text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground hover:shadow-md hover:scale-[1.01] active:scale-[0.98]'
                  )}
                >
                  <div className={cn(
                    'w-8 h-8 rounded-lg flex items-center justify-center transition-colors',
                    isActive ? 'bg-white/20' : 'bg-sidebar-accent'
                  )}>
                    <item.icon className="w-4 h-4" />
                  </div>
                  {item.label}
                </Link>
              );
            })}
          </>
        )}
      </nav>

      <div className="p-3 border-t border-sidebar-border">
        <div className="flex items-center gap-3 px-3 py-2">
          <div className="w-8 h-8 rounded-full bg-sidebar-accent flex items-center justify-center text-xs font-bold text-sidebar-foreground">
            {user?.user_metadata?.name?.[0] || user?.email?.[0]?.toUpperCase() || '?'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-sidebar-foreground truncate">
              {user?.user_metadata?.name || 'Usuário'}
            </p>
            <p className="text-xs text-sidebar-foreground/50 truncate">{user?.email}</p>
          </div>
          <button onClick={signOut} className="text-sidebar-foreground/50 hover:text-sidebar-foreground transition-colors">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};

export default AppSidebar;
