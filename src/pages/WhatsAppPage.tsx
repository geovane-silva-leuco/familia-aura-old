import { useState, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Sparkles, MessageSquare, FileText, Lightbulb, Send, Copy, Trash2, ExternalLink, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { toast } from 'sonner';

type AnalysisMode = 'summarize' | 'advise' | 'reply';

const modeConfig: Record<AnalysisMode, { label: string; icon: typeof FileText; description: string; color: string }> = {
  summarize: { label: 'Resumir', icon: FileText, description: 'Resumo claro e objetivo da conversa', color: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
  advise: { label: 'Aconselhar', icon: Lightbulb, description: 'Sugestões e conselhos sobre a conversa', color: 'bg-amber-500/10 text-amber-600 border-amber-500/20' },
  reply: { label: 'Responder', icon: Send, description: 'Gerar sugestão de resposta para copiar', color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
};

const WhatsAppPage = () => {
  const { user } = useAuth();
  const [conversation, setConversation] = useState('');
  const [result, setResult] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeMode, setActiveMode] = useState<AnalysisMode | null>(null);
  const [history, setHistory] = useState<Array<{ mode: AnalysisMode; input: string; output: string }>>([]);
  const resultRef = useRef<HTMLDivElement>(null);

  const analyzeConversation = async (mode: AnalysisMode) => {
    if (!conversation.trim()) {
      toast.error('Cole a conversa do WhatsApp primeiro');
      return;
    }
    if (!user) return;

    setActiveMode(mode);
    setIsLoading(true);
    setResult('');

    const modePrompts: Record<AnalysisMode, string> = {
      summarize: `Resuma a seguinte conversa de WhatsApp de forma clara, destacando os pontos principais, decisões tomadas e pendências:\n\n${conversation}`,
      advise: `Analise a seguinte conversa de WhatsApp e dê conselhos ao usuário sobre como lidar com a situação, o que responder, ou o que fazer a seguir:\n\n${conversation}`,
      reply: `Com base na seguinte conversa de WhatsApp, gere uma sugestão de resposta natural e adequada ao contexto. A resposta deve soar como se fosse escrita pelo próprio usuário, informal mas educada:\n\n${conversation}`,
    };

    try {
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-assist`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({
          messages: [{ role: 'user', content: modePrompts[mode] }],
          mode,
        }),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || 'Erro na análise');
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
              setResult(fullContent);
            }
          } catch {
            buffer = line + '\n' + buffer;
            break;
          }
        }
      }

      setHistory(prev => [{ mode, input: conversation.slice(0, 100) + '...', output: fullContent }, ...prev].slice(0, 10));
    } catch (err: any) {
      toast.error(err.message || 'Erro ao analisar conversa');
    } finally {
      setIsLoading(false);
    }
  };

  const copyResult = () => {
    navigator.clipboard.writeText(result);
    toast.success('Texto copiado! Cole no WhatsApp.');
  };

  return (
    <div className="h-full flex flex-col lg:flex-row gap-4 p-4 overflow-auto">
      {/* Left: Input */}
      <div className="flex-1 flex flex-col gap-4 min-w-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#25D366]/10 flex items-center justify-center">
              <MessageSquare className="w-5 h-5 text-[#25D366]" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">WhatsApp Assistant</h1>
              <p className="text-xs text-muted-foreground">Cole conversas e deixe a Aura analisar</p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <a href="https://web.whatsapp.com" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Abrir WhatsApp Web</span>
            </a>
          </Button>
        </div>

        <Card className="flex-1 flex flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Cole a conversa do WhatsApp aqui
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col gap-3">
            <Textarea
              value={conversation}
              onChange={(e) => setConversation(e.target.value)}
              placeholder={'Exemplo:\n\nJoão: Oi, tudo bem?\nVocê: Tudo sim! E aí?\nJoão: Queria saber sobre aquele projeto...\nVocê: Qual projeto?\nJoão: O da apresentação de sexta'}
              className="flex-1 min-h-[200px] resize-none text-sm font-mono bg-muted/30 border-0"
            />

            <div className="flex items-center gap-2">
              <p className="text-xs text-muted-foreground mr-auto">
                {conversation.length > 0 ? `${conversation.split('\n').filter(l => l.trim()).length} linhas` : 'Nenhum texto colado'}
              </p>
              {conversation && (
                <Button variant="ghost" size="sm" onClick={() => { setConversation(''); setResult(''); setActiveMode(null); }}>
                  <Trash2 className="w-3.5 h-3.5 mr-1" /> Limpar
                </Button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(Object.entries(modeConfig) as [AnalysisMode, typeof modeConfig['summarize']][]).map(([mode, config]) => (
                <Button
                  key={mode}
                  variant="outline"
                  className={`flex flex-col items-center gap-1.5 h-auto py-3 transition-all ${
                    activeMode === mode ? 'ring-2 ring-primary border-primary' : ''
                  } ${!conversation.trim() ? 'opacity-50' : ''}`}
                  onClick={() => analyzeConversation(mode)}
                  disabled={isLoading || !conversation.trim()}
                >
                  {isLoading && activeMode === mode ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <config.icon className="w-5 h-5" />
                  )}
                  <span className="text-xs font-semibold">{config.label}</span>
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Info card for future extension */}
        <Card className="bg-muted/30 border-dashed">
          <CardContent className="py-3 px-4">
            <div className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <div className="text-xs text-muted-foreground">
                <p className="font-medium text-foreground mb-0.5">🚀 Em breve: Extensão Chrome</p>
                <p>Futuramente, uma extensão do navegador permitirá que a Aura leia as conversas automaticamente, sem precisar colar o texto.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Right: Result */}
      <div className="flex-1 flex flex-col gap-4 min-w-0">
        <AnimatePresence mode="wait">
          {result ? (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex-1 flex flex-col"
            >
              <Card className="flex-1 flex flex-col">
                <CardHeader className="pb-2 flex-row items-center justify-between">
                  <div className="flex items-center gap-2">
                    {activeMode && (
                      <Badge variant="outline" className={modeConfig[activeMode].color}>
                        {modeConfig[activeMode].label}
                      </Badge>
                    )}
                    <span className="text-xs text-muted-foreground">Resultado da Aura</span>
                  </div>
                  <Button variant="outline" size="sm" onClick={copyResult} className="gap-1.5">
                    <Copy className="w-3.5 h-3.5" />
                    Copiar
                  </Button>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto" ref={resultRef}>
                  <div className="prose prose-sm max-w-none text-foreground">
                    <ReactMarkdown>{result}</ReactMarkdown>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex-1 flex items-center justify-center"
            >
              <div className="text-center opacity-50">
                <MessageSquare className="w-12 h-12 mx-auto mb-3 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Cole uma conversa e escolha uma ação</p>
                <p className="text-xs text-muted-foreground mt-1">Resumir · Aconselhar · Responder</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* History */}
        {history.length > 0 && (
          <Card>
            <CardHeader className="py-2 px-4">
              <CardTitle className="text-xs font-medium text-muted-foreground">Histórico recente</CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-3 space-y-1.5 max-h-40 overflow-auto">
              {history.map((item, i) => (
                <button
                  key={i}
                  onClick={() => { setResult(item.output); setActiveMode(item.mode); }}
                  className="w-full text-left flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-muted/50 transition-colors"
                >
                  <Badge variant="outline" className={`${modeConfig[item.mode].color} text-[10px] px-1.5`}>
                    {modeConfig[item.mode].label}
                  </Badge>
                  <span className="text-xs text-muted-foreground truncate">{item.input}</span>
                </button>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default WhatsAppPage;
