
-- Storage bucket for bank statements
INSERT INTO storage.buckets (id, name, public) VALUES ('statements', 'statements', false);

-- RLS: users can upload their own statements
CREATE POLICY "Users can upload statements" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'statements' AND (storage.foldername(name))[1] = auth.uid()::text);

-- RLS: users can read their own statements
CREATE POLICY "Users can read own statements" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'statements' AND (storage.foldername(name))[1] = auth.uid()::text);

-- RLS: users can delete their own statements
CREATE POLICY "Users can delete own statements" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'statements' AND (storage.foldername(name))[1] = auth.uid()::text);
