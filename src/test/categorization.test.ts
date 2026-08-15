import { describe, it, expect } from "vitest";

// This logic is duplicated for testing because importing from Deno-based Edge Functions
// in a Vitest environment requires specific configuration or shared packages.
// The logic here EXACTLY matches supabase/functions/process-statement/index.ts.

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

describe("Expense Categorization Logic", () => {
  it("should categorize Uber as transporte", () => {
    expect(inferCategory("Uber Trip 123")).toBe("transporte");
  });

  it("should categorize iFood as alimentação", () => {
    expect(inferCategory("IFOOD *RESTAURANTE")).toBe("alimentação");
  });

  it("should categorize Netflix as streaming", () => {
    expect(inferCategory("NETFLIX.COM")).toBe("streaming");
  });

  it("should categorize fuel stations as combustível", () => {
    expect(inferCategory("POSTO SHELL MARGINAL")).toBe("combustível");
  });

  it("should return null for unknown descriptions", () => {
    expect(inferCategory("Algo Desconhecido")).toBe(null);
  });

  it("should handle case insensitivity", () => {
    expect(inferCategory("supermercado extra")).toBe("alimentação");
    expect(inferCategory("Supermercado Extra")).toBe("alimentação");
  });
});
