
-- Fix: Allow group creators to insert themselves as the first member
CREATE POLICY "Group creators can add first member"
ON public.group_members
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.groups g
    WHERE g.id = group_members.group_id
      AND g.created_by = auth.uid()
  )
);
