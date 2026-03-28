
-- Add is_private flag to transactions
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS is_private boolean NOT NULL DEFAULT false;

-- Function to get family member IDs for a user
CREATE OR REPLACE FUNCTION public.get_family_member_ids(_user_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT gm2.user_id
  FROM group_members gm1
  JOIN groups g ON g.id = gm1.group_id AND g.type = 'family'
  JOIN group_members gm2 ON gm2.group_id = gm1.group_id
  WHERE gm1.user_id = _user_id AND gm2.user_id != _user_id
$$;

-- Allow family members to see non-private transactions
CREATE POLICY "Family members can view non-private transactions"
ON public.transactions
FOR SELECT
TO authenticated
USING (
  is_private = false
  AND user_id IN (SELECT public.get_family_member_ids(auth.uid()))
);

-- Allow family members to see non-private accounts
CREATE POLICY "Family members can view accounts"
ON public.accounts
FOR SELECT
TO authenticated
USING (
  user_id IN (SELECT public.get_family_member_ids(auth.uid()))
);

-- Allow family members to see non-private events
CREATE POLICY "Family members can view events"
ON public.events
FOR SELECT
TO authenticated
USING (
  user_id IN (SELECT public.get_family_member_ids(auth.uid()))
);

-- Allow admin to update any profile
CREATE POLICY "Admins can update all profiles"
ON public.profiles
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));
