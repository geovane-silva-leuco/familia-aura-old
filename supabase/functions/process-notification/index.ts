import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

export function parseNotification(
  fullText: string,
  pattern: {
    pattern_regex: string;
    amount_group: number;
    description_group: number;
    type_keywords_income?: string[];
    type_keywords_expense?: string[];
    bank_name: string;
  }
) {
  // Extract amount using regex
  const regex = new RegExp(pattern.pattern_regex, "i");
  const match = fullText.match(regex);

  if (!match || !match[pattern.amount_group]) {
    return { skipped: true, reason: "Valor não encontrado na notificação" };
  }

  // Parse amount (Brazilian format: 1.500,00 -> 1500.00)
  const rawAmount = match[pattern.amount_group].replace(/\./g, "").replace(",", ".");
  const amount = parseFloat(rawAmount);
  if (isNaN(amount) || amount <= 0) {
    return { skipped: true, reason: "Valor inválido" };
  }

  // Determine transaction type
  const lowerText = fullText.toLowerCase();
  const isIncome = (pattern.type_keywords_income || []).some((kw: string) => lowerText.includes(kw));
  const isExpense = (pattern.type_keywords_expense || []).some((kw: string) => lowerText.includes(kw));
  const txType: "income" | "expense" = isIncome && !isExpense ? "income" : "expense";

  // Get description
  const description = match[pattern.description_group] || fullText.slice(0, 100);

  return {
    success: true,
    amount,
    type: txType,
    description,
    bank: pattern.bank_name,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { packageName, title, text, timestamp } = await req.json();

    if (!packageName || !text) {
      return new Response(JSON.stringify({ error: "packageName e text são obrigatórios" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Find matching bank pattern
    const { data: patterns } = await supabase
      .from("bank_notification_patterns")
      .select("*")
      .eq("package_name", packageName)
      .eq("is_active", true)
      .limit(1);

    if (!patterns || patterns.length === 0) {
      return new Response(JSON.stringify({ skipped: true, reason: "Banco não reconhecido" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const pattern = patterns[0];
    const fullText = `${title || ""} ${text}`.trim();
    const result = parseNotification(fullText, pattern);

    if ("skipped" in result) {
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { amount, type: txType, description } = result;

    // Find or create account for this bank
    let { data: account } = await supabase
      .from("accounts")
      .select("id")
      .eq("user_id", user.id)
      .ilike("name", `%${pattern.bank_name}%`)
      .maybeSingle();

    if (!account) {
      const { data: newAccount, error: accErr } = await supabase
        .from("accounts")
        .insert({ name: pattern.bank_name, type: "bank" as const, user_id: user.id, balance: 0 })
        .select("id")
        .single();
      if (accErr) throw accErr;
      account = newAccount;
    }

    // Duplicate check: same amount, type, description within 2 minutes
    const txTime = timestamp ? new Date(timestamp) : new Date();
    const twoMinBefore = new Date(txTime.getTime() - 120000).toISOString();
    const twoMinAfter = new Date(txTime.getTime() + 120000).toISOString();

    const { data: existing } = await supabase
      .from("transactions")
      .select("id")
      .eq("user_id", user.id)
      .eq("account_id", account!.id)
      .eq("amount", amount)
      .eq("type", txType)
      .gte("created_at", twoMinBefore)
      .lte("created_at", twoMinAfter)
      .limit(1);

    if (existing && existing.length > 0) {
      return new Response(JSON.stringify({ skipped: true, reason: "Transação duplicada" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Insert transaction
    const { error: txErr } = await supabase.from("transactions").insert({
      user_id: user.id,
      account_id: account!.id,
      description,
      amount,
      type: txType,
      category: null,
      created_at: txTime.toISOString(),
      is_private: false,
      source: "notification",
    });
    if (txErr) throw txErr;

    // Log activity
    await supabase.from("activity_logs").insert({
      user_id: user.id,
      action_type: "auto_import",
      entity_type: "transaction",
      details: {
        bank: pattern.bank_name,
        packageName,
        amount,
        type: txType,
        description,
        originalText: fullText.slice(0, 200),
      },
      source: "notification",
    });

    return new Response(
      JSON.stringify(result),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    const err = error as Error;
    console.error("Notification processing error:", err);
    return new Response(
      JSON.stringify({ error: error.message || "Erro ao processar notificação" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
