-- Fix groups RLS policy (was comparing group_members.group_id = group_members.id instead of groups.id)
DROP POLICY "Members can view their groups" ON public.groups;
CREATE POLICY "Members can view their groups" ON public.groups FOR SELECT 
  USING (EXISTS (SELECT 1 FROM public.group_members WHERE group_members.group_id = groups.id AND group_members.user_id = auth.uid()));

-- Add UPDATE and DELETE policies for groups
CREATE POLICY "Group creators can update groups" ON public.groups FOR UPDATE 
  USING (auth.uid() = created_by);
CREATE POLICY "Group creators can delete groups" ON public.groups FOR DELETE 
  USING (auth.uid() = created_by);

-- Add UPDATE and DELETE for group_members
CREATE POLICY "Group admins can update members" ON public.group_members FOR UPDATE 
  USING (EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id = group_members.group_id AND gm.user_id = auth.uid() AND gm.role = 'admin'));
CREATE POLICY "Group admins can delete members" ON public.group_members FOR DELETE 
  USING (EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id = group_members.group_id AND gm.user_id = auth.uid() AND gm.role = 'admin'));

-- Add DELETE policy for messages
CREATE POLICY "Users can delete own messages" ON public.messages FOR DELETE 
  USING (auth.uid() = user_id);