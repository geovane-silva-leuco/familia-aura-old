import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Category inference from description
function inferCategory(description: string): string | null {
  const d = description.toLowerCase();
  const rules: [string[], string][] = [
    [["uber", "99", "taxi", "cabify", "lyft"], "transporte"],
    [["ifood", "rappi", "restaurante", "lanche", "pizza", "burger", "mcdonald", "subway", "starbucks", "café", "padaria", "supermercado", "mercado", "carrefour", "extra", "pão de açúcar", "atacadão", "assai"], "alimentação"],
    [["netflix", "spotify", "disney", "hbo", "amazon prime", "youtube", "apple music", "deezer", "globoplay"], "streaming"],
    [["farmácia", "drogaria", "droga", "saúde", "hospital", "clínica", "médico", "dentista", "laboratório"], "saúde"],
    [["posto", "combustível", "gasolina", "etanol", "diesel", "shell", "ipiranga", "br distribuidora"], "combustível"],
    [["luz", "energia", "cpfl", "enel", "eletropaulo", "cemig", "água", "saneamento", "sabesp", "gás", "telefone", "internet", "claro", "vivo", "tim", "oi"], "utilidades"],
    [["escola", "faculdade", "curso", "udemy", "alura", "mensalidade"], "educação"],
    [["aluguel", "condomínio", "iptu", "imóvel"], "moradia"],
    [["pix", "transferência", "ted", "doc"], "transferência"],
    [["salário", "pagamento", "remuneração", "bonificação", "bônus", "férias", "13"], "salário"],
  ];
  for (const [keywords, category] of rules) {
    if (keywords.some((k) => d.includes(k))) return category;
  }
  return null;
}

// Parse CSV content
function parseCSV(text: string): Array<Record<string, string>> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  
  // Try common delimiters
  const delimiter = lines[0].includes(";") ? ";" : ",";
  const headers = lines[0].split(delimiter).map((h) => h.trim().replace(/"/g, "").toLowerCase());
  
  return lines.slice(1).map((line) => {
    const values = line.split(delimiter).map((v) => v.trim().replace(/"/g, ""));
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = values[i] || ""; });
    return row;
  });
}

// Normalize transaction data from different bank formats
function normalizeTransactions(rows: Array<Record<string, string>>): Array<{
  date: string;
  description: string;
  amount: number;
  type: "income" | "expense";
}> {
  return rows
    .map((row) => {
      // Find date field
      const dateKey = Object.keys(row).find((k) =>
        /data|date|dt|dia/.test(k)
      );
      // Find description field
      const descKey = Object.keys(row).find((k) =>
        /descri|historico|hist|memo|detalhe|lancamento|título/.test(k)
      );
      // Find amount field
      const amountKey = Object.keys(row).find((k) =>
        /valor|amount|value|quantia|montante/.test(k)
      );

      if (!dateKey || !amountKey) return null;

      let rawAmount = row[amountKey].replace(/[R$\s]/g, "").trim();
      let amount: number;
      
      if (rawAmount.includes(",")) {
        // Brazilian format: "1.500,00" or "37,00" → dots are thousands, comma is decimal
        rawAmount = rawAmount.replace(/\./g, "").replace(",", ".");
        amount = parseFloat(rawAmount);
      } else {
        // Already international format: "1500.00" or "37.00" → dot is decimal
        amount = parseFloat(rawAmount);
      }
      if (isNaN(amount)) return null;

      // Parse date (try dd/mm/yyyy, yyyy-mm-dd)
      let dateStr = row[dateKey];
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
        const [d, m, y] = dateStr.split("/");
        dateStr = `${y}-${m}-${d}`;
      }

      // Detect returned/reversed transactions
      const desc = (row[descKey || ""] || "").toLowerCase();
      const isReturn = /devolv|estorn|devolu/.test(desc);

      // Determine type: if amount is positive or transaction is a return, it's income
      let txType: "income" | "expense";
      if (isReturn) {
        txType = "income"; // Returns are always income regardless of sign
      } else {
        txType = amount >= 0 ? "income" : "expense";
      }

      return {
        date: dateStr,
        description: row[descKey || ""] || "Sem descrição",
        amount: Math.abs(amount),
        type: txType,
      };
    })
    .filter(Boolean) as any;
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

    const body = await req.json();
    const { fileContent, fileName, accountName, isPdf } = body;

    if (!fileContent) {
      return new Response(JSON.stringify({ error: "Conteúdo do arquivo não fornecido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let csvContent: string;

    if (isPdf) {
      const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
      if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY não configurada");

      const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            {
              role: "system",
              content: `You are a bank statement OCR parser for Brazilian bank statements. Extract ALL transactions and return ONLY a CSV with semicolon delimiter.

HEADERS (exactly):
data;descricao;valor

CRITICAL RULES FOR VALOR:
- Use DOT as decimal separator. NEVER omit decimals.
- Brazilian statements use COMMA as decimal separator (e.g. "37,00" means thirty-seven reais = 37.00, NOT 3700)
- "1.500,00" means one thousand five hundred = 1500.00
- "3.000,00" means three thousand = 3000.00
- Negative for debits/expenses (Pix Enviado, Compra, Pagamento, Transferência enviada)
- Positive for credits/income (Pix Recebido, Transferência recebida, Salário, Crédito, Depósito)
- IMPORTANT: "Pix-Envio devolvido" or "devolvido" or "devolução" or "estorno" means money RETURNED to the account = POSITIVE value
- "BB Rende Fácil" when it's a credit/application return = check context (debit if investing, credit if redeeming)
- Examples: -37.00, 1500.00, -1376.20, 3000.00, 147.00 (devolvido)
- NEVER multiply values by 100. The values in the statement are already in reais.
- Ignore "Saldo do dia" or balance lines - only extract actual transactions.

OTHER RULES:
- data: dd/mm/yyyy format
- descricao: transaction description exactly as shown
- No currency symbols (R$), no quotes, no extra columns
- Return ONLY the CSV, no explanation, no markdown`
            },
            {
              role: "user",
              content: [
                {
                  type: "image_url",
                  image_url: { url: `data:application/pdf;base64,${fileContent}` }
                },
                { type: "text", text: "Extract all transactions from this bank statement as CSV." }
              ]
            }
          ],
        }),
      });

      if (!aiResp.ok) {
        const errText = await aiResp.text();
        console.error("Gemini PDF error:", aiResp.status, errText);
        throw new Error("Erro ao processar PDF com IA");
      }

      const aiData = await aiResp.json();
      csvContent = (aiData.choices?.[0]?.message?.content || "").replace(/```csv\n?/g, "").replace(/```\n?/g, "").trim();

      if (!csvContent || csvContent.split("\n").length < 2) {
        return new Response(JSON.stringify({ error: "Não foi possível extrair transações do PDF." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    } else {
      csvContent = fileContent;
    }

    // Parse CSV/TSV content
    const rows = parseCSV(csvContent);
    if (rows.length === 0) {
      return new Response(JSON.stringify({ error: "Não foi possível ler o extrato. Verifique o formato." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const transactions = normalizeTransactions(rows);
    if (transactions.length === 0) {
      return new Response(JSON.stringify({ error: "Nenhuma transação encontrada no arquivo." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Determine account name from file or parameter
    const bankName = accountName || fileName?.replace(/\.[^.]+$/, "") || "Banco importado";

    // Find or create the account
    let { data: account } = await supabase
      .from("accounts")
      .select("id")
      .eq("user_id", user.id)
      .ilike("name", `%${bankName}%`)
      .maybeSingle();

    if (!account) {
      const { data: newAccount, error: accErr } = await supabase
        .from("accounts")
        .insert({ name: bankName, type: "bank", user_id: user.id })
        .select("id")
        .single();
      if (accErr) throw accErr;
      account = newAccount;
    }

    // Get existing transactions to avoid duplicates
    const { data: existingTx = [] } = await supabase
      .from("transactions")
      .select("description, amount, created_at, type")
      .eq("user_id", user.id)
      .eq("account_id", account!.id);

    const existingSet = new Set(
      (existingTx || []).map((t: any) => `${t.description}|${t.amount}|${t.type}|${t.created_at?.slice(0, 10)}`)
    );

    // Filter new transactions
    const newTxs = transactions.filter((tx) => {
      const key = `${tx.description}|${tx.amount}|${tx.type}|${tx.date}`;
      return !existingSet.has(key);
    });

    // Insert new transactions
    let inserted = 0;
    let categorized = 0;
    let uncategorized = 0;

    if (newTxs.length > 0) {
      const toInsert = newTxs.map((tx) => {
        const category = inferCategory(tx.description);
        if (category) categorized++;
        else uncategorized++;
        return {
          user_id: user.id,
          account_id: account!.id,
          description: tx.description,
          amount: tx.amount,
          type: tx.type,
          category,
          created_at: tx.date ? new Date(tx.date).toISOString() : new Date().toISOString(),
          is_private: false,
          source: 'import',
        };
      });

      // Insert in batches of 50
      for (let i = 0; i < toInsert.length; i += 50) {
        const batch = toInsert.slice(i, i + 50);
        const { error } = await supabase.from("transactions").insert(batch);
        if (error) throw error;
        inserted += batch.length;
      }
    }

    // Recalculate account balance from all transactions
    await supabase.rpc("recalculate_account_balance", { _account_id: account!.id });

    // Log activity
    await supabase.from("activity_logs").insert({
      user_id: user.id,
      action_type: "import",
      entity_type: "statement",
      details: {
        fileName,
        bankName,
        totalInFile: transactions.length,
        inserted,
        duplicatesSkipped: transactions.length - newTxs.length,
        categorized,
        uncategorized,
      },
      source: "upload",
    });

    return new Response(
      JSON.stringify({
        success: true,
        bankName,
        accountId: account!.id,
        totalInFile: transactions.length,
        inserted,
        duplicatesSkipped: transactions.length - newTxs.length,
        categorized,
        uncategorized,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("Statement processing error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Erro ao processar extrato" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
