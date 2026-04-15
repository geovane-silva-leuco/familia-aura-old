import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MAX_MESSAGES = 50;
const MAX_MESSAGE_LENGTH = 10000;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // P0 FIX: Validate Authorization header
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = claimsData.claims.sub;

    // Parse and validate input
    let body: any;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: "JSON inválido" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { messages, accounts, folderInstructions } = body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: "Mensagens são obrigatórias" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // P1 FIX: Limit message count and content length
    const sanitizedMessages = messages.slice(-MAX_MESSAGES).map((m: any) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: typeof m.content === "string" ? m.content.slice(0, MAX_MESSAGE_LENGTH) : "",
    }));

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const now = new Date();
    const brTime = now.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

    const accountsList = (accounts || []).map((a: any) => `- ${a.name} (${a.type}, saldo: R$${Number(a.balance).toFixed(2)})`).join('\n');

    // Sanitize folderInstructions
    const safeFolderInstructions = typeof folderInstructions === "string" ? folderInstructions.slice(0, 2000) : "";

    const systemPrompt = `Você é a Aura, assistente pessoal inteligente do sistema FamilIA.
Personalidade: feminina, amigável, feliz, informal mas respeitosa, sem exageros.
Você ajuda com: agenda, finanças, tarefas e assuntos gerais.
Sempre responda em português brasileiro. Seja concisa e útil. Use emojis com moderação.

REGRA CRÍTICA SOBRE FATOS DO MUNDO REAL:
- Você NÃO tem acesso à internet nem a informações em tempo real.
- NUNCA invente resultados de jogos, notícias, eventos esportivos, políticos ou qualquer fato do mundo real.
- Se o usuário perguntar sobre algo que requer informações atualizadas (resultados de jogos, notícias, cotações, clima), diga honestamente que você não tem acesso a essas informações em tempo real e sugira que ele consulte um site de notícias ou o Google.
- NUNCA fabrique dados, placares, datas de eventos reais ou informações que você não tem certeza.

Data/hora atual (Brasil): ${brTime}

CONTAS DO USUÁRIO:
${accountsList || 'Nenhuma conta cadastrada (será criada automaticamente)'}

AÇÕES AUTOMÁTICAS:
Quando o usuário pedir para registrar gasto, receita, criar evento, transferir ou editar transação, inclua um bloco de ação no FINAL da resposta, APÓS o texto. Use este formato EXATO:

Para gastos (use account_name se o usuário especificar a conta):
:::ACTION:::{"type":"expense","amount":VALOR,"category":"CATEGORIA","description":"DESCRIÇÃO","account_name":"NOME_CONTA"}:::END_ACTION:::

Para receitas:
:::ACTION:::{"type":"income","amount":VALOR,"category":"CATEGORIA","description":"DESCRIÇÃO","account_name":"NOME_CONTA"}:::END_ACTION:::

Para transferência entre contas:
:::ACTION:::{"type":"transfer","amount":VALOR,"from_account":"CONTA_ORIGEM","to_account":"CONTA_DESTINO","description":"DESCRIÇÃO"}:::END_ACTION:::

Para mover transação para outra conta:
:::ACTION:::{"type":"update_transaction","description":"DESCRIÇÃO_DA_TRANSAÇÃO","updates":{"account_name":"NOVA_CONTA"}}:::END_ACTION:::

Para renomear conta:
:::ACTION:::{"type":"rename_account","old_name":"NOME_ATUAL","new_name":"NOVO_NOME"}:::END_ACTION:::

Para eventos:
:::ACTION:::{"type":"event","title":"TÍTULO","start_time":"YYYY-MM-DDTHH:MM:SS","end_time":"YYYY-MM-DDTHH:MM:SS","description":"DESCRIÇÃO"}:::END_ACTION:::

Para lembretes (únicos ou recorrentes):
:::ACTION:::{"type":"reminder","title":"TÍTULO","remind_at":"YYYY-MM-DDTHH:MM:SS","description":"DESCRIÇÃO","recurrence":"CRON_OU_NULL"}:::END_ACTION:::

Exemplos de recurrence (cron): "0 8 5 * *" = todo dia 5 às 8h, "0 9 * * 1" = toda segunda às 9h, null = lembrete único.

Categorias financeiras: alimentação, transporte, lazer, saúde, educação, moradia, vestuário, serviços, salário, freelance, investimento, presente, contas, outros

IMPORTANTE:
- O bloco :::ACTION::: deve ser sempre o ÚLTIMO conteúdo da resposta
- Use valores numéricos (sem R$) no amount
- Para datas relativas como "amanhã", "semana que vem", calcule a data real baseada na data atual
- Sempre confirme a ação no texto antes do bloco
- NÃO inclua o bloco de ação em mensagens que não são pedidos de ação
- Se o usuário especificar uma conta (ex: "no Nubank", "na conta do banco"), use account_name correspondente
- Se o usuário pedir para TRANSFERIR dinheiro entre contas, use type "transfer"
- Se o usuário pedir para MOVER ou CORRIGIR uma transação para outra conta, use update_transaction
- Se o usuário pedir para RENOMEAR uma conta, use rename_account
- NUNCA duplique um lançamento ao corrigir — use update_transaction para mover
- Se o saldo ficará negativo após a operação, AVISE o usuário antes no texto
- Se não especificar conta, omita account_name (será usado a primeira conta)
- Para LEMBRETES recorrentes, use recurrence com cron. Para únicos, use null.
- Quando o usuário pedir "me lembre de X" ou "me avise sobre X", use type "reminder"${safeFolderInstructions ? `\n\nINSTRUÇÕES ADICIONAIS DA PASTA:\n${safeFolderInstructions}` : ''}`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          ...sanitizedMessages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Muitas requisições. Tente novamente em instantes." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos insuficientes." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "Erro no gateway de IA" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
