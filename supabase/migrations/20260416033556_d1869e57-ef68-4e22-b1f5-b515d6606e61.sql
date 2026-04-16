ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS installments integer DEFAULT 1,
  ADD COLUMN IF NOT EXISTS installment_amount numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loan_type text DEFAULT 'traditional';