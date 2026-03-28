
-- Security definer functions to avoid infinite recursion on group_members

CREATE OR REPLACE FUNCTION public.is_group_member(_user_id uuid, _group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE user_id = _user_id AND group_id = _group_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_group_admin(_user_id uuid, _group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE user_id = _user_id AND group_id = _group_id AND role = 'admin'
  );
$$;

-- Drop old recursive policies
DROP POLICY IF EXISTS "Group admins can delete members" ON public.group_members;
DROP POLICY IF EXISTS "Group admins can manage members" ON public.group_members;
DROP POLICY IF EXISTS "Group admins can update members" ON public.group_members;
DROP POLICY IF EXISTS "Members can view group members" ON public.group_members;
DROP POLICY IF EXISTS "Group creators can add first member" ON public.group_members;

-- Recreate policies using security definer functions
CREATE POLICY "Members can view group members"
ON public.group_members FOR SELECT
TO authenticated
USING (public.is_group_member(auth.uid(), group_id));

CREATE POLICY "Group admins can insert members"
ON public.group_members FOR INSERT
TO authenticated
WITH CHECK (
  public.is_group_admin(auth.uid(), group_id)
  OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id = group_id AND g.created_by = auth.uid())
);

CREATE POLICY "Group admins can update members"
ON public.group_members FOR UPDATE
TO authenticated
USING (public.is_group_admin(auth.uid(), group_id));

CREATE POLICY "Group admins can delete members"
ON public.group_members FOR DELETE
TO authenticated
USING (public.is_group_admin(auth.uid(), group_id));
