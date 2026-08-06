
-- Security Hardening: Apply missing GRANTS and verify RLS on all public tables

DO $$
DECLARE
    tbl text;
    tables_to_audit text[] := ARRAY[
        'profiles', 
        'user_roles', 
        'messages', 
        'accounts', 
        'transactions', 
        'events', 
        'groups', 
        'group_members', 
        'admin_logs', 
        'activity_logs', 
        'chat_folders', 
        'income_sources', 
        'credit_cards', 
        'alert_preferences', 
        'reminders', 
        'scheduled_actions', 
        'google_tokens', 
        'group_invitations', 
        'custom_categories', 
        'loans', 
        'bank_notification_patterns', 
        'card_purchases'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables_to_audit LOOP
        -- Ensure RLS is enabled
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
        
        -- Apply GRANTS
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', tbl);
        EXECUTE format('GRANT ALL ON public.%I TO service_role', tbl);
    END LOOP;
END $$;

-- Harden anonymous access
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT USAGE ON SCHEMA public TO anon;
-- Grant SELECT on bank_notification_patterns to authenticated (explicitly)
GRANT SELECT ON public.bank_notification_patterns TO authenticated;
