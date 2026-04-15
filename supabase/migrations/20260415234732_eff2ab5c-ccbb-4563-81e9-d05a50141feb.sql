
-- P0 FIX: transactions policy uses 'public' role (anon access!)
DROP POLICY IF EXISTS "Users can manage own transactions" ON public.transactions;

CREATE POLICY "Users can manage own transactions"
ON public.transactions
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Drop redundant UPDATE policy (now covered by ALL above)
DROP POLICY IF EXISTS "Users can update own transactions" ON public.transactions;
