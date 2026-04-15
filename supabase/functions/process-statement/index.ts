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
      const dateKey = Object.keys(row).find((k) => /data|date|dt|dia/.test(k));
      const descKey = Object.keys(row).find((k) => /descri|historico|hist|memo|detalhe|lancamento|título/.test(k));
      const amountKey = Object.keys(row).find((k) => /valor|amount|value|quantia|montante/.test(k));

      if (!dateKey || !amountKey) return null;

      let rawAmount = row[amountKey].replace(/[R$\s]/g, "").trim();
      let amount: number;
      
      if (rawAmount.includes(",")) {
        rawAmount = rawAmount.replace(/\./g, "").replace(",", ".");
        amount = parseFloat(rawAmount);
      } else {
        amount = parseFloat(rawAmount);
      }
      if (isNaN(amount)) return null;

      let dateStr = row[dateKey];
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
        const [d, m, y] = dateStr.split("/");
        dateStr = `${y}-${m}-${d}`;
      }

      const desc = (row[descKey || ""] || "").toLowerCase();
      const isReturn = /devolv|estorn|devolu/.test(desc);

      let txType: "income" | "expense";
      if (isReturn) {
        txType = "income";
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

// Try to extract bank identification from AI-parsed header info
function extractBankInfo(headerText: string): { bankName: string | null; agencia: string | null; conta: string | null } {
  const bankPatterns: [RegExp, string][] = [
    [/banco do brasil|bb\b/i, "Banco do Brasil"],
    [/itaú|itau/i, "Itaú"],
    [/bradesco/i, "Bradesco"],
    [/santander/i, "Santander"],
    [/caixa econ[oô]mica|cef\b/i, "Caixa Econômica"],
    [/nubank/i, "Nubank"],
    [/inter\b/i, "Banco Inter"],
    [/c6\s*bank/i, "C6 Bank"],
    [/sicoob/i, "Sicoob"],
    [/sicredi/i, "Sicredi"],
    [/original/i, "Banco Original"],
    [/safra/i, "Banco Safra"],
    [/btg/i, "BTG Pactual"],
    [/mercado\s*pago/i, "Mercado Pago"],
    [/picpay/i, "PicPay"],
    [/will\s*bank|willbank/i, "Will Bank"],
    [/neon/i, "Neon"],
    [/next\b/i, "Next"],
    [/pagbank|pagseguro/i, "PagBank"],
  ];

  let bankName: string | null = null;
  for (const [pattern, name] of bankPatterns) {
    if (pattern.test(headerText)) {
      bankName = name;
      break;
    }
  }

  const agenciaMatch = headerText.match(/ag[eê]ncia[:\s]*(\d[\d\-\.xX]*)/i);
  const contaMatch = headerText.match(/conta[:\s]*(\d[\d\-\.xX]*)/i);

  return {
    bankName,
    agencia: agenciaMatch ? agenciaMatch[1].trim() : null,
    conta: contaMatch ? contaMatch[1].trim() : null,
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

    const body = await req.json();
    const { fileContent, fileName, accountName, isPdf } = body;

    if (!fileContent) {
      return new Response(JSON.stringify({ error: "Conteúdo do arquivo não fornecido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let csvContent: string;
    let extractedBankInfo: { bankName: string | null; agencia: string | null; conta: string | null } = {
      bankName: null, agencia: null, conta: null
    };
    let finalBalance: number | null = null;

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
              content: `You are a bank statement OCR parser for Brazilian bank statements. You must extract TWO things:

1. HEADER INFO: On the FIRST line, output a JSON object with bank identification:
{"banco":"<bank name>","agencia":"<agency number or null>","conta":"<account number or null>","saldo_final":<final balance as number or null>}

2. TRANSACTIONS CSV: Starting from the SECOND line, output CSV with semicolon delimiter.

HEADERS (exactly, on the second line):
data;descricao;valor

CRITICAL RULES FOR VALOR:
- Use DOT as decimal separator. NEVER omit decimals.
- Brazilian statements use COMMA as decimal separator (e.g. "37,00" = 37.00)
- "1.500,00" = 1500.00, "3.000,00" = 3000.00
- Negative for debits/expenses (Pix Enviado, Compra, Pagamento, Transferência enviada)
- Positive for credits/income (Pix Recebido, Transferência recebida, Salário, Crédito, Depósito)
- "Pix-Envio devolvido" or "devolvido" or "devolução" or "estorno" = POSITIVE (money returned)
- NEVER multiply values by 100.
- Ignore "Saldo do dia" or balance lines - only extract actual transactions.
- But DO read the LAST "Saldo" or "Saldo Final" on the statement and put it in saldo_final in the header JSON.

OTHER RULES:
- data: dd/mm/yyyy format
- descricao: transaction description exactly as shown
- No currency symbols (R$), no quotes, no extra columns
- Return ONLY the JSON header line + CSV, no explanation, no markdown`
            },
            {
              role: "user",
              content: [
                {
                  type: "image_url",
                  image_url: { url: `data:application/pdf;base64,${fileContent}` }
                },
                { type: "text", text: "Extract the bank header info and all transactions from this bank statement." }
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
      let rawContent = (aiData.choices?.[0]?.message?.content || "").replace(/```csv\n?/g, "").replace(/```\n?/g, "").replace(/```json\n?/g, "").trim();

      // Parse header JSON from first line
      const lines = rawContent.split("\n");
      if (lines.length > 0) {
        try {
          const headerLine = lines[0].trim();
          if (headerLine.startsWith("{")) {
            const headerJson = JSON.parse(headerLine);
            extractedBankInfo = {
              bankName: headerJson.banco || null,
              agencia: headerJson.agencia || null,
              conta: headerJson.conta || null,
            };
            if (headerJson.saldo_final != null && !isNaN(Number(headerJson.saldo_final))) {
              finalBalance = Number(headerJson.saldo_final);
            }
            csvContent = lines.slice(1).join("\n").trim();
          } else {
            csvContent = rawContent;
          }
        } catch {
          csvContent = rawContent;
        }
      } else {
        csvContent = rawContent;
      }

      if (!csvContent || csvContent.split("\n").length < 2) {
        return new Response(JSON.stringify({ error: "Não foi possível extrair transações do PDF." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    } else {
      csvContent = fileContent;
      // For CSV files, try to extract bank info from the first few lines
      const headerLines = fileContent.split("\n").slice(0, 5).join(" ");
      extractedBankInfo = extractBankInfo(headerLines);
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

    // Determine account name: priority is user-provided > AI-extracted > filename
    const resolvedBankName = accountName || extractedBankInfo.bankName || fileName?.replace(/\.[^.]+$/, "") || "Banco importado";

    // Find or create the account - try matching by name, or by extracted account number
    let { data: account } = await supabase
      .from("accounts")
      .select("id, balance")
      .eq("user_id", user.id)
      .ilike("name", `%${resolvedBankName}%`)
      .maybeSingle();

    if (!account) {
      const { data: newAccount, error: accErr } = await supabase
        .from("accounts")
        .insert({ name: resolvedBankName, type: "bank" as const, user_id: user.id, balance: 0 })
        .select("id, balance")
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

      for (let i = 0; i < toInsert.length; i += 50) {
        const batch = toInsert.slice(i, i + 50);
        const { error } = await supabase.from("transactions").insert(batch);
        if (error) throw error;
        inserted += batch.length;
      }
    }

    // CRITICAL: Balance is a STATE variable, not an accumulator.
    // If we extracted a final balance from the statement, use it directly.
    // Otherwise, find the latest transaction date and calculate from transactions.
    if (finalBalance !== null) {
      // Use the extracted final balance directly as the account's current balance
      const { error: balErr } = await supabase
        .from("accounts")
        .update({ balance: finalBalance })
        .eq("id", account!.id);
      if (balErr) console.error("Error updating balance:", balErr);
    } else {
      // No explicit balance found - recalculate from transactions as fallback
      await supabase.rpc("recalculate_account_balance", { _account_id: account!.id });
    }

    // Log activity
    await supabase.from("activity_logs").insert({
      user_id: user.id,
      action_type: "import",
      entity_type: "statement",
      details: {
        fileName,
        bankName: resolvedBankName,
        extractedBank: extractedBankInfo,
        totalInFile: transactions.length,
        inserted,
        duplicatesSkipped: transactions.length - newTxs.length,
        categorized,
        uncategorized,
        finalBalance,
      },
      source: "upload",
    });

    return new Response(
      JSON.stringify({
        success: true,
        bankName: resolvedBankName,
        accountId: account!.id,
        totalInFile: transactions.length,
        inserted,
        duplicatesSkipped: transactions.length - newTxs.length,
        categorized,
        uncategorized,
        detectedBank: extractedBankInfo.bankName,
        finalBalance,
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
