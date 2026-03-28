
-- Reminders table with recurrence support
CREATE TABLE public.reminders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  remind_at TIMESTAMP WITH TIME ZONE NOT NULL,
  recurrence TEXT DEFAULT NULL, -- cron expression for recurring (e.g. '0 8 5 * *' = day 5 at 8am)
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_triggered_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own reminders" ON public.reminders
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Scheduled actions table (Aura Resolve)
CREATE TABLE public.scheduled_actions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  action_type TEXT NOT NULL, -- 'send_message', 'search_service', 'schedule_appointment'
  status TEXT NOT NULL DEFAULT 'pending', -- pending, processing, completed, failed, cancelled
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  scheduled_for TIMESTAMP WITH TIME ZONE,
  executed_at TIMESTAMP WITH TIME ZONE,
  result JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.scheduled_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own scheduled actions" ON public.scheduled_actions
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Delete user data function (LGPD compliance)
CREATE OR REPLACE FUNCTION public.delete_all_user_data(target_user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF target_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Unauthorized: can only delete own data';
  END IF;
  
  DELETE FROM public.messages WHERE user_id = target_user_id;
  DELETE FROM public.transactions WHERE user_id = target_user_id;
  DELETE FROM public.events WHERE user_id = target_user_id;
  DELETE FROM public.reminders WHERE user_id = target_user_id;
  DELETE FROM public.scheduled_actions WHERE user_id = target_user_id;
  DELETE FROM public.activity_logs WHERE user_id = target_user_id;
  DELETE FROM public.chat_folders WHERE user_id = target_user_id;
  DELETE FROM public.income_sources WHERE user_id = target_user_id;
  DELETE FROM public.credit_cards WHERE user_id = target_user_id;
  DELETE FROM public.alert_preferences WHERE user_id = target_user_id;
  DELETE FROM public.accounts WHERE user_id = target_user_id;
END;
$$;
