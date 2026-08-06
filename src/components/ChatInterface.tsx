import { useState, useRef, useEffect, useCallback } from 'react';

interface SpeechRecognitionEvent extends Event {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
      isFinal: boolean;
    };
  };
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}

interface SpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
  onend: (event: Event) => void;
  start: () => void;
  stop: () => void;
}
import { useAuth } from '@/hooks/useAuth';
import { pushEventToGoogle } from '@/lib/googleCalendar';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Send, Sparkles, Volume2, VolumeX, Mic, MicOff, CheckCircle2, FolderPlus, Folder, X, Trash2, Edit2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Database } from '@/integrations/supabase/types';

type MessageRow = Database['public']['Tables']['messages']['Row'];
type MessageInsert = Database['public']['Tables']['messages']['Insert'];
type TransactionRow = Database['public']['Tables']['transactions']['Row'];

interface Message extends Omit<MessageRow, 'action'> {
  action: ActionData | null;
}

interface ActionData {
  [key: string]: string | number | boolean | Record<string, string | number | boolean | null> | null | undefined;
  type: 'expense' | 'income' | 'event' | 'update_transaction' | 'delete_transaction' | 'transfer' | 'reminder';
  amount?: number;
  category?: string;
  description?: string;
  title?: string;
  start_time?: string;
  end_time?: string;
  location?: string;
  account_name?: string;
  from_account?: string;
  to_account?: string;
  transaction_id?: string;
  updates?: Record<string, string | number | boolean | null>;
  remind_at?: string;
  recurrence?: string | null;
  is_private?: boolean;
}

const stripAction = (text: string) => text.replace(/:::ACTION:::[\s\S]*?:::END_ACTION:::/g, '').trim();

const stripMarkdownForSpeech = (text: string) => {
  return text
    .replace(/:::ACTION:::[\s\S]*?:::END_ACTION:::/g, '')
    .replace(/\*\*\*(.*?)\*\*\*/g, '$1')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/#{1,6}\s/g, '')
    .replace(/`{1,3}[^`]*`{1,3}/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[>\-•]/g, '')
    // Remove emojis
    .replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]|[\u{1FA00}-\u{1FA6F}]|[\u{1FA70}-\u{1FAFF}]|[\u{2702}-\u{27B0}]|[\u{FE00}-\u{FE0F}]|[\u{200D}]|[\u{20E3}]|[\u{E0020}-\u{E007F}]/gu, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
};

const parseAction = (text: string): ActionData | null => {
  const match = text.match(/:::ACTION:::([\s\S]*?):::END_ACTION:::/);
  if (!match) return null;
  try {
    return JSON.parse(match[1].trim());
  } catch {
    return null;
  }
};

const getAccountByName = async (userId: string, name: string) => {
  const { data } = await supabase
    .from('accounts')
    .select('id, name, balance')
    .eq('user_id', userId)
    .ilike('name', `%${name}%`)
    .limit(1);
  return data?.[0] || null;
};

const getOrCreateDefaultAccount = async (userId: string): Promise<string | undefined> => {
  const { data: accounts } = await supabase.from('accounts').select('id').eq('user_id', userId).limit(1);
  if (accounts && accounts.length > 0) return accounts[0].id;
  const { data: newAccount, error } = await supabase.from('accounts').insert({
    user_id: userId, name: 'Carteira', type: 'wallet' as const,
  }).select('id').single();
  if (error) { console.error('Error creating default account:', error); return undefined; }
  return newAccount?.id;
};

const logActivity = async (
  userId: string, actionType: string, entityType: string,
  entityId: string | null, source: string, details: Record<string, string | number | boolean | null>
) => {
  await supabase.from('activity_logs').insert({
    user_id: userId, action_type: actionType, entity_type: entityType,
    entity_id: entityId, source, details,
  });
};

const processAction = async (action: ActionData, userId: string) => {
  try {
    if (action.type === 'transfer') {
      // Transfer between accounts
      if (!action.from_account || !action.to_account || !action.amount) {
        toast.error('Dados insuficientes para transferência');
        return;
      }
      const fromAcc = await getAccountByName(userId, action.from_account);
      const toAcc = await getAccountByName(userId, action.to_account);
      if (!fromAcc || !toAcc) {
        toast.error('Conta não encontrada para transferência');
        return;
      }

      // Warn about negative balance
      const newFromBalance = Number(fromAcc.balance) - action.amount;
      if (newFromBalance < 0) {
        toast.warning(`⚠️ Atenção: ${fromAcc.name} ficará com saldo negativo (R$ ${newFromBalance.toFixed(2)})`);
      }

      await supabase.from('accounts').update({ balance: newFromBalance }).eq('id', fromAcc.id);
      await supabase.from('accounts').update({ balance: Number(toAcc.balance) + action.amount }).eq('id', toAcc.id);

      await logActivity(userId, 'create', 'transaction', null, 'aura', {
        type: 'transfer', amount: action.amount,
        from_account: fromAcc.name, to_account: toAcc.name,
        description: action.description || `Transferência de ${fromAcc.name} para ${toAcc.name}`,
      });

      toast.success(`💸 Transferência de R$ ${action.amount.toFixed(2)}: ${fromAcc.name} → ${toAcc.name}`);
    } else if (action.type === 'expense' || action.type === 'income') {
      let accountId: string | undefined;
      let accountBalance = 0;
      let accountName = 'Carteira';

      if (action.account_name) {
        const account = await getAccountByName(userId, action.account_name);
        if (account) {
          accountId = account.id;
          accountBalance = Number(account.balance);
          accountName = account.name;
        }
      }

      if (!accountId) {
        accountId = await getOrCreateDefaultAccount(userId);
        if (accountId) {
          const { data } = await supabase.from('accounts').select('balance, name').eq('id', accountId).single();
          if (data) { accountBalance = Number(data.balance); accountName = data.name; }
        }
      }
      if (!accountId) return;

      if (!action.amount || action.amount <= 0) { toast.error('Valor inválido'); return; }
      const delta = action.type === 'income' ? action.amount : -action.amount;
      const newBalance = accountBalance + delta;

      // Warn about negative balance
      if (newBalance < 0 && action.type === 'expense') {
        toast.warning(`⚠️ Atenção: ${accountName} ficará com saldo negativo (R$ ${newBalance.toFixed(2)}). Considere como cheque especial.`);
      }

      const { data: tx } = await supabase.from('transactions').insert({
        user_id: userId, account_id: accountId, amount: action.amount!,
        type: action.type, category: action.category || 'outros',
        description: action.description || '',
        is_private: action.is_private || false,
      }).select('id').single();

      await supabase.from('accounts').update({ balance: newBalance }).eq('id', accountId);

      await logActivity(userId, 'create', 'transaction', tx?.id || null, 'aura', {
        type: action.type, amount: action.amount, category: action.category,
        description: action.description, account_name: accountName,
      });

      toast.success(`${action.type === 'expense' ? '💸 Gasto' : '💰 Receita'} registrado: R$ ${action.amount!.toFixed(2)} - ${action.description}`);
    } else if (action.type === 'update_transaction') {
      if (action.updates) {
        const updates: Record<string, string | number | boolean | null> = { ...action.updates };

        if (updates.account_name) {
          const accountName = String(updates.account_name);
          const newAccount = await getAccountByName(userId, accountName);
          if (newAccount) {
            updates.account_id = newAccount.id;

            const { data: oldTx } = await supabase
              .from('transactions')
              .select('*, accounts!inner(name, balance)')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(10) as unknown as { data: (TransactionRow & { accounts: { name: string; balance: number } })[] | null };

            const target = (oldTx || []).find((t) =>
              action.description && t.description?.toLowerCase().includes(action.description.toLowerCase())
            ) || oldTx?.[0];

            if (target) {
              const oldDelta = target.type === 'income' ? -target.amount : target.amount;
              await supabase.from('accounts').update({ balance: target.accounts.balance + oldDelta }).eq('id', target.account_id);

              const newDelta = target.type === 'income' ? target.amount : -target.amount;
              const { data: newAccData } = await supabase.from('accounts').select('balance').eq('id', newAccount.id).single();
              if (newAccData) {
                await supabase.from('accounts').update({ balance: newAccData.balance + newDelta }).eq('id', newAccount.id);
              }

              await supabase.from('transactions').update({ account_id: newAccount.id }).eq('id', target.id);

              await logActivity(userId, 'update', 'transaction', target.id, 'aura', {
                description: target.description,
                old_account: target.accounts.name,
                new_account: newAccount.name,
              });

              toast.success(`✏️ Transação movida para ${newAccount.name}`);
            }
          }
          delete updates.account_name;
        }
      }
    } else if (action.type === 'event') {
      const { data: ev } = await supabase.from('events').insert({
        user_id: userId, title: action.title!, start_time: action.start_time!,
        end_time: action.end_time || null, description: action.description || null,
        location: action.location || null,
      }).select('id').single();

      await logActivity(userId, 'create', 'event', ev?.id || null, 'aura', {
        title: action.title, start_time: action.start_time,
      });

      toast.success(`📅 Evento criado: ${action.title}`);

      // Push to Google Calendar in background if user has sync enabled
      if (ev?.id) {
        const { data: profile } = await supabase.from('profiles').select('calendar_sync_enabled').eq('user_id', userId).single();
        if (profile?.calendar_sync_enabled) {
          pushEventToGoogle(ev.id, {
            title: action.title!,
            description: action.description,
            location: action.location,
            start_time: action.start_time!,
            end_time: action.end_time,
          }).then((gid) => {
            if (gid) toast.success('Sincronizado com Google Agenda ✓');
          });
        }
      }
    } else if (action.type === 'reminder') {
      const { data: rem } = await supabase.from('reminders').insert({
        user_id: userId,
        title: action.title!,
        remind_at: action.remind_at!,
        description: action.description || null,
        recurrence: action.recurrence || null,
      }).select('id').single();

      await logActivity(userId, 'create', 'reminder', rem?.id || null, 'aura', {
        title: action.title, remind_at: action.remind_at, recurrence: action.recurrence,
      });

      toast.success(`🔔 Lembrete criado: ${action.title}${action.recurrence ? ' (recorrente)' : ''}`);
    }
  } catch (err) {
    const error = err as Error;
    toast.error('Erro ao processar ação: ' + (error.message || 'desconhecido'));
  }
};

interface ChatInterfaceProps {
  compact?: boolean;
  folderId?: string | null;
}

const ChatInterface = ({ compact = false, folderId = null }: ChatInterfaceProps) => {
  const { user } = useAuth();
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [pendingVoiceText, setPendingVoiceText] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const queryClient = useQueryClient();

  const { data: messages = [] } = useQuery({
    queryKey: ['messages', user?.id, folderId],
    queryFn: async () => {
      if (!user) return [];
      let query = supabase
        .from('messages')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true })
        .limit(100);
      if (folderId) {
        query = query.eq('folder_id', folderId);
      } else {
        query = query.is('folder_id', null);
      }
      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as unknown as Message[];
    },
    enabled: !!user,
  });

  const sendMessage = useMutation({
    mutationFn: async (content: string) => {
      if (!user) return;

      // Optimistic: show user message immediately
      const optimisticMsg: Message = {
        id: `temp-${Date.now()}`,
        content,
        role: 'user',
        intent: null,
        action: null,
        created_at: new Date().toISOString(),
        user_id: user.id,
        folder_id: folderId,
      };
      queryClient.setQueryData<Message[]>(
        ['messages', user.id, folderId],
        (old = []) => [...old, optimisticMsg]
      );

      await supabase.from('messages').insert({ user_id: user.id, content, role: 'user', folder_id: folderId });

      setIsStreaming(true);
      setStreamingContent('');

      const allMessages = [
        ...messages.map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
        { role: 'user' as const, content },
      ];

      const { data: userAccounts } = await supabase.from('accounts').select('id, name, type, balance').eq('user_id', user.id);

      // Get folder instructions if in a folder
      let folderInstructions = '';
      if (folderId) {
        const { data: folder } = await supabase.from('chat_folders').select('instructions').eq('id', folderId).single();
        if (folder?.instructions) folderInstructions = folder.instructions;
      }

      const { data: { session: currentSession } } = await supabase.auth.getSession();
      const accessToken = currentSession?.access_token;
      if (!accessToken) throw new Error('Sessão expirada. Faça login novamente.');

      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ messages: allMessages, accounts: userAccounts || [], folderInstructions }),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.error || 'Erro na resposta da IA');
      }

      const reader = resp.body?.getReader();
      if (!reader) throw new Error('No stream');

      const decoder = new TextDecoder();
      let fullContent = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
          let line = buffer.slice(0, newlineIndex);
          buffer = buffer.slice(newlineIndex + 1);
          if (line.endsWith('\r')) line = line.slice(0, -1);
          if (!line.startsWith('data: ')) continue;
          const jsonStr = line.slice(6).trim();
          if (jsonStr === '[DONE]') break;
          try {
            const parsed = JSON.parse(jsonStr);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              fullContent += delta;
              setStreamingContent(fullContent);
            }
          } catch {
            buffer = line + '\n' + buffer;
            break;
          }
        }
      }

      const action = parseAction(fullContent);
      const displayText = stripAction(fullContent);
      const intent = action?.type === 'expense' || action?.type === 'income' || action?.type === 'update_transaction' || action?.type === 'transfer'
        ? 'financeiro'
        : action?.type === 'event' || action?.type === 'reminder'
        ? 'agenda'
        : 'geral';

      await supabase.from('messages').insert([{
        user_id: user.id, content: displayText, role: 'assistant',
        intent: intent as "agenda" | "financeiro" | "tarefas" | "geral",
        action: action as ActionData,
        folder_id: folderId,
      }]);

      if (action) {
        await processAction(action, user.id);
      }

      setIsStreaming(false);
      setStreamingContent('');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['activity_logs'] });
    },
    onError: (err) => {
      const error = err as Error;
      setIsStreaming(false);
      setStreamingContent('');
      toast.error(error.message || 'Erro ao enviar mensagem');
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  // Track speaking state
  useEffect(() => {
    const checkSpeaking = setInterval(() => {
      setIsSpeaking(speechSynthesis.speaking);
    }, 200);
    return () => clearInterval(checkSpeaking);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const textToSend = (pendingVoiceText || input).trim();
    if (!textToSend || isStreaming || sendMessage.isPending) return;
    if (textToSend.length > 5000) { toast.error('Mensagem muito longa (máx 5000 caracteres)'); return; }
    sendMessage.mutate(textToSend);
    setInput('');
    setPendingVoiceText('');
    setIsListening(false);
    recognitionRef.current?.stop();
  };

  const handleSendVoice = () => {
    if (pendingVoiceText && !isStreaming && !sendMessage.isPending) {
      sendMessage.mutate(pendingVoiceText.trim());
      setInput('');
      setPendingVoiceText('');
      setIsListening(false);
      recognitionRef.current?.stop();
    }
  };

  const toggleMic = useCallback(() => {
    const SpeechRecognitionClass = (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition;
    if (!SpeechRecognitionClass) {
      toast.error('Seu navegador não suporta reconhecimento de voz');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognitionClass() as SpeechRecognition;
    recognition.lang = 'pt-BR';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
      setPendingVoiceText(transcript);
      setIsListening(false);
    };

    recognition.onerror = () => {
      setIsListening(false);
      toast.error('Erro no reconhecimento de voz');
    };

    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
    setPendingVoiceText('');
  }, [isListening]);

  const speakText = (text: string) => {
    // If already speaking, stop
    if (speechSynthesis.speaking) {
      speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const cleanText = stripMarkdownForSpeech(text);
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'pt-BR';
    utterance.rate = 1.25;
    utterance.pitch = 1.15;
    utterance.volume = 1;

    // Find best female Portuguese voice
    const voices = speechSynthesis.getVoices();
    const ptVoices = voices.filter((v) => v.lang.startsWith('pt'));
    const femaleVoice = ptVoices.find((v) =>
      v.name.toLowerCase().includes('female') ||
      v.name.toLowerCase().includes('feminina') ||
      v.name.includes('Google português do Brasil') ||
      v.name.includes('Luciana') ||
      v.name.includes('Francisca')
    ) || ptVoices.find((v) => v.name.includes('Google')) || ptVoices[0];

    if (femaleVoice) utterance.voice = femaleVoice;

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const hasPendingVoice = !!pendingVoiceText;

  return (
    <div className={`flex flex-col ${compact ? 'h-full' : 'h-full'}`}>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && !isStreaming && !compact && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-16 h-16 rounded-2xl gradient-primary flex items-center justify-center mb-4">
              <Sparkles className="w-8 h-8 text-primary-foreground" />
            </div>
            <h2 className="text-2xl font-bold text-foreground mb-2">Olá! Eu sou a Aura 👋</h2>
            <p className="text-muted-foreground max-w-md">Sua assistente pessoal inteligente. Me pergunte qualquer coisa!</p>
            <div className="flex flex-wrap gap-2 mt-6 justify-center">
              {['O que tenho hoje?', 'Comprei pão por 5 reais', 'Transfere 100 da Carteira pro Nubank', 'Quanto gastei este mês?'].map((s) => (
                <button key={s} onClick={() => setInput(s)} className="px-4 py-2 rounded-full bg-secondary text-secondary-foreground text-sm hover:bg-secondary/80 transition-colors">
                  {s}
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {messages.length === 0 && !isStreaming && compact && (
          <div className="flex flex-col items-center justify-center h-full text-center opacity-60">
            <Sparkles className="w-8 h-8 text-primary mb-2" />
            <p className="text-sm text-muted-foreground">Fale com a Aura sobre suas finanças</p>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm ${
              msg.role === 'user'
                ? 'bg-chat-user text-foreground rounded-br-md'
                : 'bg-chat-ai text-foreground rounded-bl-md shadow-soft'
            }`}>
              {msg.role === 'assistant' ? (
                <div className="prose prose-sm max-w-none">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>
              ) : (
                <p>{msg.content}</p>
              )}
              {msg.role === 'assistant' && (
                <div className="flex items-center gap-2 mt-2 border-t border-border/30 pt-2">
                  <button
                    onClick={() => speakText(msg.content)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                      isSpeaking
                        ? 'bg-accent text-accent-foreground animate-pulse shadow-md'
                        : 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm hover:shadow-md'
                    }`}
                    title={isSpeaking ? 'Parar' : 'Ouvir resposta'}
                  >
                    {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{isSpeaking ? 'Parar' : 'Ouvir'}</span>
                  </button>
                  {msg.action && (
                    <span className="text-xs text-primary flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Ação executada
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {isStreaming && streamingContent && (
          <div className="flex justify-start">
            <div className="max-w-[80%] px-4 py-3 rounded-2xl bg-chat-ai text-foreground rounded-bl-md shadow-soft text-sm">
              <div className="prose prose-sm max-w-none">
                <ReactMarkdown>{stripAction(streamingContent)}</ReactMarkdown>
              </div>
            </div>
          </div>
        )}

        {isStreaming && !streamingContent && (
          <div className="flex justify-start">
            <div className="px-4 py-3 rounded-2xl bg-chat-ai rounded-bl-md shadow-soft flex gap-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="border-t border-border p-4 bg-background">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Button
            type="button"
            size="icon"
            variant={isListening ? 'default' : 'ghost'}
            className={`h-11 w-11 shrink-0 ${isListening ? 'gradient-primary text-primary-foreground animate-pulse' : ''}`}
            onClick={toggleMic}
            title={isListening ? 'Parar gravação' : 'Gravar áudio'}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </Button>
          <Input
            value={input}
            onChange={(e) => { setInput(e.target.value); setPendingVoiceText(''); }}
            placeholder={isListening ? 'Ouvindo...' : 'Fale com a Aura...'}
            className="flex-1 h-11 bg-muted border-0 focus-visible:ring-1"
            disabled={isStreaming}
          />
          <Button
            type={hasPendingVoice ? 'button' : 'submit'}
            size="icon"
            className={`h-11 w-11 shrink-0 transition-all duration-300 ${
              hasPendingVoice || isListening
                ? 'gradient-primary text-primary-foreground scale-110 shadow-lg ring-2 ring-primary/50 animate-pulse'
                : 'gradient-primary text-primary-foreground hover:opacity-90'
            }`}
            disabled={(!input.trim() && !hasPendingVoice) || isStreaming || sendMessage.isPending}
            onClick={hasPendingVoice ? handleSendVoice : undefined}
          >
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </div>
    </div>
  );
};

export default ChatInterface;
