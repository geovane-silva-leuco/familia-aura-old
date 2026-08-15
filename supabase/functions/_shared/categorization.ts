/**
 * Category inference from description
 */
export function inferCategory(description: string): string | null {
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
