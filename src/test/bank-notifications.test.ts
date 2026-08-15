import { describe, it, expect } from "vitest";
import { parseNotification } from "../lib/shared/notifications";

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
