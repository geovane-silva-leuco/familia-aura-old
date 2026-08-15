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
