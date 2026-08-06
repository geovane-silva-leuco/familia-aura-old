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
    [["ifood", "rappi", "restaurante", "lanche", "pizza", "burger", "mcdonald", "subway", "starbucks", "café", "padaria", "supermercado", "mercado", "carrefour", "extra", "pão de açúcar", "atacadão", "assai", "alvo"], "alimentação"],
    [["netflix", "spotify", "disney", "hbo", "amazon prime", "youtube", "apple music", "deezer", "globoplay"], "streaming"],
    [["farmácia", "drogaria", "droga", "saúde", "hospital", "clínica", "médico", "dentista", "laboratório"], "saúde"],
    [["posto", "combustível", "gasolina", "etanol", "diesel", "shell", "ipiranga", "br distribuidora", "autoposto"], "combustível"],
    [["luz", "energia", "cpfl", "enel", "eletropaulo", "cemig", "água", "saneamento", "sabesp", "gás", "telefone", "internet", "claro", "vivo", "tim", "oi"], "utilidades"],
    [["escola", "faculdade", "curso", "udemy", "alura", "mensalidade"], "educação"],
    [["aluguel", "condomínio", "iptu", "imóvel", "imoveis", "imobili"], "moradia"],
    [["pix", "transferência", "ted", "doc"], "transferência"],
    [["salário", "pagamento", "remuneração", "bonificação", "bônus", "férias", "13"], "salário"],
    [["cinemark", "cinema", "ingresso", "teatro", "show", "lazer"], "lazer"],
    [["boleto"], "boleto"],
    [["crédito consig", "empréstimo", "financiamento", "bb crédito"], "empréstimo"],
  ];
  for (const [keywords, category] of rules) {
    if (keywords.some((k) => d.includes(k))) return category;
  }
  return null;
}

interface ParsedTransaction {
  date: string;
  description: string;
  amount: number;
  type: "income" | "expense";
}

// ============================================================
// PARSER: Banco do Brasil fixed-width TXT statements
// Format: multi-line, date line + indented detail line
// Value suffix: D = debit, C = credit
// ============================================================
function parseBBTextStatement(text: string): {
  transactions: ParsedTransaction[];
  bankInfo: { bankName: string | null; agencia: string | null; conta: string | null };
  finalBalance: number | null;
} {
  // Normalize encoding issues and line endings
  const raw = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = raw.split("\n");

  // Extract bank info from header
  let bankName: string | null = null;
  let agencia: string | null = null;
  let conta: string | null = null;
  let finalBalance: number | null = null;

  // Scan header (first ~10 lines)
  const headerText = lines.slice(0, 10).join(" ");
  if (/banco do brasil|sisbb/i.test(headerText)) bankName = "Banco do Brasil";

  for (const line of lines.slice(0, 10)) {
    const agMatch = line.match(/ag[eêě]ncia[:\s]*(\d[\d\-.]*)/i);
    if (agMatch) agencia = agMatch[1].trim();
    const ctMatch = line.match(/conta[:\s]*(\d[\d\-.]*)/i);
    if (ctMatch) conta = ctMatch[1].trim();
  }

  // Find the final "Saldo" line
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i].trim();
    if (/^saldo\b/i.test(l) && !/saldo anterior/i.test(l) && !/saldo previsto/i.test(l)) {
      const balMatch = l.match(/([\d.,]+)\s*([CD])\s*$/);
      if (balMatch) {
        const val = parseFloat(balMatch[1].replace(/\./g, "").replace(",", "."));
        finalBalance = balMatch[2] === "D" ? -val : val;
      }
      break;
    }
  }

  const transactions: ParsedTransaction[] = [];
  const dateRegex = /^(\d{2}\/\d{2}\/\d{4})/;
  // Skip internal movements and balance lines
  const skipPatterns = /saldo anterior|saldo do dia|bb rende f|rende facil|lan[çc]amentos\s*futuros/i;
  let pastFutureLine = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Stop processing after "Lançamentos Futuros"
    if (/lan[çc]amentos\s*futuros/i.test(line)) {
      pastFutureLine = true;
    }
    if (pastFutureLine) continue;

    const dateMatch = line.match(dateRegex);
    if (!dateMatch) continue;

    // Skip balance/internal lines
    if (skipPatterns.test(line)) continue;

    // Extract value with D/C indicator
    const valueMatch = line.match(/([\d.,]+)\s+([CD])\s*$/);
    if (!valueMatch) continue;

    const rawVal = valueMatch[1].replace(/\./g, "").replace(",", ".");
    const amount = parseFloat(rawVal);
    if (isNaN(amount) || amount === 0) continue;

    const isCredit = valueMatch[2] === "C";

    // Extract histórico (operation type) from the main line
    // Format: "dd/mm/yyyy [ag.org]  Histórico  Documento  Valor D/C"
    // Remove date, agency, and value portions to get the middle
    const withoutDate = line.substring(10).trim();
    // Remove agency if present (pattern: 0000-0)
    const withoutAgency = withoutDate.replace(/^\d{4}-\d\s*/, "").trim();
    // The histórico is before the documento number; extract it
    // Documento is typically a number block before the value
    const historicoParts = withoutAgency.split(/\s{2,}/);
    const historico = historicoParts[0]?.trim() || "";

    // Look for detail line (next line, indented, no date)
    let detail = "";
    if (i + 1 < lines.length) {
      const nextLine = lines[i + 1];
      if (nextLine && !dateRegex.test(nextLine.trim()) && nextLine.trim().length > 0) {
        // Detail line: remove leading spaces and timestamps like "02/01 12:12"
        detail = nextLine.trim().replace(/^\d{2}\/\d{2}\s+\d{2}:\d{2}\s*/, "").trim();
        // Also remove "DE <name> NNN/NNN" patterns for scheduled pix
        detail = detail.replace(/^DE\s+/i, "").replace(/\s+\d{3}\/\d{3}\s*$/, "").trim();
      }
    }

    // Build description: combine histórico + detail
    let description = historico;
    if (detail && detail.toLowerCase() !== "rende facil") {
      description = detail ? `${historico} - ${detail}` : historico;
    }

    // Determine type
    const descLower = description.toLowerCase();
    const isReturn = /devolv|estorn|devolu/i.test(descLower);
    let txType: "income" | "expense";
    if (isReturn) {
      txType = "income";
    } else if (isCredit) {
      txType = "income";
    } else {
      txType = "expense";
    }

    // Convert date
    const [d, m, y] = dateMatch[1].split("/");
    const isoDate = `${y}-${m}-${d}`;

    transactions.push({ date: isoDate, description, amount, type: txType });
  }

  return { transactions, bankInfo: { bankName, agencia, conta }, finalBalance };
}

// ============================================================
// PARSER: Generic CSV/semicolon-delimited statements
// ============================================================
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

function normalizeCSVTransactions(rows: Array<Record<string, string>>): ParsedTransaction[] {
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
    .filter(Boolean) as ParsedTransaction[];
}

// Detect if text content is a BB fixed-width statement
function isBBFixedWidthStatement(text: string): boolean {
  const upper = text.slice(0, 500).toUpperCase();
  return /SISBB|BANCO DO BRASIL/i.test(upper) &&
    /DATA\s+.*HIST[OÓ]RICO|SALDO ANTERIOR|EXTRATO DE CONTA/i.test(upper);
}

// Try to extract bank info from header text
function extractBankInfo(headerText: string): { bankName: string | null; agencia: string | null; conta: string | null } {
  const bankPatterns: [RegExp, string][] = [
    [/banco do brasil|bb\b|sisbb/i, "Banco do Brasil"],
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
    if (pattern.test(headerText)) { bankName = name; break; }
  }

  const agenciaMatch = headerText.match(/ag[eêě]ncia[:\s]*(\d[\d\-.xX]*)/i);
  const contaMatch = headerText.match(/conta[:\s]*(\d[\d\-.xX]*)/i);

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

    if (!fileContent || typeof fileContent !== "string") {
      return new Response(JSON.stringify({ error: "Conteúdo do arquivo não fornecido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let transactions: ParsedTransaction[] = [];
    let extractedBankInfo: { bankName: string | null; agencia: string | null; conta: string | null } = {
      bankName: null, agencia: null, conta: null
    };
    let finalBalance: number | null = null;

    if (isPdf) {
      // ---- PDF: use AI to extract ----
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
              content: `You are a bank statement OCR parser for Brazilian bank statements. Extract TWO things:

1. HEADER INFO: First line = JSON: {"banco":"<name>","agencia":"<num or null>","conta":"<num or null>","saldo_final":<number or null>}

2. TRANSACTIONS CSV: From second line, semicolon-delimited.
Headers: data;descricao;valor

RULES FOR VALOR:
- DOT decimal separator. "1.500,00" → 1500.00
- Negative for debits (Pix Enviado, Compra, Pagamento, Débito)
- Positive for credits (Pix Recebido, Transferência recebida, Salário, Crédito)
- "devolvido"/"estorno" = POSITIVE
- Skip "Saldo do dia" / balance lines. Read last "Saldo Final" for saldo_final.
- data: dd/mm/yyyy. No R$, no quotes.
- Return ONLY JSON header + CSV. No markdown.`
            },
            {
              role: "user",
              content: [
                { type: "image_url", image_url: { url: `data:application/pdf;base64,${fileContent}` } },
                { type: "text", text: "Extract bank header info and all transactions." }
              ]
            }
          ],
        }),
      });

      if (!aiResp.ok) {
        console.error("Gemini PDF error:", aiResp.status, await aiResp.text());
        throw new Error("Erro ao processar PDF com IA");
      }

      const aiData = await aiResp.json();
      const rawContent = (aiData.choices?.[0]?.message?.content || "")
        .replace(/```csv\n?/g, "").replace(/```\n?/g, "").replace(/```json\n?/g, "").trim();

      const aiLines = rawContent.split("\n");
      let csvContent: string;

      if (aiLines[0]?.trim().startsWith("{")) {
        try {
          const hj = JSON.parse(aiLines[0].trim());
          extractedBankInfo = { bankName: hj.banco || null, agencia: hj.agencia || null, conta: hj.conta || null };
          if (hj.saldo_final != null && !isNaN(Number(hj.saldo_final))) finalBalance = Number(hj.saldo_final);
        } catch { /* ignore */ }
        csvContent = aiLines.slice(1).join("\n").trim();
      } else {
        csvContent = rawContent;
      }

      if (!csvContent || csvContent.split("\n").length < 2) {
        return new Response(JSON.stringify({ error: "Não foi possível extrair transações do PDF." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const rows = parseCSV(csvContent);
      transactions = normalizeCSVTransactions(rows);

    } else {
      // ---- TEXT/CSV: detect format ----
      if (isBBFixedWidthStatement(fileContent)) {
        // Banco do Brasil fixed-width TXT
        const result = parseBBTextStatement(fileContent);
        transactions = result.transactions;
        extractedBankInfo = result.bankInfo;
        finalBalance = result.finalBalance;
        console.log(`BB parser: ${transactions.length} transactions, balance=${finalBalance}`);
      } else {
        // Generic CSV
        const headerLines = fileContent.split("\n").slice(0, 5).join(" ");
        extractedBankInfo = extractBankInfo(headerLines);
        const rows = parseCSV(fileContent);
        transactions = normalizeCSVTransactions(rows);
      }
    }

    if (transactions.length === 0) {
      return new Response(JSON.stringify({ error: "Nenhuma transação encontrada no arquivo." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Determine account name
    const resolvedBankName = accountName || extractedBankInfo.bankName || fileName?.replace(/\.[^.]+$/, "") || "Banco importado";

    // Find or create account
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

    // Check for duplicates
    const { data: existingTx = [] } = await supabase
      .from("transactions")
      .select("description, amount, created_at, type")
      .eq("user_id", user.id)
      .eq("account_id", account!.id);

    const existingSet = new Set(
      (existingTx || []).map((t) => `${t.description}|${t.amount}|${t.type}|${t.created_at?.slice(0, 10)}`)
    );

    const newTxs = transactions.filter((tx) => {
      const key = `${tx.description}|${tx.amount}|${tx.type}|${tx.date}`;
      return !existingSet.has(key);
    });

    // Insert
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
          source: "import",
        };
      });

      for (let i = 0; i < toInsert.length; i += 50) {
        const batch = toInsert.slice(i, i + 50);
        const { error } = await supabase.from("transactions").insert(batch);
        if (error) throw error;
        inserted += batch.length;
      }
    }

    // Update balance
    if (finalBalance !== null) {
      await supabase.from("accounts").update({ balance: finalBalance }).eq("id", account!.id);
    } else {
      await supabase.rpc("recalculate_account_balance", { _account_id: account!.id });
    }

    // Log
    await supabase.from("activity_logs").insert({
      user_id: user.id,
      action_type: "import",
      entity_type: "statement",
      details: {
        fileName, bankName: resolvedBankName, extractedBank: extractedBankInfo,
        totalInFile: transactions.length, inserted,
        duplicatesSkipped: transactions.length - newTxs.length,
        categorized, uncategorized, finalBalance,
      },
      source: "upload",
    });

    return new Response(
      JSON.stringify({
        success: true, bankName: resolvedBankName, accountId: account!.id,
        totalInFile: transactions.length, inserted,
        duplicatesSkipped: transactions.length - newTxs.length,
        categorized, uncategorized,
        detectedBank: extractedBankInfo.bankName, finalBalance,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    const err = error as Error;
    console.error("Statement processing error:", err);
    return new Response(
      JSON.stringify({ error: error.message || "Erro ao processar extrato" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
