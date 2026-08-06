import { describe, it, expect } from "vitest";

// Mocking the parseNotification logic since we can't easily import from Deno/Edge functions in Vitest directly
// but we want to test the logic we just extracted.
// In a real setup, we might use a shared library or a better way to import.
// For now, I'll copy the pure logic to ensure the regexes and parsing rules are robust.

function parseNotification(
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
  const regex = new RegExp(pattern.pattern_regex, "i");
  const match = fullText.match(regex);

  if (!match || !match[pattern.amount_group]) {
    return { skipped: true, reason: "Valor não encontrado na notificação" };
  }

  const rawAmount = match[pattern.amount_group].replace(/\./g, "").replace(",", ".");
  const amount = parseFloat(rawAmount);
  if (isNaN(amount) || amount <= 0) {
    return { skipped: true, reason: "Valor inválido" };
  }

  const lowerText = fullText.toLowerCase();
  const isIncome = (pattern.type_keywords_income || []).some((kw: string) => lowerText.includes(kw));
  const isExpense = (pattern.type_keywords_expense || []).some((kw: string) => lowerText.includes(kw));
  const txType: "income" | "expense" = isIncome && !isExpense ? "income" : "expense";

  const description = match[pattern.description_group] || fullText.slice(0, 100);

  return {
    success: true,
    amount,
    type: txType,
    description,
    bank: pattern.bank_name,
  };
}

describe("Bank Notification Parsing", () => {
  const nubankPattern = {
    bank_name: 'Nubank',
    pattern_regex: 'R\\$\\s*([\\d.,]+).*?(?:em|para|de)\\s+(.+)',
    amount_group: 1,
    description_group: 2,
    type_keywords_income: ['recebeu','recebido','pix recebido','estorno','devolução'],
    type_keywords_expense: ['compra','pagamento','pix enviado','débito','transferência'],
  };

  const itauPattern = {
    bank_name: 'Itaú',
    pattern_regex: 'R\\$\\s*([\\d.,]+).*?(?:em|para|de)\\s+(.+)',
    amount_group: 1,
    description_group: 2,
    type_keywords_income: ['recebido','crédito','depósito','pix recebido','salário'],
    type_keywords_expense: ['débito','compra','pagamento','pix enviado','saque'],
  };

  it("should parse Nubank income (PIX recebido)", () => {
    const text = "Você recebeu um Pix de R$ 1.250,00 de Fulano de Tal";
    const result = parseNotification(text, nubankPattern);
    expect(result.success).toBe(true);
    expect(result.amount).toBe(1250);
    expect(result.type).toBe("income");
    expect(result.description).toContain("Fulano de Tal");
  });

  it("should parse Nubank expense (Compra)", () => {
    const text = "Compra de R$ 55,90 em Supermercado XYZ";
    const result = parseNotification(text, nubankPattern);
    if ("skipped" in result) {
      throw new Error(`Should not have skipped: ${result.reason}`);
    }
    expect(result.success).toBe(true);
    expect(result.amount).toBe(55.9);
    expect(result.type).toBe("expense");
    expect(result.description).toContain("Supermercado XYZ");
  });

  it("should parse Itaú expense (PIX enviado)", () => {
    const text = "Itaú: Pix enviado no valor de R$ 100,00 para Ciclano";
    const result = parseNotification(text, itauPattern);
    expect(result.success).toBe(true);
    expect(result.amount).toBe(100);
    expect(result.type).toBe("expense");
    expect(result.description).toContain("Ciclano");
  });

  it("should handle malformed strings gracefully", () => {
    const text = "Mensagem aleatória sem valor";
    const result = parseNotification(text, nubankPattern);
    expect(result.skipped).toBe(true);
  });

  it("should handle zero or negative amounts as invalid", () => {
    const text = "Compra de R$ 0,00 em Loja";
    const result = parseNotification(text, nubankPattern);
    expect(result.skipped).toBe(true);
  });
});
