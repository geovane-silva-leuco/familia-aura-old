import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Save, Loader2 } from 'lucide-react';
import { Database } from '@/integrations/supabase/types';

type Profile = Database['public']['Tables']['profiles']['Row'];

interface ProfileSectionProps {
  email?: string;
  profile: {
    name: string;
    last_name: string;
    birth_date: string;
    marital_status: string;
    phone: string;
  };
  setProfile: React.Dispatch<React.SetStateAction<{
    name: string;
    last_name: string;
    birth_date: string;
    marital_status: string;
    phone: string;
  }>>;
  onSave: () => void;
  saving: boolean;
  maritalOptions: { value: string; label: string }[];
}

export const ProfileSection = ({ email, profile, setProfile, onSave, saving, maritalOptions }: ProfileSectionProps) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">Informações Pessoais</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>E-mail</Label>
            <Input value={email || ''} disabled className="bg-muted" />
          </div>
          <div className="space-y-2">
            <Label>Celular</Label>
            <Input 
              value={profile.phone} 
              onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} 
              placeholder="(11) 99999-9999" 
            />
          </div>
          <div className="space-y-2">
            <Label>Nome</Label>
            <Input 
              value={profile.name} 
              onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} 
              placeholder="Seu nome" 
            />
          </div>
          <div className="space-y-2">
            <Label>Sobrenome</Label>
            <Input 
              value={profile.last_name} 
              onChange={e => setProfile(p => ({ ...p, last_name: e.target.value }))} 
              placeholder="Seu sobrenome" 
            />
          </div>
          <div className="space-y-2">
            <Label>Data de Nascimento</Label>
            <Input 
              type="text" 
              value={profile.birth_date} 
              onChange={e => setProfile(p => ({ ...p, birth_date: e.target.value }))} 
              placeholder="DD/MM/AAAA" 
              maxLength={10} 
            />
          </div>
          <div className="space-y-2">
            <Label>Estado Civil</Label>
            <Select 
              value={profile.marital_status} 
              onValueChange={v => setProfile(p => ({ ...p, marital_status: v }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {maritalOptions.map(opt => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button onClick={onSave} disabled={saving} className="w-full md:w-auto gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Salvar Alterações
        </Button>
      </CardContent>
    </Card>
  );
};