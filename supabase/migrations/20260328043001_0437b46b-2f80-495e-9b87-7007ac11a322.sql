
-- Table to store Google OAuth tokens for Calendar API access
CREATE TABLE public.google_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  access_token text NOT NULL,
  refresh_token text,
  expires_at timestamptz,
  scopes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.google_tokens ENABLE ROW LEVEL SECURITY;

-- Only the user can see/manage their own tokens
CREATE POLICY "Users can manage own tokens" ON public.google_tokens
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Trigger to update updated_at
CREATE TRIGGER update_google_tokens_updated_at
  BEFORE UPDATE ON public.google_tokens
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Add calendar_sync_enabled to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS calendar_sync_enabled boolean DEFAULT false;
