import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Loader2, Save } from 'lucide-react';

interface ProfileData {
  name: string;
  last_name: string;
  birth_date: string;
  marital_status: string;
  phone: string;
}

interface ProfileSectionProps {
  email?: string;
  profile: ProfileData;
  setProfile: (p: any) => void;
  onSave: () => void;
  saving: boolean;
  maritalOptions: { value: string; label: string }[];
}

export const ProfileSection = ({
  email,
  profile,
  setProfile,
  onSave,
  saving,
  maritalOptions
}: ProfileSectionProps) => {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Dados Pessoais</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input value={email || ''} disabled className="bg-muted/50" />
          </div>
          <div className="space-y-1.5">
            <Label>Telefone</Label>
            <Input value={profile.phone} onChange={e => setProfile((p: any) => ({ ...p, phone: e.target.value }))} placeholder="(11) 99999-9999" />
          </div>
          <div className="space-y-1.5">
            <Label>Nome *</Label>
            <Input value={profile.name} onChange={e => setProfile((p: any) => ({ ...p, name: e.target.value }))} placeholder="Seu nome" />
          </div>
          <div className="space-y-1.5">
            <Label>Sobrenome</Label>
            <Input value={profile.last_name} onChange={e => setProfile((p: any) => ({ ...p, last_name: e.target.value }))} placeholder="Seu sobrenome" />
          </div>
          <div className="space-y-1.5">
            <Label>Data de Nascimento</Label>
            <Input type="text" value={profile.birth_date} onChange={e => setProfile((p: any) => ({ ...p, birth_date: e.target.value }))} placeholder="DD/MM/AAAA" maxLength={10} />
          </div>
          <div className="space-y-1.5">
            <Label>Estado Civil</Label>
            <Select value={profile.marital_status} onValueChange={v => setProfile((p: any) => ({ ...p, marital_status: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                {maritalOptions.filter(o => o.value).map(o => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button onClick={onSave} disabled={saving || !profile.name.trim()} className="gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Salvar Perfil
        </Button>
      </CardContent>
    </Card>
  );
};
