import { useState } from 'react';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Calendar } from '@/components/ui/calendar';
import { Calendar as CalendarIcon, Plus, Clock, MapPin, Trash2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, isSameDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const CalendarPage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');

  const { data: events = [] } = useQuery({
    queryKey: ['events', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('events').select('*').eq('user_id', user!.id).order('start_time');
      return data || [];
    },
    enabled: !!user,
  });

  const createEvent = useMutation({
    mutationFn: async () => {
      if (!user || !title || !startTime) return;
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      const { data } = await supabase.from('events').insert({
        user_id: user.id,
        title,
        start_time: `${dateStr}T${startTime}:00`,
        end_time: endTime ? `${dateStr}T${endTime}:00` : null,
        description: description || null,
        location: location || null,
      }).select('id').single();
      await logActivity(user.id, 'create', 'event', data?.id || null, { title, date: dateStr });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      toast.success('Evento criado! 📅');
      setTitle(''); setStartTime(''); setEndTime(''); setDescription(''); setLocation('');
      setDialogOpen(false);
    },
    onError: () => toast.error('Erro ao criar evento'),
  });

  const deleteEvent = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from('events').delete().eq('id', id);
      await logActivity(user!.id, 'delete', 'event', id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      toast.success('Evento removido');
    },
  });

  const dayEvents = events.filter((e: any) => isSameDay(new Date(e.start_time), selectedDate));
  const eventDates = events.map((e: any) => new Date(e.start_time));

  return (
    <div className="p-6 h-full overflow-y-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-foreground">Agenda</h1>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2 gradient-primary text-primary-foreground"><Plus className="w-4 h-4" /> Novo evento</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Criar evento - {format(selectedDate, "d 'de' MMMM", { locale: ptBR })}</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-4">
              <div><Label>Título *</Label><Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex: Reunião com cliente" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Início *</Label><Input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} /></div>
                <div><Label>Término</Label><Input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} /></div>
              </div>
              <div><Label>Local</Label><Input value={location} onChange={e => setLocation(e.target.value)} placeholder="Ex: Escritório" /></div>
              <div><Label>Descrição</Label><Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Notas..." /></div>
              <Button onClick={() => createEvent.mutate()} className="w-full gradient-primary text-primary-foreground" disabled={!title || !startTime}>
                Criar evento
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid md:grid-cols-[auto_1fr] gap-6">
        <Card className="p-4 shadow-soft border-border w-fit">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={(d) => d && setSelectedDate(d)}
            locale={ptBR}
            modifiers={{ hasEvent: eventDates }}
            modifiersClassNames={{ hasEvent: 'bg-primary/20 text-primary font-bold' }}
          />
        </Card>

        <Card className="p-5 shadow-soft border-border">
          <h2 className="text-base font-semibold text-foreground mb-4">
            {format(selectedDate, "EEEE, d 'de' MMMM", { locale: ptBR })}
          </h2>
          {dayEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum evento neste dia. Use o chat: "Marcar reunião amanhã às 10h"</p>
          ) : (
            <div className="space-y-3">
              {dayEvents.map((ev: any) => (
                <motion.div key={ev.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-start gap-3 p-3 rounded-lg bg-muted group">
                  <div className="w-1 h-full min-h-[40px] rounded-full bg-primary shrink-0" />
                  <div className="flex-1">
                    <p className="font-medium text-foreground">{ev.title}</p>
                    <div className="flex flex-wrap gap-3 mt-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{format(new Date(ev.start_time), 'HH:mm')}{ev.end_time && ` - ${format(new Date(ev.end_time), 'HH:mm')}`}</span>
                      {ev.location && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{ev.location}</span>}
                    </div>
                    {ev.description && <p className="text-xs text-muted-foreground mt-1">{ev.description}</p>}
                  </div>
                  <button onClick={() => deleteEvent.mutate(ev.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </motion.div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-6 p-4 shadow-soft border-border bg-muted/50">
        <p className="text-sm text-muted-foreground">
          💡 <strong>Integração Google Calendar:</strong> Em breve! Por enquanto, crie eventos pelo chat ou pelo botão acima.
        </p>
      </Card>
    </div>
  );
};

export default CalendarPage;
