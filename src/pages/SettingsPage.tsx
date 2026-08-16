import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { LogOut, User, CreditCard, Bell, DollarSign, Plus, Pencil, Trash2, X, Loader2, ShieldAlert, Calendar, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Database } from '@/integrations/supabase/types';

import { ProfileSection } from '@/components/settings/ProfileSection';
import { IncomeForm } from '@/components/settings/IncomeForm';
import { CardForm } from '@/components/settings/CardForm';
import { useProfile, useIncomeSources, useUserCards, useAlertPreferences } from '@/hooks/settings/useSettingsQueries';
import { useSettingsMutations } from '@/hooks/settings/useSettingsMutations';
import { logActivity } from '@/lib/activityLogger';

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
  const { data: profileData, isLoading: profileLoading } = useProfile(user?.id);
  const { data: incomeSources = [], isLoading: incomeLoading, refetch: refetchIncome } = useIncomeSources(user?.id);
  const { data: creditCards = [], isLoading: cardsLoading, refetch: refetchCards } = useUserCards(user?.id);
  const { data: alertPrefs, isLoading: alertsLoading } = useAlertPreferences(user?.id);

  const { updateProfile, incomeMutation, deleteIncome, cardMutation, deleteCard, updateAlerts } = useSettingsMutations(user?.id);

  const [profile, setProfile] = useState({ name: '', last_name: '', birth_date: '', marital_status: '', phone: '' });
  const [alerts, setAlerts] = useState({ group_messages: true, card_alerts: true, expense_alerts: true, weekly_summary: true });
  
  const [editingIncome, setEditingIncome] = useState<{ id?: string; name: string; type: string; amount: number; description: string } | null>(null);
  const [showIncomeForm, setShowIncomeForm] = useState(false);
  const [editingCard, setEditingCard] = useState<{ id?: string; name: string; bank: string; closing_day: number; due_day: number; credit_limit: number; reward_type: string; high_spend_alert: number; limit_proximity_alert: number } | null>(null);
  const [showCardForm, setShowCardForm] = useState(false);
  
  const [calendarSync, setCalendarSync] = useState(false);
  const [syncLoading, setSyncLoading] = useState(false);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [checkingGoogle, setCheckingGoogle] = useState(true);

  useEffect(() => {
    if (user) {
      checkGoogleConnection();
    }
  }, [user]);

  const checkGoogleConnection = async () => {
    setCheckingGoogle(true);
    const { data: tokens } = await supabase
      .from('google_tokens')
      .select('id')
      .eq('user_id', user!.id)
      .maybeSingle();
    setGoogleConnected(!!tokens);
    setCheckingGoogle(false);
  };

  useEffect(() => {
    if (profileData) {
      setProfile({
        name: profileData.name || '',
        last_name: profileData.last_name || '',
        birth_date: profileData.birth_date ? profileData.birth_date.split('-').reverse().join('/') : '',
        marital_status: profileData.marital_status || '',
        phone: profileData.phone || '',
      });
      setCalendarSync(profileData.calendar_sync_enabled || false);
    }
    if (alertPrefs) {
      setAlerts({
        group_messages: alertPrefs.group_messages,
        card_alerts: alertPrefs.card_alerts,
        expense_alerts: alertPrefs.expense_alerts,
        weekly_summary: alertPrefs.weekly_summary,
      });
    }
  }, [profileData, alertPrefs]);

  const handleSaveProfile = () => {
    let dbDate: string | null = null;
    if (profile.birth_date) {
      const parts = profile.birth_date.split('/');
      if (parts.length === 3 && parts[0].length === 2 && parts[2].length === 4) {
        dbDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(profile.birth_date)) {
        dbDate = profile.birth_date;
      }
    }
    updateProfile.mutate({ ...profile, birth_date: dbDate });
  };

  if (profileLoading || incomeLoading || cardsLoading || alertsLoading) return (
    <div className="flex items-center justify-center h-full"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
  );

  return (
    <div className="p-4 md:p-6 h-full overflow-y-auto space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Configurações</h1>
        <Button variant="destructive" size="sm" onClick={signOut} className="gap-2"><LogOut className="w-4 h-4" /> Sair</Button>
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

        <TabsContent value="profile" className="space-y-4">
          <ProfileSection 
            email={user?.email} 
            profile={profile} 
            setProfile={setProfile} 
            onSave={handleSaveProfile} 
            saving={updateProfile.isPending} 
            maritalOptions={maritalOptions} 
          />
        </TabsContent>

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
                <IncomeForm 
                  income={editingIncome} 
                  incomeTypes={incomeTypes}
                  onSave={(inc) => {
                    incomeMutation.mutate({ payload: { name: inc.name, type: inc.type, amount: inc.amount, description: inc.description }, id: inc.id });
                    setShowIncomeForm(false);
                    setEditingIncome(null);
                  }} 
                  onCancel={() => { setShowIncomeForm(false); setEditingIncome(null); }} 
                />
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
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => inc.id && deleteIncome.mutate(inc.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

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
                <CardForm 
                  card={editingCard} 
                  rewardTypes={rewardTypes}
                  onSave={(card) => {
                    cardMutation.mutate({ payload: { name: card.name, bank: card.bank, closing_day: card.closing_day, due_day: card.due_day, credit_limit: card.credit_limit, reward_type: card.reward_type, high_spend_alert: card.high_spend_alert, limit_proximity_alert: card.limit_proximity_alert }, id: card.id });
                    setShowCardForm(false);
                    setEditingCard(null);
                  }} 
                  onCancel={() => { setShowCardForm(false); setEditingCard(null); }} 
                />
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
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => card.id && deleteCard.mutate(card.id)}>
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

        <TabsContent value="calendar" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Calendar className="w-4 h-4" /> Google Agenda
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {checkingGoogle ? (
                <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /><span className="text-sm">Verificando conexão...</span></div>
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
                  <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                    <div className="space-y-0.5"><p className="text-sm font-medium text-foreground">Sincronização automática</p><p className="text-xs text-muted-foreground">Eventos criados pela Aura vão para o Google Agenda</p></div>
                    <Switch
                      checked={calendarSync}
                      onCheckedChange={async (checked) => {
                        setSyncLoading(true);
                        await supabase.from('profiles').update({ calendar_sync_enabled: checked }).eq('user_id', user!.id);
                        setCalendarSync(checked);
                        setSyncLoading(false);
                        await logActivity(user!.id, 'update', 'calendar_sync', null, { enabled: checked }, 'settings');
                        toast.success(checked ? 'Sincronização ativada! 📅' : 'Sincronização desativada');
                      }}
                      disabled={syncLoading}
                    />
                  </div>
                  <AlertDialog>
                    <AlertDialogTrigger asChild><Button variant="outline" size="sm" className="gap-2 text-destructive border-destructive/30 hover:bg-destructive/10"><X className="w-3.5 h-3.5" /> Desconectar Google Agenda</Button></AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader><AlertDialogTitle>Desconectar Google Agenda?</AlertDialogTitle><AlertDialogDescription>A sincronização será desativada e os tokens de acesso serão removidos.</AlertDialogDescription></AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={async () => {
                            setSyncLoading(true);
                            await supabase.from('google_tokens').delete().eq('user_id', user!.id);
                            await supabase.from('profiles').update({ calendar_sync_enabled: false }).eq('user_id', user!.id);
                            setGoogleConnected(false);
                            setCalendarSync(false);
                            setSyncLoading(false);
                            await logActivity(user!.id, 'delete', 'google_calendar', null, { action: 'disconnect' }, 'settings');
                            toast.success('Google Agenda desconectado');
                          }}
                        >Desconectar</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ) : (
                <div className="text-center p-6 rounded-xl border-2 border-dashed border-border space-y-3">
                  <Button
                    size="lg" className="gap-3 px-6" disabled={syncLoading}
                    onClick={async () => {
                      setSyncLoading(true);
                      try {
                        const { lovable } = await import('@/integrations/lovable');
                        await lovable.auth.signInWithOAuth('google', {
                          redirect_uri: `${window.location.origin}/auth`,
                          extraParams: { prompt: 'consent', access_type: 'offline', scope: 'openid email profile https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/spreadsheets' },
                        });
                      } catch (err) { toast.error('Erro ao iniciar conexão com Google'); setSyncLoading(false); }
                    }}
                  >{syncLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <User className="w-5 h-5" />} Conectar com Google Agenda & WhatsApp Mirror</Button>
                  <p className="text-xs text-muted-foreground mt-2">
                    A Aura criará automaticamente uma planilha no seu Google Drive para espelhar o WhatsApp.
                  </p>

                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="alerts" className="space-y-4">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">Preferências de Alertas</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'group_messages' as const, label: 'Mensagens nos grupos', desc: 'Receber alertas de novas mensagens nos grupos' },
                { key: 'card_alerts' as const, label: 'Alertas de cartão', desc: 'Avisos de gasto alto e proximidade de limite' },
                { key: 'expense_alerts' as const, label: 'Despesas no grupo', desc: 'Notificar quando uma despesa for lançada no grupo' },
                { key: 'weekly_summary' as const, label: 'Resumo semanal', desc: 'Receber resumo financeiro toda sexta-feira' },
              ].map(item => (
                <div key={item.key} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                  <div><p className="text-sm font-medium text-foreground">{item.label}</p><p className="text-xs text-muted-foreground">{item.desc}</p></div>
                  <Switch checked={alerts[item.key]} onCheckedChange={v => setAlerts(a => ({ ...a, [item.key]: v }))} />
                </div>
              ))}
              <Button onClick={() => updateAlerts.mutate(alerts)} className="gap-2"><Save className="w-4 h-4" /> Salvar Alertas</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="privacy" className="space-y-4">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">Privacidade e Proteção de Dados (LGPD)</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">Em conformidade com a LGPD, você pode solicitar a exclusão permanente de todos os seus dados.</p>
              <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 space-y-3">
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button variant="destructive" className="gap-2"><Trash2 className="w-4 h-4" /> Apagar todo meu histórico de IA e dados</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Tem certeza absoluta?</AlertDialogTitle><AlertDialogDescription>Esta ação vai apagar permanentemente todos os seus dados. Isso <strong>não pode ser desfeito</strong>.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        onClick={async () => {
                          try {
                            const { error } = await supabase.rpc('delete_all_user_data', { target_user_id: user!.id });
                            if (error) throw error;
                            toast.success('Todos os seus dados foram apagados permanentemente.');
                            window.location.reload();
                          } catch (e) { toast.error('Erro ao apagar dados.'); }
                        }}
                      >Sim, apagar tudo</AlertDialogAction>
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

export default SettingsPage;
