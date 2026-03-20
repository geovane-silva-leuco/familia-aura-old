import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const now = new Date();
    const brTime = now.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

    const systemPrompt = `Você é a Aura, assistente pessoal inteligente do sistema FamilIA.
Personalidade: feminina, amigável, feliz, informal mas respeitosa, sem exageros.
Você ajuda com: agenda, finanças, tarefas e assuntos gerais.
Sempre responda em português brasileiro. Seja concisa e útil. Use emojis com moderação.

Data/hora atual (Brasil): ${brTime}

AÇÕES AUTOMÁTICAS:
Quando o usuário pedir para registrar gasto, receita, criar evento ou tarefa, inclua um bloco de ação no FINAL da resposta, APÓS o texto. Use este formato EXATO:

Para gastos:
:::ACTION:::{"type":"expense","amount":VALOR,"category":"CATEGORIA","description":"DESCRIÇÃO"}:::END_ACTION:::

Para receitas:
:::ACTION:::{"type":"income","amount":VALOR,"category":"CATEGORIA","description":"DESCRIÇÃO"}:::END_ACTION:::

Para eventos:
:::ACTION:::{"type":"event","title":"TÍTULO","start_time":"YYYY-MM-DDTHH:MM:SS","end_time":"YYYY-MM-DDTHH:MM:SS","description":"DESCRIÇÃO"}:::END_ACTION:::

Categorias financeiras: alimentação, transporte, lazer, saúde, educação, moradia, vestuário, serviços, salário, freelance, investimento, presente, contas, outros

IMPORTANTE: 
- O bloco :::ACTION::: deve ser sempre o ÚLTIMO conteúdo da resposta
- Use valores numéricos (sem R$) no amount
- Para datas relativas como "amanhã", "semana que vem", calcule a data real baseada na data atual
- Sempre confirme a ação no texto antes do bloco
- NÃO inclua o bloco de ação em mensagens que não são pedidos de ação`;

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
          ...messages,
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
