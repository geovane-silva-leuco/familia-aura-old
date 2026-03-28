import { useState, useEffect } from 'react';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { LogOut, User, CreditCard, Bell, DollarSign, Plus, Pencil, Trash2, Save, X, Loader2, ShieldAlert, Calendar } from 'lucide-react';
import { toast } from 'sonner';

interface Profile {
  name: string;
  last_name: string;
  birth_date: string;
  marital_status: string;
  phone: string;
}

interface IncomeSource {
  id?: string;
  name: string;
  type: string;
  amount: number;
  description: string;
}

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

interface AlertPrefs {
  group_messages: boolean;
  card_alerts: boolean;
  expense_alerts: boolean;
  weekly_summary: boolean;
}

const incomeTypes = [
  { value: 'salary', label: 'Salário CLT' },
  { value: 'freelance', label: 'Freelance / Autônomo' },
  { value: 'business', label: 'Pró-labore / Empresa' },
  { value: 'investments', label: 'Rendimentos / Investimentos' },
  { value: 'rental', label: 'Aluguel' },
  { value: 'overtime', label: 'Hora Extra' },
  { value: 'commission', label: 'Comissão' },
  { value: 'assets', label: 'Venda de Ativos' },
  { value: 'other', label: 'Outros' },
];

const maritalOptions = [
  { value: '', label: 'Selecione' },
  { value: 'single', label: 'Solteiro(a)' },
  { value: 'married', label: 'Casado(a)' },
  { value: 'divorced', label: 'Divorciado(a)' },
  { value: 'widowed', label: 'Viúvo(a)' },
  { value: 'union', label: 'União Estável' },
];

const rewardTypes = [
  { value: 'none', label: 'Nenhum' },
  { value: 'cashback', label: 'Cashback' },
  { value: 'miles', label: 'Milhas' },
  { value: 'points', label: 'Pontos' },
];

const SettingsPage = () => {
  const { user, signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Profile
  const [profile, setProfile] = useState<Profile>({ name: '', last_name: '', birth_date: '', marital_status: '', phone: '' });

  // Income sources
  const [incomeSources, setIncomeSources] = useState<IncomeSource[]>([]);
  const [editingIncome, setEditingIncome] = useState<IncomeSource | null>(null);
  const [showIncomeForm, setShowIncomeForm] = useState(false);

  // Credit cards
  const [creditCards, setCreditCards] = useState<CreditCardData[]>([]);
  const [editingCard, setEditingCard] = useState<CreditCardData | null>(null);
  const [showCardForm, setShowCardForm] = useState(false);

  // Alerts
  const [alerts, setAlerts] = useState<AlertPrefs>({ group_messages: true, card_alerts: true, expense_alerts: true, weekly_summary: true });
  const [calendarSync, setCalendarSync] = useState(false);
  const [syncLoading, setSyncLoading] = useState(false);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [checkingGoogle, setCheckingGoogle] = useState(true);

  // Check Google Calendar connection status
  useEffect(() => {
    if (user) {
      checkGoogleConnection();
    }
  }, [user]);

  const checkGoogleConnection = async () => {
    setCheckingGoogle(true);
    const { data: tokens } = await supabase
      .from('google_tokens' as any)
      .select('id')
      .eq('user_id', user!.id)
      .maybeSingle();
    setGoogleConnected(!!tokens);
    setCheckingGoogle(false);
  };

  useEffect(() => {
    if (user) loadAll();
  }, [user]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [profileRes, incomeRes, cardsRes, alertsRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('user_id', user!.id).single(),
        supabase.from('income_sources' as any).select('*').eq('user_id', user!.id).order('created_at'),
        supabase.from('credit_cards' as any).select('*').eq('user_id', user!.id).order('created_at'),
        supabase.from('alert_preferences' as any).select('*').eq('user_id', user!.id).maybeSingle(),
      ]);

      if (profileRes.data) {
        const p = profileRes.data as any;
        // Convert YYYY-MM-DD from DB to DD/MM/YYYY for display
        let displayDate = '';
        if (p.birth_date) {
          const parts = p.birth_date.split('-');
          if (parts.length === 3) displayDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
          else displayDate = p.birth_date;
        }
        setProfile({
          name: p.name || '',
          last_name: p.last_name || '',
          birth_date: displayDate,
          marital_status: p.marital_status || '',
          phone: p.phone || '',
        });
        setCalendarSync(p.calendar_sync_enabled || false);
      }
      if (incomeRes.data) setIncomeSources((incomeRes.data as any[]) || []);
      if (cardsRes.data) setCreditCards((cardsRes.data as any[]) || []);
      if (alertsRes.data) {
        const a = alertsRes.data as any;
        setAlerts({ group_messages: a.group_messages, card_alerts: a.card_alerts, expense_alerts: a.expense_alerts, weekly_summary: a.weekly_summary });
      }
    } catch (e) {
      console.error('Error loading settings:', e);
    }
    setLoading(false);
  };

  // Profile save
  const saveProfile = async () => {
    setSaving(true);
    // Convert DD/MM/YYYY to YYYY-MM-DD for DB
    let dbDate: string | null = null;
    if (profile.birth_date) {
      const parts = profile.birth_date.split('/');
      if (parts.length === 3 && parts[0].length === 2 && parts[2].length === 4) {
        dbDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(profile.birth_date)) {
        dbDate = profile.birth_date;
      }
    }
    const { error } = await supabase.from('profiles').update({
      name: profile.name,
      last_name: profile.last_name,
      birth_date: dbDate,
      marital_status: profile.marital_status,
      phone: profile.phone,
    } as any).eq('user_id', user!.id);
    setSaving(false);
    if (error) { toast.error('Erro ao salvar perfil: ' + error.message); console.error('Profile save error:', error); return; }
    await logActivity(user!.id, 'update', 'profile', null, { name: profile.name, phone: profile.phone });
    toast.success('Perfil atualizado!');
  };

  // Income CRUD
  const saveIncome = async (income: IncomeSource) => {
    const payload = { user_id: user!.id, name: income.name, type: income.type, amount: income.amount, description: income.description };
    const isNew = !income.id;
    if (income.id) {
      const { error } = await supabase.from('income_sources' as any).update(payload as any).eq('id', income.id);
      if (error) { toast.error('Erro ao atualizar'); return; }
    } else {
      const { error } = await supabase.from('income_sources' as any).insert(payload as any);
      if (error) { toast.error('Erro ao criar'); return; }
    }
    await logActivity(user!.id, isNew ? 'create' : 'update', 'income_source', income.id || null, { name: income.name, amount: income.amount });
    toast.success(income.id ? 'Entrada atualizada!' : 'Entrada adicionada!');
    setEditingIncome(null);
    setShowIncomeForm(false);
    loadAll();
  };

  const deleteIncome = async (id: string) => {
    await supabase.from('income_sources' as any).delete().eq('id', id);
    await logActivity(user!.id, 'delete', 'income_source', id);
    toast.success('Entrada removida');
    loadAll();
  };

  // Card CRUD
  const saveCard = async (card: CreditCardData) => {
    const payload = { user_id: user!.id, name: card.name, bank: card.bank, closing_day: card.closing_day, due_day: card.due_day, credit_limit: card.credit_limit, reward_type: card.reward_type, high_spend_alert: card.high_spend_alert, limit_proximity_alert: card.limit_proximity_alert };
    const isNew = !card.id;
    if (card.id) {
      const { error } = await supabase.from('credit_cards' as any).update(payload as any).eq('id', card.id);
      if (error) { toast.error('Erro ao atualizar'); return; }
    } else {
      const { error } = await supabase.from('credit_cards' as any).insert(payload as any);
      if (error) { toast.error('Erro ao criar'); return; }
    }
    await logActivity(user!.id, isNew ? 'create' : 'update', 'credit_card', card.id || null, { name: card.name, bank: card.bank });
    toast.success(card.id ? 'Cartão atualizado!' : 'Cartão adicionado!');
    setEditingCard(null);
    setShowCardForm(false);
    loadAll();
  };

  const deleteCard = async (id: string) => {
    await supabase.from('credit_cards' as any).delete().eq('id', id);
    await logActivity(user!.id, 'delete', 'credit_card', id);
    toast.success('Cartão removido');
    loadAll();
  };

  // Alerts save
  const saveAlerts = async () => {
    const payload = { user_id: user!.id, ...alerts, updated_at: new Date().toISOString() };
    const { data: existing } = await supabase.from('alert_preferences' as any).select('id').eq('user_id', user!.id).maybeSingle();
    if (existing) {
      await supabase.from('alert_preferences' as any).update(payload as any).eq('user_id', user!.id);
    } else {
      await supabase.from('alert_preferences' as any).insert(payload as any);
    }
    await logActivity(user!.id, 'update', 'alert_preferences', null, alerts);
    toast.success('Alertas atualizados!');
  };

  if (loading) return (
    <div className="flex items-center justify-center h-full">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
    </div>
  );

  return (
    <div className="p-4 md:p-6 h-full overflow-y-auto space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Configurações</h1>
        <Button variant="destructive" size="sm" onClick={signOut} className="gap-2">
          <LogOut className="w-4 h-4" /> Sair
        </Button>
      </div>

      <Tabs defaultValue="profile" className="space-y-4">
        <TabsList className="grid grid-cols-6 w-full max-w-3xl">
          <TabsTrigger value="profile" className="gap-1.5 text-xs"><User className="w-3.5 h-3.5" />Perfil</TabsTrigger>
          <TabsTrigger value="income" className="gap-1.5 text-xs"><DollarSign className="w-3.5 h-3.5" />Renda</TabsTrigger>
          <TabsTrigger value="cards" className="gap-1.5 text-xs"><CreditCard className="w-3.5 h-3.5" />Cartões</TabsTrigger>
          <TabsTrigger value="calendar" className="gap-1.5 text-xs"><Calendar className="w-3.5 h-3.5" />Agenda</TabsTrigger>
          <TabsTrigger value="alerts" className="gap-1.5 text-xs"><Bell className="w-3.5 h-3.5" />Alertas</TabsTrigger>
          <TabsTrigger value="privacy" className="gap-1.5 text-xs"><ShieldAlert className="w-3.5 h-3.5" />LGPD</TabsTrigger>
        </TabsList>

        {/* PROFILE TAB */}
        <TabsContent value="profile" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Dados Pessoais</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input value={user?.email || ''} disabled className="bg-muted/50" />
                </div>
                <div className="space-y-1.5">
                  <Label>Telefone</Label>
                  <Input value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} placeholder="(11) 99999-9999" />
                </div>
                <div className="space-y-1.5">
                  <Label>Nome *</Label>
                  <Input value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} placeholder="Seu nome" />
                </div>
                <div className="space-y-1.5">
                  <Label>Sobrenome</Label>
                  <Input value={profile.last_name} onChange={e => setProfile(p => ({ ...p, last_name: e.target.value }))} placeholder="Seu sobrenome" />
                </div>
                <div className="space-y-1.5">
                  <Label>Data de Nascimento</Label>
                  <Input type="text" value={profile.birth_date} onChange={e => setProfile(p => ({ ...p, birth_date: e.target.value }))} placeholder="DD/MM/AAAA" maxLength={10} />
                </div>
                <div className="space-y-1.5">
                  <Label>Estado Civil</Label>
                  <Select value={profile.marital_status} onValueChange={v => setProfile(p => ({ ...p, marital_status: v }))}>
                    <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>
                      {maritalOptions.filter(o => o.value).map(o => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button onClick={saveProfile} disabled={saving || !profile.name.trim()} className="gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Salvar Perfil
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* INCOME TAB */}
        <TabsContent value="income" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 flex-row items-center justify-between">
              <CardTitle className="text-base">Fontes de Renda</CardTitle>
              <Button size="sm" onClick={() => { setEditingIncome({ name: '', type: 'salary', amount: 0, description: '' }); setShowIncomeForm(true); }} className="gap-1.5">
                <Plus className="w-3.5 h-3.5" /> Adicionar
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {showIncomeForm && editingIncome && (
                <IncomeForm income={editingIncome} onSave={saveIncome} onCancel={() => { setShowIncomeForm(false); setEditingIncome(null); }} />
              )}
              {incomeSources.length === 0 && !showIncomeForm && (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhuma fonte de renda cadastrada</p>
              )}
              {incomeSources.map(inc => (
                <div key={inc.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border">
                  <div>
                    <p className="font-medium text-sm text-foreground">{inc.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <Badge variant="outline" className="text-[10px]">{incomeTypes.find(t => t.value === inc.type)?.label || inc.type}</Badge>
                      <span className="text-xs text-emerald-600 font-semibold">R$ {Number(inc.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                    </div>
                    {inc.description && <p className="text-xs text-muted-foreground mt-1">{inc.description}</p>}
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingIncome(inc); setShowIncomeForm(true); }}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => inc.id && deleteIncome(inc.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* CARDS TAB */}
        <TabsContent value="cards" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 flex-row items-center justify-between">
              <CardTitle className="text-base">Cartões de Crédito</CardTitle>
              <Button size="sm" onClick={() => { setEditingCard({ name: '', bank: '', closing_day: 1, due_day: 10, credit_limit: 0, reward_type: 'none', high_spend_alert: 0, limit_proximity_alert: 80 }); setShowCardForm(true); }} className="gap-1.5">
                <Plus className="w-3.5 h-3.5" /> Adicionar
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {showCardForm && editingCard && (
                <CardForm card={editingCard} onSave={saveCard} onCancel={() => { setShowCardForm(false); setEditingCard(null); }} />
              )}
              {creditCards.length === 0 && !showCardForm && (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhum cartão cadastrado</p>
              )}
              {creditCards.map(card => (
                <div key={card.id} className="p-3 rounded-lg bg-muted/30 border border-border">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-sm text-foreground">{card.name}</p>
                      <p className="text-xs text-muted-foreground">{card.bank}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingCard(card); setShowCardForm(true); }}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => card.id && deleteCard(card.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <Badge variant="outline" className="text-[10px]">Fecha dia {card.closing_day}</Badge>
                    <Badge variant="outline" className="text-[10px]">Vence dia {card.due_day}</Badge>
                    <Badge variant="outline" className="text-[10px]">Limite: R$ {Number(card.credit_limit).toLocaleString('pt-BR')}</Badge>
                    {card.reward_type !== 'none' && (
                      <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary">
                        {rewardTypes.find(r => r.value === card.reward_type)?.label}
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* CALENDAR SYNC TAB */}
        <TabsContent value="calendar" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                Google Agenda
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Connection Status & Button */}
              {checkingGoogle ? (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm">Verificando conexão...</span>
                </div>
              ) : googleConnected ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 p-4 rounded-xl bg-primary/10 border border-primary/20">
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/20">
                      <svg className="w-5 h-5" viewBox="0 0 24 24">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                      </svg>
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-foreground">Google Agenda Conectado ✅</p>
                      <p className="text-xs text-muted-foreground">Seus eventos serão sincronizados automaticamente</p>
                    </div>
                  </div>

                  {/* Sync toggle */}
                  <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-foreground">Sincronização automática</p>
                      <p className="text-xs text-muted-foreground">Eventos criados pela Aura vão para o Google Agenda</p>
                    </div>
                    <Switch
                      checked={calendarSync}
                      onCheckedChange={async (checked) => {
                        setSyncLoading(true);
                        await supabase.from('profiles').update({ calendar_sync_enabled: checked } as any).eq('user_id', user!.id);
                        setCalendarSync(checked);
                        setSyncLoading(false);
                        await logActivity(user!.id, 'update', 'calendar_sync', null, { enabled: checked });
                        toast.success(checked ? 'Sincronização ativada! 📅' : 'Sincronização desativada');
                      }}
                      disabled={syncLoading}
                    />
                  </div>

                  {calendarSync && (
                    <div className="rounded-xl bg-primary/5 p-4 space-y-2">
                      <ul className="text-xs text-muted-foreground space-y-1.5">
                        <li>📅 Eventos criados aqui ou pela Aura vão para o Google Agenda</li>
                        <li>🔔 Alarmes: 30 min e 1 dia antes (personalizável via Aura)</li>
                        <li>🔄 Use "Sincronizar Google" na Agenda para importar eventos</li>
                      </ul>
                    </div>
                  )}

                  {/* Disconnect */}
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="outline" size="sm" className="gap-2 text-destructive border-destructive/30 hover:bg-destructive/10">
                        <X className="w-3.5 h-3.5" /> Desconectar Google Agenda
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Desconectar Google Agenda?</AlertDialogTitle>
                        <AlertDialogDescription>
                          A sincronização será desativada e os tokens de acesso serão removidos. Seus eventos locais não serão afetados.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={async () => {
                            setSyncLoading(true);
                            await supabase.from('google_tokens' as any).delete().eq('user_id', user!.id);
                            await supabase.from('profiles').update({ calendar_sync_enabled: false } as any).eq('user_id', user!.id);
                            setGoogleConnected(false);
                            setCalendarSync(false);
                            setSyncLoading(false);
                            await logActivity(user!.id, 'delete', 'google_calendar', null, { action: 'disconnect' });
                            toast.success('Google Agenda desconectado');
                          }}
                        >
                          Desconectar
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="text-center p-6 rounded-xl border-2 border-dashed border-border space-y-3">
                    <div className="flex justify-center">
                      <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center">
                        <Calendar className="w-7 h-7 text-muted-foreground" />
                      </div>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">Conecte sua Google Agenda</p>
                      <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                        A Aura poderá criar eventos automaticamente e enviar lembretes direto no seu celular via Google Agenda.
                      </p>
                    </div>
                    <Button
                      size="lg"
                      className="gap-3 px-6"
                      disabled={syncLoading}
                      onClick={async () => {
                        setSyncLoading(true);
                        try {
                          const { lovable } = await import('@/integrations/lovable');
                          await lovable.auth.signInWithOAuth('google', {
                            redirect_uri: `${window.location.origin}/auth`,
                            extraParams: {
                              prompt: 'consent',
                              access_type: 'offline',
                              hl: navigator.language || 'pt-BR',
                              scope: 'openid email profile https://www.googleapis.com/auth/calendar.events',
                            },
                          });
                        } catch (err) {
                          toast.error('Erro ao iniciar conexão com Google');
                          setSyncLoading(false);
                        }
                      }}
                    >
                      {syncLoading ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <svg className="w-5 h-5" viewBox="0 0 24 24">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                      )}
                      Conectar com Google Agenda
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ALERTS TAB */}
        <TabsContent value="alerts" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Preferências de Alertas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'group_messages' as const, label: 'Mensagens nos grupos', desc: 'Receber alertas de novas mensagens nos grupos' },
                { key: 'card_alerts' as const, label: 'Alertas de cartão', desc: 'Avisos de gasto alto e proximidade de limite' },
                { key: 'expense_alerts' as const, label: 'Despesas no grupo', desc: 'Notificar quando uma despesa for lançada no grupo' },
                { key: 'weekly_summary' as const, label: 'Resumo semanal', desc: 'Receber resumo financeiro toda sexta-feira' },
              ].map(item => (
                <div key={item.key} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                  <div>
                    <p className="text-sm font-medium text-foreground">{item.label}</p>
                    <p className="text-xs text-muted-foreground">{item.desc}</p>
                  </div>
                  <Switch checked={alerts[item.key]} onCheckedChange={v => setAlerts(a => ({ ...a, [item.key]: v }))} />
                </div>
              ))}
              <Button onClick={saveAlerts} className="gap-2">
                <Save className="w-4 h-4" /> Salvar Alertas
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* PRIVACY / LGPD TAB */}
        <TabsContent value="privacy" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Privacidade e Proteção de Dados (LGPD)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Em conformidade com a Lei Geral de Proteção de Dados (LGPD), você pode solicitar a exclusão permanente de todos os seus dados armazenados no sistema. Isso inclui mensagens, transações, eventos, lembretes, contas e configurações.
              </p>
              <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-destructive mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-destructive">Zona de Perigo</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Esta ação é <strong>irreversível</strong>. Todos os seus dados serão permanentemente removidos dos nossos servidores. Sua conta continuará ativa, mas começará do zero.
                    </p>
                  </div>
                </div>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" className="gap-2">
                      <Trash2 className="w-4 h-4" /> Apagar todo meu histórico de IA e dados
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Tem certeza absoluta?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Esta ação vai apagar permanentemente: mensagens, transações, eventos, lembretes, contas financeiras, cartões, fontes de renda e preferências de alerta. Isso <strong>não pode ser desfeito</strong>.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        onClick={async () => {
                          try {
                            const { error } = await supabase.rpc('delete_all_user_data', { target_user_id: user!.id });
                            if (error) throw error;
                            toast.success('Todos os seus dados foram apagados permanentemente.');
                            loadAll();
                          } catch (e) {
                            console.error('LGPD delete error:', e);
                            toast.error('Erro ao apagar dados. Tente novamente.');
                          }
                        }}
                      >
                        Sim, apagar tudo
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

// Income source form sub-component
const IncomeForm = ({ income, onSave, onCancel }: { income: IncomeSource; onSave: (i: IncomeSource) => void; onCancel: () => void }) => {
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

// Credit card form sub-component
const CardForm = ({ card, onSave, onCancel }: { card: CreditCardData; onSave: (c: CreditCardData) => void; onCancel: () => void }) => {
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

export default SettingsPage;
