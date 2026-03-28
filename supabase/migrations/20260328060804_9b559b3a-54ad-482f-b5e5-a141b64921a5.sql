
-- Fix: allow group creators to SELECT their own groups (needed for INSERT...RETURNING)
CREATE POLICY "Creators can view own groups"
ON public.groups FOR SELECT
TO authenticated
USING (auth.uid() = created_by);

-- Create group_invitations table for email-based invites
CREATE TABLE public.group_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  invited_email text NOT NULL,
  invited_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(group_id, invited_email)
);

ALTER TABLE public.group_invitations ENABLE ROW LEVEL SECURITY;

-- Admins/creators can manage invitations for their groups
CREATE POLICY "Group admins can insert invitations"
ON public.group_invitations FOR INSERT
TO authenticated
WITH CHECK (
  public.is_group_admin(auth.uid(), group_id)
  OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id = group_id AND g.created_by = auth.uid())
);

CREATE POLICY "Group admins can view invitations"
ON public.group_invitations FOR SELECT
TO authenticated
USING (
  public.is_group_admin(auth.uid(), group_id)
  OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id = group_id AND g.created_by = auth.uid())
);

CREATE POLICY "Group admins can delete invitations"
ON public.group_invitations FOR DELETE
TO authenticated
USING (
  public.is_group_admin(auth.uid(), group_id)
  OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id = group_id AND g.created_by = auth.uid())
);

-- Invited users can view their own invitations (matched by email)
CREATE POLICY "Invited users can view own invitations"
ON public.group_invitations FOR SELECT
TO authenticated
USING (
  lower(invited_email) = lower(auth.email())
);

-- Invited users can update their own invitations (to accept/reject)
CREATE POLICY "Invited users can update own invitations"
ON public.group_invitations FOR UPDATE
TO authenticated
USING (lower(invited_email) = lower(auth.email()))
WITH CHECK (lower(invited_email) = lower(auth.email()));
