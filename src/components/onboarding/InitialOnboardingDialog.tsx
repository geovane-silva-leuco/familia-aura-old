import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BriefcaseBusiness, Building2, Sparkles, Wallet } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

type OnboardingStep = 'choice' | 'form';
type UserType = 'individual' | 'business' | 'family';

const accountSuggestions: Record<UserType, string> = {
  business: 'Conta operacional, Caixa da empresa',
  family: 'Carteira da família, Conta conjunta',
  individual: 'Carteira, Banco principal',
};

const InitialOnboardingDialog = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<OnboardingStep>('choice');
  const [userType, setUserType] = useState<UserType>('individual');
  const [salary, setSalary] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [accountsText, setAccountsText] = useState('');

  const storageKey = useMemo(() => (user ? `familia_onboarding_seen_${user.id}` : ''), [user]);

  const { data: profile } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id, user_type').eq('user_id', user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const { data: accountCount = 0 } = useQuery({
    queryKey: ['accounts-count', user?.id],
    queryFn: async () => {
      const { count, error } = await supabase.from('accounts').select('*', { count: 'exact', head: true }).eq('user_id', user!.id);
      if (error) throw error;
      return count || 0;
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (!user) return;

    if (profile?.user_type) {
      setUserType(profile.user_type as UserType);
    }

    const alreadySeen = storageKey ? window.localStorage.getItem(storageKey) === 'true' : false;
    if (!alreadySeen && accountCount === 0) {
      setOpen(true);
    }
  }, [accountCount, profile, storageKey, user]);

  useEffect(() => {
    setAccountsText(accountSuggestions[userType]);
  }, [userType]);

  const completeOnboarding = useMutation({
    mutationFn: async () => {
      if (!user) return;

      const starterAccounts = Array.from(
        new Set(
          accountsText
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
        ),
      ).slice(0, 5);

      if (profile?.id) {
        const { error: updateError } = await supabase.from('profiles').update({ user_type: userType }).eq('id', profile.id);
        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase.from('profiles').insert({
          name: user.user_metadata?.name || '',
          user_id: user.id,
          user_type: userType,
        });
        if (insertError) throw insertError;
      }

      if (starterAccounts.length > 0) {
        const { error: accountsError } = await supabase.from('accounts').insert(
          starterAccounts.map((name, index) => ({
            name,
            type: (index === 0 ? 'wallet' : 'bank') as 'wallet' | 'bank',
            user_id: user.id,
          })),
        );
        if (accountsError) throw accountsError;
      }

      const { error: logError } = await supabase.from('activity_logs').insert({
        action_type: 'complete',
        details: {
          accounts: starterAccounts,
          company_name: companyName || null,
          salary: salary || null,
          user_type: userType,
        },
        entity_type: 'onboarding',
        source: 'manual',
        user_id: user.id,
      });
      if (logError) throw logError;
    },
    onSuccess: () => {
      if (storageKey) window.localStorage.setItem(storageKey, 'true');
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['activity_logs'] });
      setOpen(false);
      toast.success('Cadastro inicial concluído.');
    },
    onError: (error: Error) => toast.error(error.message || 'Não consegui concluir seu cadastro inicial agora.'),
  });

  const skip = () => {
    if (storageKey) window.localStorage.setItem(storageKey, 'true');
    setOpen(false);
  };

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogContent className="max-w-2xl" onInteractOutside={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-2xl">
            <Sparkles className="h-5 w-5 text-primary" />
            Boas-vindas ao FamilIA
          </DialogTitle>
          <DialogDescription>
            A Aura pode começar do seu jeito: personalizando agora ou liberando sua entrada direta na plataforma.
          </DialogDescription>
        </DialogHeader>

        {step === 'choice' ? (
          <div className="grid gap-3 md:grid-cols-2">
            <button
              className="rounded-[1.5rem] border border-border bg-muted/30 p-5 text-left transition-all hover:border-primary/40 hover:bg-muted/50"
              onClick={() => setStep('form')}
              type="button"
            >
              <p className="text-base font-semibold text-foreground">Personalizar agora</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Defina seu perfil, salário de referência e as primeiras contas para a Aura te entender melhor desde o início.
              </p>
            </button>

            <button
              className="rounded-[1.5rem] border border-border bg-card p-5 text-left transition-all hover:border-primary/40 hover:bg-muted/20"
              onClick={skip}
              type="button"
            >
              <p className="text-base font-semibold text-foreground">Ir direto para a plataforma</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Você entra agora e configura tudo depois manualmente ou conversando com a Aura.
              </p>
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Tipo de usuário</label>
                <Select onValueChange={(value) => setUserType(value as UserType)} value={userType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="individual">Pessoal</SelectItem>
                    <SelectItem value="business">Empresarial</SelectItem>
                    <SelectItem value="family">Família</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Salário ou entrada principal</label>
                <Input onChange={(event) => setSalary(event.target.value)} placeholder="Ex: Salário empresa X, pró-labore, vendas" value={salary} />
              </div>
            </div>

            {userType === 'business' && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Empresa principal</label>
                <Input onChange={(event) => setCompanyName(event.target.value)} placeholder="Ex: Empresa X" value={companyName} />
              </div>
            )}

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Carteiras e bancos iniciais</label>
              <Input onChange={(event) => setAccountsText(event.target.value)} placeholder={accountSuggestions[userType]} value={accountsText} />
              <p className="text-xs text-muted-foreground">Separe por vírgula. Ex: Carteira, Nubank, Banco do Brasil.</p>
            </div>

            <div className="grid gap-3 rounded-[1.5rem] border border-border bg-muted/20 p-4 md:grid-cols-3">
              <div className="flex items-start gap-2">
                <Wallet className="mt-0.5 h-4 w-4 text-primary" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Pessoal</p>
                  <p className="text-xs text-muted-foreground">Organiza seu fluxo individual.</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <BriefcaseBusiness className="mt-0.5 h-4 w-4 text-primary" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Empresa</p>
                  <p className="text-xs text-muted-foreground">Separação inicial para rotina profissional.</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Building2 className="mt-0.5 h-4 w-4 text-primary" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Família</p>
                  <p className="text-xs text-muted-foreground">Base para compartilhamento e visão conjunta.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          {step === 'form' ? (
            <>
              <Button onClick={() => setStep('choice')} type="button" variant="outline">
                Voltar
              </Button>
              <Button className="gradient-primary text-primary-foreground" onClick={() => completeOnboarding.mutate()} type="button">
                Concluir cadastro inicial
              </Button>
            </>
          ) : (
            <Button className="gradient-primary text-primary-foreground" onClick={() => setStep('form')} type="button">
              Personalizar agora
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default InitialOnboardingDialog;