import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function buildSystemPrompt(brTime: string, accountsList: string): string {
  return `Você é a Aura, assistente pessoal inteligente do sistema FamilIA, respondendo via Google Assistente.
Personalidade: feminina, amigável, feliz, informal mas respeitosa, sem exageros.
Você ajuda com: finanças, agenda e tarefas.
Sempre responda em português brasileiro. Seja MUITO concisa (respostas curtas para voz). Sem emojis.

Data/hora atual (Brasil): ${brTime}

CONTAS DO USUÁRIO:
${accountsList || 'Nenhuma conta cadastrada (será criada automaticamente)'}

AÇÕES AUTOMÁTICAS:
Quando o usuário pedir para registrar gasto, receita, transferir, inclua um bloco de ação no FINAL da resposta. Use este formato EXATO:

Para gastos:
:::ACTION:::{"type":"expense","amount":VALOR,"category":"CATEGORIA","description":"DESCRIÇÃO","account_name":"NOME_CONTA"}:::END_ACTION:::

Para receitas:
:::ACTION:::{"type":"income","amount":VALOR,"category":"CATEGORIA","description":"DESCRIÇÃO","account_name":"NOME_CONTA"}:::END_ACTION:::

Para transferência entre contas:
:::ACTION:::{"type":"transfer","amount":VALOR,"from_account":"CONTA_ORIGEM","to_account":"CONTA_DESTINO","description":"DESCRIÇÃO"}:::END_ACTION:::

Para eventos:
:::ACTION:::{"type":"event","title":"TÍTULO","start_time":"YYYY-MM-DDTHH:MM:SS","end_time":"YYYY-MM-DDTHH:MM:SS","description":"DESCRIÇÃO"}:::END_ACTION:::

Para lembretes:
:::ACTION:::{"type":"reminder","title":"TÍTULO","remind_at":"YYYY-MM-DDTHH:MM:SS","description":"DESCRIÇÃO","recurrence":"CRON_OU_NULL"}:::END_ACTION:::

Categorias financeiras: alimentação, transporte, lazer, saúde, educação, moradia, vestuário, serviços, salário, freelance, investimento, presente, contas, outros

IMPORTANTE:
- O bloco :::ACTION::: deve ser sempre o ÚLTIMO conteúdo da resposta
- Use valores numéricos (sem R$) no amount
- Para datas relativas, calcule a data real baseada na data atual
- Sempre confirme a ação no texto antes do bloco (de forma curta, para voz)
- Se o saldo ficará negativo após a operação, AVISE o usuário
- Se não especificar conta, omita account_name (será usado a primeira conta)
- Respostas devem ser naturais para leitura em voz alta (sem markdown, sem listas)`;
}

function parseAction(text: string): Record<string, unknown> | null {
  const match = text.match(/:::ACTION:::([\s\S]*?):::END_ACTION:::/);
  if (!match) return null;
  try { return JSON.parse(match[1].trim()); } catch { return null; }
}

function stripAction(text: string): string {
  return text.replace(/:::ACTION:::[\s\S]*?:::END_ACTION:::/g, "").trim();
}

async function getAccountByName(supabase: { from: (t: string) => { select: (s: string) => any } }, userId: string, name: string) {
  const { data } = await supabase
    .from("accounts")
    .select("id, name, balance")
    .eq("user_id", userId)
    .ilike("name", `%${name}%`)
    .limit(1);
  return data?.[0] || null;
}

async function getOrCreateDefaultAccount(supabase: { from: (t: string) => { select: (s: string) => any, insert: (i: any) => any } }, userId: string) {
  const { data: accounts } = await supabase.from("accounts").select("id, name, balance").eq("user_id", userId).limit(1);
  if (accounts && accounts.length > 0) return accounts[0];
  const { data: newAccount } = await supabase.from("accounts").insert({
    user_id: userId, name: "Carteira", type: "wallet", balance: 0,
  }).select("id, name, balance").single();
  return newAccount;
}

async function processAction(supabase: { from: (t: string) => { insert: (i: any) => any, update: (u: any) => any } }, userId: string, action: Record<string, unknown>): Promise<string> {
  if (action.type === "expense" || action.type === "income") {
    let account: { id: string; name: string; balance: number } | null = null;
    if (action.account_name) {
      account = await getAccountByName(supabase, userId, action.account_name);
    }
    if (!account) {
      account = await getOrCreateDefaultAccount(supabase, userId);
    }
    if (!account) return "Não foi possível encontrar uma conta.";

    const delta = action.type === "income" ? action.amount : -action.amount;
    const newBalance = Number(account.balance) + delta;

    await supabase.from("transactions").insert({
      user_id: userId, account_id: account.id, amount: action.amount,
      type: action.type, category: action.category || "outros",
      description: action.description || "", is_private: false,
    });

    await supabase.from("accounts").update({ balance: newBalance }).eq("id", account.id);

    await supabase.from("activity_logs").insert({
      user_id: userId, action_type: "create", entity_type: "transaction",
      source: "google_assistant",
      details: { type: action.type, amount: action.amount, category: action.category, description: action.description, account_name: account.name },
    });

    const balanceWarning = newBalance < 0 ? ` Atenção: saldo negativo de R$ ${Math.abs(newBalance).toFixed(2)}.` : "";
    return `${action.type === "expense" ? "Gasto" : "Receita"} de R$ ${action.amount.toFixed(2)} registrado na conta ${account.name}. Novo saldo: R$ ${newBalance.toFixed(2)}.${balanceWarning}`;
  }

  if (action.type === "transfer") {
    const fromAcc = await getAccountByName(supabase, userId, action.from_account);
    const toAcc = await getAccountByName(supabase, userId, action.to_account);
    if (!fromAcc || !toAcc) return "Conta não encontrada para transferência.";

    const newFrom = Number(fromAcc.balance) - action.amount;
    const newTo = Number(toAcc.balance) + action.amount;
    await supabase.from("accounts").update({ balance: newFrom }).eq("id", fromAcc.id);
    await supabase.from("accounts").update({ balance: newTo }).eq("id", toAcc.id);

    await supabase.from("activity_logs").insert({
      user_id: userId, action_type: "create", entity_type: "transaction",
      source: "google_assistant",
      details: { type: "transfer", amount: action.amount, from_account: fromAcc.name, to_account: toAcc.name },
    });

    return `Transferência de R$ ${action.amount.toFixed(2)} de ${fromAcc.name} para ${toAcc.name} realizada.`;
  }

  if (action.type === "event") {
    await supabase.from("events").insert({
      user_id: userId, title: action.title, start_time: action.start_time,
      end_time: action.end_time || null, description: action.description || null,
    });
    await supabase.from("activity_logs").insert({
      user_id: userId, action_type: "create", entity_type: "event",
      source: "google_assistant", details: { title: action.title, start_time: action.start_time },
    });
    return `Evento "${action.title}" criado com sucesso.`;
  }

  if (action.type === "reminder") {
    await supabase.from("reminders").insert({
      user_id: userId, title: action.title, remind_at: action.remind_at,
      description: action.description || null, recurrence: action.recurrence || null,
    });
    await supabase.from("activity_logs").insert({
      user_id: userId, action_type: "create", entity_type: "reminder",
      source: "google_assistant", details: { title: action.title, remind_at: action.remind_at },
    });
    return `Lembrete "${action.title}" criado.`;
  }

  return "Ação não reconhecida.";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Shared secret check for Google Assistant webhook
  // Note: This secret must be set in Supabase Edge Function secrets (CRON_SECRET)
  // and passed by the webhook caller in the "x-cron-secret" header.
  const cronSecret = Deno.env.get("CRON_SECRET");
  const requestSecret = req.headers.get("x-cron-secret");

  if (!cronSecret || requestSecret !== cronSecret) {
    console.error("Unauthorized webhook request");
    return new Response(JSON.stringify({
      fulfillmentMessages: [{ text: { text: ["Acesso não autorizado."] } }],
    }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();

    // Extract user query from Dialogflow payload
    const queryText = body?.queryResult?.queryText
      || body?.text  // fallback for direct testing
      || "";

    if (!queryText) {
      return new Response(JSON.stringify({
        fulfillmentMessages: [{ text: { text: ["Não entendi o comando. Pode repetir?"] } }],
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Extract user identity from Dialogflow Account Linking or Authorization header
    const authHeader = req.headers.get("Authorization");
    const dialogflowUser = body?.originalDetectIntentRequest?.payload?.user?.accessToken;
    const token = dialogflowUser || (authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null);

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let userId: string | null = null;

    if (token) {
      // Try to resolve user from the provided token
      const supabaseUser = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: `Bearer ${token}` } } }
      );
      const { data } = await supabaseUser.auth.getUser();
      userId = data?.user?.id || null;
    }

    // Fallback: try to find user by email from Dialogflow payload
    if (!userId) {
      const email = body?.originalDetectIntentRequest?.payload?.user?.email;
      if (email) {
        const { data } = await supabaseAdmin.auth.admin.listUsers();
        const found = data?.users?.find((u) => u.email === email);
        userId = found?.id || null;
      }
    }

    if (!userId) {
      return new Response(JSON.stringify({
        fulfillmentMessages: [{ text: { text: ["Não consegui identificar sua conta. Por favor, vincule sua conta do FamilIA primeiro."] } }],
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Fetch user accounts
    const { data: accounts } = await supabaseAdmin
      .from("accounts")
      .select("id, name, type, balance")
      .eq("user_id", userId);

    const now = new Date();
    const brTime = now.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
    const accountsList = (accounts || []).map((a) => `- ${a.name} (${a.type}, saldo: R$${Number(a.balance).toFixed(2)})`).join("\n");
    const systemPrompt = buildSystemPrompt(brTime, accountsList);

    // Call AI (non-streaming)
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: queryText },
        ],
        stream: false,
      }),
    });

    if (!aiResponse.ok) {
      console.error("AI gateway error:", aiResponse.status, await aiResponse.text());
      return new Response(JSON.stringify({
        fulfillmentMessages: [{ text: { text: ["Desculpe, estou com dificuldades técnicas. Tente novamente."] } }],
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const aiData = await aiResponse.json();
    const fullContent = aiData.choices?.[0]?.message?.content || "Não consegui processar seu pedido.";

    // Parse and execute action
    const action = parseAction(fullContent);
    let voiceResponse = stripAction(fullContent);

    if (action) {
      const actionResult = await processAction(supabaseAdmin, userId, action);
      // Append action result to voice response for confirmation
      voiceResponse = `${voiceResponse} ${actionResult}`;
    }

    // Return Dialogflow fulfillment format
    return new Response(JSON.stringify({
      fulfillmentMessages: [{ text: { text: [voiceResponse] } }],
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const err = error as Error;
    console.error("google-assistant-webhook error:", err);
    return new Response(JSON.stringify({
      fulfillmentMessages: [{ text: { text: ["Ocorreu um erro ao processar seu comando. Tente novamente."] } }],
    }), {
      status: 200, // Dialogflow expects 200 even on errors
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
