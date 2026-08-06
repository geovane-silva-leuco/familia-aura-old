import { useState } from 'react';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Calendar } from '@/components/ui/calendar';
import { Calendar as CalendarIcon, Plus, Clock, MapPin, Trash2, RefreshCw, Loader2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, isSameDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { pushEventToGoogle, pullEventsFromGoogle, deleteGoogleCalendarEvent } from '@/lib/googleCalendar';
import { Database } from '@/integrations/supabase/types';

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
  const [syncing, setSyncing] = useState(false);

  const { data: events = [] } = useQuery({
    queryKey: ['events', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('events').select('*').eq('user_id', user!.id).order('start_time');
      return data || [];
    },
    enabled: !!user,
  });

  const { data: profile } = useQuery({
    queryKey: ['profile-sync', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('calendar_sync_enabled').eq('user_id', user!.id).single();
      return data;
    },
    enabled: !!user,
  });

  const calendarSyncEnabled = (profile as unknown as { calendar_sync_enabled: boolean })?.calendar_sync_enabled || false;

  const createEvent = useMutation({
    mutationFn: async () => {
      if (!user || !title || !startTime) return;
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      const startIso = `${dateStr}T${startTime}:00`;
      const endIso = endTime ? `${dateStr}T${endTime}:00` : null;

      const { data } = await supabase.from('events').insert({
        user_id: user.id,
        title,
        start_time: startIso,
        end_time: endIso,
        description: description || null,
        location: location || null,
      }).select('id').single();

      await logActivity(user.id, 'create', 'event', data?.id || null, { title, date: dateStr });

      // Push to Google Calendar if enabled
      if (calendarSyncEnabled && data) {
        pushEventToGoogle(data.id, {
          title,
          description,
          location,
          start_time: startIso,
          end_time: endIso,
        }).then((gid) => {
          if (gid) toast.success('Sincronizado com Google Agenda ✓');
        });
      }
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
    mutationFn: async (event: Database['public']['Tables']['events']['Row']) => {
      // Delete from Google Calendar first if synced
      if (event.google_event_id && calendarSyncEnabled) {
        await deleteGoogleCalendarEvent(event.google_event_id);
      }
      await supabase.from('events').delete().eq('id', event.id);
      await logActivity(user!.id, 'delete', 'event', event.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      toast.success('Evento removido');
    },
  });

  const handleSyncFromGoogle = async () => {
    setSyncing(true);
    try {
      const result = await pullEventsFromGoogle();
      if (result) {
        queryClient.invalidateQueries({ queryKey: ['events'] });
        toast.success(`Sincronizado: ${result.imported} novos, ${result.skipped} já existentes`);
      } else {
        toast.error('Não foi possível sincronizar. Verifique a conexão com Google nas Configurações.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const dayEvents = events.filter((e) => isSameDay(new Date(e.start_time), selectedDate));
  const eventDates = events.map((e) => new Date(e.start_time));

  return (
    <div className="p-3 sm:p-6 h-full overflow-y-auto">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 sm:mb-6 gap-3">
        <h1 className="text-2xl font-bold text-foreground">Agenda</h1>
        <div className="flex items-center gap-2 flex-wrap">
          {calendarSyncEnabled && (
            <Button variant="outline" size="sm" className="gap-2" onClick={handleSyncFromGoogle} disabled={syncing}>
              {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Sincronizar Google
            </Button>
          )}
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 gradient-primary text-primary-foreground" size="sm"><Plus className="w-4 h-4" /> Novo evento</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Novo evento</DialogTitle></DialogHeader>
              <div className="space-y-4 mt-4">
                <div><Label>Título</Label><Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex: Reunião com dentista" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Início</Label><Input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} /></div>
                  <div><Label>Fim (opcional)</Label><Input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} /></div>
                </div>
                <div><Label>Local (opcional)</Label><Input value={location} onChange={e => setLocation(e.target.value)} placeholder="Ex: Consultório" /></div>
                <div><Label>Descrição (opcional)</Label><Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Detalhes..." /></div>
                {calendarSyncEnabled && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <CalendarIcon className="w-3.5 h-3.5 text-primary" /> Será sincronizado com Google Agenda automaticamente
                  </p>
                )}
                <Button onClick={() => createEvent.mutate()} className="w-full gradient-primary text-primary-foreground" disabled={!title || !startTime}>Criar evento</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-4 sm:gap-6">
        <Card className="p-3 sm:p-4 shadow-soft border-border w-full lg:w-auto">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={d => d && setSelectedDate(d)}
            locale={ptBR}
            modifiers={{ hasEvent: eventDates }}
            modifiersClassNames={{ hasEvent: 'bg-primary/20 text-primary font-bold' }}
            className="pointer-events-auto"
          />
        </Card>

        <Card className="p-4 sm:p-5 shadow-soft border-border">
          <h2 className="text-base font-semibold text-foreground mb-3">
            {format(selectedDate, "d 'de' MMMM, EEEE", { locale: ptBR })}
          </h2>
          {dayEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Nenhum evento neste dia</p>
          ) : (
            <div className="space-y-3">
              {dayEvents.map((ev) => (
                <motion.div key={ev.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-start gap-3 p-3 rounded-xl bg-muted group">
                  <div className="w-1 h-full min-h-[40px] rounded-full bg-primary flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{ev.title}</p>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5 flex-wrap">
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{format(new Date(ev.start_time), 'HH:mm')}{ev.end_time ? ` - ${format(new Date(ev.end_time), 'HH:mm')}` : ''}</span>
                          {ev.location && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{ev.location}</span>}
                          {ev.google_event_id && <span className="text-primary text-[10px]">● Google</span>}
                        </div>
                      </div>
                      <button onClick={() => deleteEvent.mutate(ev)} className="text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

export default CalendarPage;
