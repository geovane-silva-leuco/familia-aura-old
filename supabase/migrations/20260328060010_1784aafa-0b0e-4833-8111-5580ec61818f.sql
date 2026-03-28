
CREATE OR REPLACE FUNCTION public.recalculate_account_balance(_account_id uuid)
RETURNS numeric
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  UPDATE accounts
  SET balance = COALESCE((
    SELECT SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END)
    FROM transactions
    WHERE account_id = _account_id
  ), 0)
  WHERE id = _account_id
  RETURNING balance;
$$;
