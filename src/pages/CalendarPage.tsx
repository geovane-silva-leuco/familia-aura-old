import { Card } from '@/components/ui/card';
import { Calendar as CalendarIcon } from 'lucide-react';

const CalendarPage = () => (
  <div className="p-6 h-full overflow-y-auto">
    <h1 className="text-2xl font-bold text-foreground mb-6">Agenda</h1>
    <Card className="p-8 shadow-soft border-border flex flex-col items-center justify-center text-center min-h-[300px]">
      <CalendarIcon className="w-12 h-12 text-muted-foreground mb-4" />
      <h2 className="text-lg font-semibold text-foreground mb-2">Em breve: Integração Google Calendar</h2>
      <p className="text-muted-foreground max-w-md">
        Use o chat da Aura para criar eventos: "Marcar reunião amanhã às 10h". 
        Em breve conectaremos ao Google Calendar para sincronização automática.
      </p>
    </Card>
  </div>
);

export default CalendarPage;
