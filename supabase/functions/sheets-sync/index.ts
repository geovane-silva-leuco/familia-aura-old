import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
};

const GOOGLE_SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
const GOOGLE_DRIVE_API = "https://www.googleapis.com/drive/v3";

async function createSpreadsheet(accessToken: string, title: string) {
  const res = await fetch(GOOGLE_SHEETS_API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: "Saldo" } },
        { properties: { title: "Últimas Transações" } },
        { properties: { title: "Agenda Hoje" } },
        { properties: { title: "Comandos" } },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error(`Error creating spreadsheet:`, err);
    throw new Error(`Google Sheets API error: ${res.status}`);
  }
  
  const data = await res.json();
  const spreadsheetId = data.spreadsheetId;

  // Set Headers with exact requested structure
  const headers = {
    "Saldo": [["Conta", "Titular", "Saldo Atual", "Última Atualização"]],
    "Últimas Transações": [["Data", "Descrição", "Categoria", "Valor", "Conta", "Titular"]],
    "Agenda Hoje": [["Horário", "Título", "Descrição"]],
    "Comandos": [["Data/Hora", "Telefone", "Mensagem", "Status"]],
  };

  for (const [sheetName, row] of Object.entries(headers)) {
    await updateSheet(accessToken, spreadsheetId, `'${sheetName}'!A1`, row);
  }


  return data;
}


async function refreshGoogleToken(refreshToken: string): Promise<{ access_token: string; expires_in: number } | null> {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  if (!clientId || !clientSecret || !refreshToken) return null;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    console.error("Token refresh failed:", await res.text());
    return null;
  }
  return await res.json();
}

async function getGoogleAccessToken(supabaseAdmin: any, userId: string): Promise<string | null> {
  const { data: tokens } = await supabaseAdmin
    .from("google_tokens")
    .select("*")
    .eq("user_id", userId)
    .single();

  if (!tokens) return null;

  if (tokens.expires_at && new Date(tokens.expires_at) > new Date(Date.now() + 5 * 60 * 1000)) {
    return tokens.access_token;
  }

  if (!tokens.refresh_token) return null;
  const refreshed = await refreshGoogleToken(tokens.refresh_token);
  if (!refreshed) return null;

  await supabaseAdmin
    .from("google_tokens")
    .update({
      access_token: refreshed.access_token,
      expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
    })
    .eq("user_id", userId);

  return refreshed.access_token;
}

async function updateSheet(accessToken: string, spreadsheetId: string, range: string, values: any[][]) {
  const res = await fetch(`${GOOGLE_SHEETS_API}/${spreadsheetId}/values/${range}?valueInputOption=RAW`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error(`Error updating sheet ${range}:`, err);
    throw new Error(`Google Sheets API error: ${res.status}`);
  }
  return await res.json();
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json();
    const { action } = body;

    // Webhook from Google Sheets (Comandos)
    if (req.method === "POST" && action === "webhook") {
      const secret = Deno.env.get("CRON_SECRET"); // Reuse CRON_SECRET as shared secret
      const incomingSecret = req.headers.get("x-webhook-secret");
      if (!secret || incomingSecret !== secret) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
      }

      const { phoneNumber, instruction, spreadsheetId, rowIndex } = body;
      
      // 1. Strict phone number mapping
      if (!phoneNumber) {
        return new Response(JSON.stringify({ error: "Número de telefone ausente" }), { status: 400, headers: corsHeaders });
      }

      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("user_id, name")
        .eq("phone", phoneNumber)
        .single();

      if (!profile) {
        // Log unauthorized attempt
        await supabaseAdmin.from("activity_logs").insert({
          action_type: "unauthorized_command",
          entity_type: "whatsapp_zapia",
          source: "whatsapp_zapia",
          details: { instruction, phoneNumber, status: "Rejeitado: Telefone não reconhecido" }
        });
        return new Response(JSON.stringify({ error: "User not found" }), { status: 404, headers: corsHeaders });
      }


      // 2. Call multimodal-chat AI to parse intent and execute action
      const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
      const chatResp = await fetch(`${supabaseUrl}/functions/v1/multimodal-chat`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [
            { role: "system", content: "Você é um assistente financeiro. Para comandos WhatsApp/Sheets, você só pode criar lançamentos (expense/income) ou eventos (event). Não tente realizar outras ações." },
            { role: "user", content: instruction }
          ],
        }),
      });

      if (!chatResp.ok) {
        const errorText = await chatResp.text();
        console.error("AI parse error:", errorText);
        return new Response(JSON.stringify({ error: "Falha ao processar comando com IA" }), { status: 500, headers: corsHeaders });
      }

      // Read the response stream to find the :::ACTION::: block
      const reader = chatResp.body?.getReader();
      let aiResponseText = "";
      if (reader) {
        const decoder = new TextDecoder();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          aiResponseText += decoder.decode(value, { stream: true });
        }
      }

      // Parse Action
      const actionMatch = aiResponseText.match(/:::ACTION:::(.*?):::END_ACTION:::/s);
      let status = "";
      
      if (actionMatch) {
        let action;
        try {
          action = JSON.parse(actionMatch[1]);
        } catch (e) {
          status = "❌ Erro ao processar comando da IA. Por favor, seja mais específico.";
        }

        if (action && !status) {
          // Guardrail 3: Restrict actions to transactions and reminders/events
          const allowedActions = ['expense', 'income', 'event'];
          if (!allowedActions.includes(action.type)) {
            status = "⚠️ Essa ação não pode ser feita por aqui, abra o app.";
          } 
          // Guardrail 2: Ambiguity check
          else if ((action.type === 'expense' || action.type === 'income') && (!action.amount || !action.category || !action.description)) {
            status = "❓ Comando ambíguo. Por favor, informe o valor, categoria e descrição.";
          }
          else if (action.type === 'event' && (!action.title || !action.start_time)) {
            status = "❓ Comando ambíguo. Por favor, informe o título e a hora do evento.";
          }
          else {
            // Guardrail 1: High value threshold (R$ 500)
            const THRESHOLD = 500;
            const isHighValue = (action.type === 'expense' || action.type === 'income') && action.amount > THRESHOLD;
            
            // Check for confirmation in the current instruction
            const isConfirmation = instruction.toLowerCase().trim() === 'sim' || instruction.toLowerCase().includes('confirmar');

            if (isHighValue && !isConfirmation) {
              status = `⚠️ Valor alto (R$${action.amount}). Responda "Sim" para confirmar este lançamento.`;
            } else {
              // Execute the action
              if (action.type === 'expense' || action.type === 'income') {
                const { amount, category, description, account_name } = action;
                
                // Find account
                const { data: acc } = await supabaseAdmin
                  .from("accounts")
                  .select("id")
                  .eq("user_id", profile.user_id)
                  .ilike("name", account_name || 'Carteira')
                  .maybeSingle();
                  
                const accountId = acc?.id;
                if (!accountId) {
                  status = `❌ Conta não encontrada: ${account_name || 'Carteira'}`;
                } else {
                  const { error: txErr } = await supabaseAdmin.from("transactions").insert({
                    user_id: profile.user_id,
                    account_id: accountId,
                    amount: amount,
                    type: action.type,
                    category: category,
                    description: description,
                    source: 'whatsapp_zapia'
                  });
                  
                  if (txErr) status = `❌ Erro ao salvar: ${txErr.message}`;
                  else status = `✅ Registrado: R$${amount} (${category}) - ${description}`;
                }
              } else if (action.type === 'event') {
                const { title, start_time, description: eventDesc } = action;
                const { error: evErr } = await supabaseAdmin.from("events").insert({
                  user_id: profile.user_id,
                  title,
                  start_time,
                  description: eventDesc
                });
                if (evErr) status = `❌ Erro na agenda: ${evErr.message}`;
                else status = `✅ Evento criado: ${title}`;
              }
            }
          }
        }
      } else {
        status = "❓ Comando não compreendido pela Aura. Tente algo como 'gastei 50 no mercado'.";
      }



      // Log activity
      await supabaseAdmin.from("activity_logs").insert({
        user_id: profile.user_id,
        action_type: "command_received",
        entity_type: "whatsapp_zapia",
        source: "whatsapp_zapia",
        details: { instruction, status }
      });

      // Update the "Status" column in Google Sheets
      const accessToken = await getGoogleAccessToken(supabaseAdmin, profile.user_id);
      if (accessToken) {
        await updateSheet(accessToken, spreadsheetId, `'Comandos'!D${rowIndex}`, [[status]]);
      }

      return new Response(JSON.stringify({ success: true, status }), { headers: corsHeaders });
    }

    // Action to setup/create the mirror spreadsheet
    if (action === "setup") {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) throw new Error("Unauthorized");
      
      const supabase = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } }
      });
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Unauthorized");

      const accessToken = await getGoogleAccessToken(supabaseAdmin, user.id);
      if (!accessToken) throw new Error("Google account not connected or scope missing");

      // Check if user already has a spreadsheet recorded
      const { data: profile } = await supabaseAdmin.from("profiles").select("whatsapp_mirror_spreadsheet_id").eq("id", user.id).single();
      
      if (profile?.whatsapp_mirror_spreadsheet_id) {
        return new Response(JSON.stringify({ 
          success: true, 
          spreadsheetId: profile.whatsapp_mirror_spreadsheet_id,
          url: `https://docs.google.com/spreadsheets/d/${profile.whatsapp_mirror_spreadsheet_id}/edit`
        }), { headers: corsHeaders });
      }

      const sheet = await createSpreadsheet(accessToken, "Familia Aura - Espelho WhatsApp");
      
      // Save ID to profile
      await supabaseAdmin.from("profiles").update({
        whatsapp_mirror_spreadsheet_id: sheet.spreadsheetId
      }).eq("id", user.id);

      return new Response(JSON.stringify({ 
        success: true, 
        spreadsheetId: sheet.spreadsheetId,
        url: sheet.spreadsheetUrl
      }), { headers: corsHeaders });
    }

    // Manual or Scheduled Sync

    if (action === "sync") {
      const authHeader = req.headers.get("Authorization");
      let userId: string;

      if (authHeader) {
        const supabase = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
          global: { headers: { Authorization: authHeader } }
        });
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error("Unauthorized");
        userId = user.id;
      } else {
        // Cron call? Check x-cron-secret
        const secret = Deno.env.get("CRON_SECRET");
        if (req.headers.get("x-cron-secret") !== secret) throw new Error("Unauthorized");
        userId = body.userId; // Must provide userId for cron
      }

      const accessToken = await getGoogleAccessToken(supabaseAdmin, userId);
      if (!accessToken) throw new Error("Google account not connected");

      const { spreadsheetId } = body;
      if (!spreadsheetId) throw new Error("spreadsheetId required");

      // Fetch Data
      const { data: profile } = await supabaseAdmin.from("profiles").select("name").eq("id", userId).single();

      const { data: accounts } = await supabaseAdmin.from("accounts").select("name, type, balance").eq("user_id", userId);
      const { data: transactions } = await supabaseAdmin
        .from("transactions")
        .select("created_at, description, amount, type, category")
        .eq("user_id", userId)
        .eq("is_private", false)
        .order("created_at", { ascending: false })
        .limit(20);

      const today = new Date().toISOString().split('T')[0];
      const { data: events } = await supabaseAdmin
        .from("events")
        .select("title, start_time, location")
        .eq("user_id", userId)
        .gte("start_time", today)
        .lte("start_time", today + 'T23:59:59')
        .order("start_time", { ascending: true });

      // Update "Saldo" tab
      const saldoValues = [["Conta", "Titular", "Saldo Atual", "Última Atualização"], ...(accounts || []).map(a => [a.name, profile?.name || "Titular", a.balance, new Date().toLocaleString()])];
      await updateSheet(accessToken, spreadsheetId, "'Saldo'!A1", saldoValues);


      // Update "Últimas Transações" tab
      const txValues = [["Data", "Descrição", "Categoria", "Valor", "Conta", "Titular"], ...(transactions || []).map(t => [t.created_at, t.description, t.category, t.amount, "Carteira", profile?.name || "Titular"])];
      await updateSheet(accessToken, spreadsheetId, "'Últimas Transações'!A1", txValues);


      // Update "Agenda Hoje" tab
      const agendaValues = [["Horário", "Título", "Descrição"], ...(events || []).map(e => [new Date(e.start_time).toLocaleTimeString(), e.title, e.location || ""])];
      await updateSheet(accessToken, spreadsheetId, "'Agenda Hoje'!A1", agendaValues);


      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), { status: 400, headers: corsHeaders });
  } catch (error) {
    console.error("sheets-sync error:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: corsHeaders });
  }
});
