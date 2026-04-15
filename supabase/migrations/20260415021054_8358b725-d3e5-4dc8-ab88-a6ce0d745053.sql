
CREATE TABLE public.bank_notification_patterns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_name text NOT NULL,
  package_name text NOT NULL,
  pattern_regex text NOT NULL,
  amount_group int NOT NULL DEFAULT 1,
  type_keywords_income text[] DEFAULT '{}',
  type_keywords_expense text[] DEFAULT '{}',
  description_group int DEFAULT 2,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bank_notification_patterns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read patterns"
  ON public.bank_notification_patterns
  FOR SELECT
  TO authenticated
  USING (true);

INSERT INTO public.bank_notification_patterns (bank_name, package_name, pattern_regex, amount_group, type_keywords_income, type_keywords_expense, description_group) VALUES
  ('Nubank', 'com.nu.production', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{recebeu,recebido,pix recebido,estorno,devolução}', '{compra,pagamento,pix enviado,débito,transferência}', 2),
  ('Itaú', 'com.itau', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{recebido,crédito,depósito,pix recebido,salário}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Bradesco', 'com.bradesco', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Banco do Brasil', 'br.com.bb.android', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito,salário}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Santander', 'com.santander.app', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Caixa Econômica', 'br.com.gabba.Caixa', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito,salário,fgts}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Banco Inter', 'br.com.intermedium', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('C6 Bank', 'com.c6bank.app', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('PagBank', 'br.com.uol.ps.myaccount', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Mercado Pago', 'com.mercadopago.wallet', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('PicPay', 'com.picpay', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Neon', 'com.neon', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Will Bank', 'com.willbank', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Sicoob', 'br.com.sicoob.app', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Sicredi', 'br.com.sicredi.app', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('BTG Pactual', 'com.btg.pactual.banking', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Next', 'com.bradesco.next', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Banco Original', 'br.com.original', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2),
  ('Banco Safra', 'com.safra.safraPay', 'R\$\s*([\d.,]+).*?(?:em|para|de)\s+(.+)', 1, '{crédito,recebido,pix recebido,depósito}', '{débito,compra,pagamento,pix enviado,saque}', 2);
