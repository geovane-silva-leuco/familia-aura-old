import { useState, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { Navigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import {
  Sparkles, MessageSquare, FileText, Lightbulb, Send, Copy, Trash2,
  ExternalLink, Loader2, Chrome, Download, Clock, Bot, Shield,
  CheckCircle2, Zap, ArrowRight, Clipboard, RotateCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { toast } from 'sonner';

type AnalysisMode = 'summarize' | 'advise' | 'reply';

const modeConfig: Record<AnalysisMode, { label: string; icon: typeof FileText; description: string; gradient: string; iconBg: string }> = {
  summarize: {
    label: 'Resumir',
    icon: FileText,
    description: 'Resumo claro com pontos-chave e pendências',
    gradient: 'from-blue-500 to-blue-600',
    iconBg: 'bg-blue-500/10 text-blue-500',
  },
  advise: {
    label: 'Aconselhar',
    icon: Lightbulb,
    description: 'Análise de contexto com sugestões práticas',
    gradient: 'from-amber-500 to-orange-500',
    iconBg: 'bg-amber-500/10 text-amber-500',
  },
  reply: {
    label: 'Responder',
    icon: Send,
    description: 'Gera resposta natural pronta para enviar',
    gradient: 'from-emerald-500 to-green-500',
    iconBg: 'bg-emerald-500/10 text-emerald-500',
  },
};

const WhatsAppPage = () => {
  const { user } = useAuth();
  const isAdmin = useIsAdmin();

  if (!isAdmin) {
    return <Navigate to="/app" replace />;
  }
  const [conversation, setConversation] = useState('');
  const [result, setResult] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeMode, setActiveMode] = useState<AnalysisMode | null>(null);
  const [history, setHistory] = useState<Array<{ mode: AnalysisMode; input: string; output: string; timestamp: Date }>>([]);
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

      setHistory(prev => [{ mode, input: conversation.slice(0, 80), output: fullContent, timestamp: new Date() }, ...prev].slice(0, 10));
    } catch (err: any) {
      toast.error(err.message || 'Erro ao analisar conversa');
    } finally {
      setIsLoading(false);
    }
  };

  const copyResult = () => {
    navigator.clipboard.writeText(result);
    toast.success('Copiado! Cole no WhatsApp.');
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setConversation(text);
        toast.success('Conversa colada!');
      }
    } catch {
      toast.error('Permissão negada para acessar a área de transferência');
    }
  };

  const lineCount = conversation.split('\n').filter(l => l.trim()).length;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-4 md:px-6 py-4 border-b border-border bg-gradient-to-r from-[#25D366]/5 to-primary/5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#25D366] to-[#128C7E] flex items-center justify-center shadow-lg shadow-[#25D366]/20">
              <MessageSquare className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
                WhatsApp Assistant
                <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-semibold">
                  <Sparkles className="w-3 h-3 mr-1" /> IA
                </Badge>
              </h1>
              <p className="text-xs text-muted-foreground">Analise, resuma e responda conversas com a Aura</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild className="hidden md:flex">
              <a href="https://web.whatsapp.com" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                <ExternalLink className="w-3.5 h-3.5" />
                WhatsApp Web
              </a>
            </Button>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-auto">
        <Tabs defaultValue="assistant" className="h-full flex flex-col">
          <div className="shrink-0 px-4 md:px-6 pt-3">
            <TabsList className="w-full max-w-md grid grid-cols-3 bg-muted/50">
              <TabsTrigger value="assistant" className="gap-1.5 text-xs">
                <Bot className="w-3.5 h-3.5" /> Assistente
              </TabsTrigger>
              <TabsTrigger value="extension" className="gap-1.5 text-xs">
                <Chrome className="w-3.5 h-3.5" /> Extensão
              </TabsTrigger>
              <TabsTrigger value="history" className="gap-1.5 text-xs">
                <Clock className="w-3.5 h-3.5" /> Histórico
              </TabsTrigger>
            </TabsList>
          </div>

          {/* ASSISTANT TAB */}
          <TabsContent value="assistant" className="flex-1 overflow-auto px-4 md:px-6 pb-4 mt-0">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 py-4">
              {/* Left: Input area */}
              <div className="flex flex-col gap-4">
                {/* Action cards */}
                <div className="grid grid-cols-3 gap-2">
                  {(Object.entries(modeConfig) as [AnalysisMode, typeof modeConfig['summarize']][]).map(([mode, config]) => (
                    <button
                      key={mode}
                      onClick={() => analyzeConversation(mode)}
                      disabled={isLoading || !conversation.trim()}
                      className={`group relative p-3 rounded-xl border border-border bg-card hover:shadow-lg transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed overflow-hidden ${
                        activeMode === mode && isLoading ? 'ring-2 ring-primary shadow-lg' : ''
                      }`}
                    >
                      <div className={`absolute inset-0 bg-gradient-to-br ${config.gradient} opacity-0 group-hover:opacity-5 transition-opacity`} />
                      <div className={`w-9 h-9 rounded-xl ${config.iconBg} flex items-center justify-center mx-auto mb-2`}>
                        {isLoading && activeMode === mode ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <config.icon className="w-4 h-4" />
                        )}
                      </div>
                      <p className="text-xs font-bold text-foreground">{config.label}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight hidden sm:block">{config.description}</p>
                    </button>
                  ))}
                </div>

                {/* Textarea */}
                <Card className="flex-1 flex flex-col border-border shadow-sm">
                  <CardHeader className="py-2 px-4 flex-row items-center justify-between border-b border-border">
                    <div className="flex items-center gap-2">
                      <Clipboard className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-xs font-medium text-muted-foreground">
                        {lineCount > 0 ? `${lineCount} mensagens detectadas` : 'Cole a conversa aqui'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" onClick={pasteFromClipboard} className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground">
                        <Clipboard className="w-3 h-3" /> Colar
                      </Button>
                      {conversation && (
                        <Button variant="ghost" size="sm" onClick={() => { setConversation(''); setResult(''); setActiveMode(null); }} className="h-7 text-xs gap-1 text-muted-foreground hover:text-destructive">
                          <Trash2 className="w-3 h-3" /> Limpar
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1 p-0">
                    <Textarea
                      value={conversation}
                      onChange={(e) => setConversation(e.target.value)}
                      placeholder={'Cole as mensagens do WhatsApp aqui...\n\nExemplo:\nJoão: Oi, tudo bem?\nVocê: Tudo sim! E aí?\nJoão: Queria falar sobre o projeto\nVocê: Pode falar!\nJoão: Precisamos entregar até sexta'}
                      className="min-h-[220px] h-full resize-none text-sm border-0 rounded-none focus-visible:ring-0 bg-transparent font-mono leading-relaxed"
                    />
                  </CardContent>
                </Card>
              </div>

              {/* Right: Result */}
              <div className="flex flex-col gap-4">
                <AnimatePresence mode="wait">
                  {result ? (
                    <motion.div
                      key="result"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex-1 flex flex-col"
                    >
                      <Card className="flex-1 flex flex-col border-border shadow-sm overflow-hidden">
                        <CardHeader className="py-2 px-4 flex-row items-center justify-between border-b border-border bg-muted/30">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-primary/10 flex items-center justify-center">
                              <Sparkles className="w-3 h-3 text-primary" />
                            </div>
                            {activeMode && (
                              <span className="text-xs font-semibold text-foreground">{modeConfig[activeMode].label}</span>
                            )}
                            {isLoading && <Loader2 className="w-3 h-3 animate-spin text-primary" />}
                          </div>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="sm" onClick={copyResult} className="h-7 text-xs gap-1">
                              <Copy className="w-3 h-3" /> Copiar
                            </Button>
                            {activeMode === 'reply' && (
                              <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={() => {
                                navigator.clipboard.writeText(result);
                                window.open('https://web.whatsapp.com', '_blank');
                                toast.success('Resposta copiada! Cole no WhatsApp.');
                              }}>
                                <Send className="w-3 h-3" /> Enviar
                              </Button>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent className="flex-1 overflow-auto p-4" ref={resultRef}>
                          <div className="prose prose-sm max-w-none text-foreground [&>p]:mb-3 [&>ul]:mb-3 [&>h1]:text-base [&>h2]:text-sm [&>h3]:text-sm">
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
                      className="flex-1 flex flex-col items-center justify-center py-12"
                    >
                      <div className="w-16 h-16 rounded-3xl bg-muted/50 flex items-center justify-center mb-4">
                        <Bot className="w-8 h-8 text-muted-foreground/50" />
                      </div>
                      <p className="text-sm font-medium text-muted-foreground mb-1">Aura está pronta</p>
                      <p className="text-xs text-muted-foreground/70 text-center max-w-xs">
                        Cole uma conversa do WhatsApp e escolha uma ação para começar
                      </p>
                      <div className="flex items-center gap-4 mt-6">
                        {(['summarize', 'advise', 'reply'] as AnalysisMode[]).map(mode => (
                          <div key={mode} className="flex items-center gap-1.5 text-muted-foreground/50">
                            {(() => { const Icon = modeConfig[mode].icon; return <Icon className="w-3.5 h-3.5" />; })()}
                            <span className="text-[10px]">{modeConfig[mode].label}</span>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </TabsContent>

          {/* EXTENSION TAB */}
          <TabsContent value="extension" className="flex-1 overflow-auto px-4 md:px-6 pb-4 mt-0">
            <div className="max-w-2xl mx-auto py-6 space-y-6">
              {/* Hero */}
              <div className="text-center space-y-3">
                <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center mx-auto shadow-xl shadow-primary/20">
                  <Chrome className="w-8 h-8 text-primary-foreground" />
                </div>
                <h2 className="text-xl font-bold text-foreground">Extensão Aura para Chrome</h2>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  Integre a Aura diretamente no WhatsApp Web. Analise conversas, gere respostas e resuma tudo sem sair do WhatsApp.
                </p>
              </div>

              {/* Features grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { icon: Bot, title: 'Análise com IA', desc: 'Resuma, aconselhe ou gere respostas automáticas', color: 'text-primary' },
                  { icon: Zap, title: 'Resposta Rápida', desc: 'Insere a resposta direto no campo de digitação', color: 'text-amber-500' },
                  { icon: Shield, title: 'Privacidade', desc: 'Seus dados ficam no seu navegador, nunca armazenamos', color: 'text-emerald-500' },
                ].map((f, i) => (
                  <Card key={i} className="border-border">
                    <CardContent className="p-4 text-center">
                      <f.icon className={`w-6 h-6 ${f.color} mx-auto mb-2`} />
                      <p className="text-sm font-semibold text-foreground">{f.title}</p>
                      <p className="text-[11px] text-muted-foreground mt-1">{f.desc}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Install steps */}
              <Card className="border-border">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Download className="w-4 h-4 text-primary" />
                    Como instalar
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {[
                    { step: '1', text: 'Clique no botão abaixo para baixar a extensão' },
                    { step: '2', text: 'Descompacte o arquivo ZIP baixado' },
                    { step: '3', text: 'Acesse chrome://extensions/ no Chrome' },
                    { step: '4', text: 'Ative o "Modo Desenvolvedor" no canto superior' },
                    { step: '5', text: 'Clique em "Carregar sem compactação" e selecione a pasta' },
                    { step: '6', text: 'Abra o WhatsApp Web — o botão ✨ aparecerá' },
                  ].map(s => (
                    <div key={s.step} className="flex items-start gap-3">
                      <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary text-xs font-bold flex items-center justify-center shrink-0">
                        {s.step}
                      </div>
                      <p className="text-sm text-foreground pt-0.5">{s.text}</p>
                    </div>
                  ))}
                  <Button
                    className="w-full mt-3 gap-2"
                    onClick={() => {
                      window.open(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/download-extension`, '_blank');
                      toast.success('Download iniciado!');
                    }}
                  >
                    <Download className="w-4 h-4" /> Baixar Extensão (.zip)
                  </Button>
                </CardContent>
              </Card>

              {/* Status indicator */}
              <Card className="border-border bg-emerald-500/5">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-foreground">Backend pronto</p>
                      <p className="text-xs text-muted-foreground">A API da Aura está configurada e operacional para a extensão</p>
                    </div>
                    <Button variant="outline" size="sm" asChild>
                      <a href="https://web.whatsapp.com" target="_blank" rel="noopener noreferrer" className="gap-1.5">
                        Testar <ArrowRight className="w-3 h-3" />
                      </a>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* HISTORY TAB */}
          <TabsContent value="history" className="flex-1 overflow-auto px-4 md:px-6 pb-4 mt-0">
            <div className="max-w-2xl mx-auto py-4 space-y-3">
              {history.length === 0 ? (
                <div className="text-center py-16">
                  <Clock className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">Nenhuma análise realizada ainda</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">Suas análises aparecerão aqui para consulta rápida</p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-foreground">{history.length} análise(s) recente(s)</p>
                    <Button variant="ghost" size="sm" onClick={() => setHistory([])} className="text-xs gap-1 text-muted-foreground">
                      <RotateCcw className="w-3 h-3" /> Limpar
                    </Button>
                  </div>
                  {history.map((item, i) => (
                    <Card key={i} className="border-border hover:shadow-md transition-shadow cursor-pointer" onClick={() => {
                      setResult(item.output);
                      setActiveMode(item.mode);
                    }}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1.5">
                              <div className={`w-6 h-6 rounded-lg ${modeConfig[item.mode].iconBg} flex items-center justify-center`}>
                                {(() => { const Icon = modeConfig[item.mode].icon; return <Icon className="w-3 h-3" />; })()}
                              </div>
                              <span className="text-xs font-semibold text-foreground">{modeConfig[item.mode].label}</span>
                              <span className="text-[10px] text-muted-foreground">
                                {item.timestamp.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground truncate">{item.input}</p>
                            <p className="text-xs text-foreground/70 mt-1 line-clamp-2">{item.output.slice(0, 150)}...</p>
                          </div>
                          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(item.output);
                            toast.success('Copiado!');
                          }}>
                            <Copy className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default WhatsAppPage;
