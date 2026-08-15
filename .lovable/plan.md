# Migration and Verification Plan

Migration of the "Familia Aura" system to a new self-managed Supabase project and subsequent full verification.

## Technical Details
- Update Supabase client configuration in `.env` and Edge Functions.
- Re-apply database schema and policies (22 tables, RLS, GRANTs).
- Migrate data (if dump provided).
- Redeploy 8 Edge Functions.
- Verify secrets (CRON_SECRET, LOVABLE_API_KEY, Google OAuth).
- Execute full regression suite and live verification.

## Steps
1. **Fix Build Errors**: Resolved `Uint8Array` type mismatch in `src/test/encoding.test.ts`. [COMPLETED]
2. **Configuration Update**: 
   - Update `.env` with new `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
   - Update `supabase/config.toml` with the new `project_id`.
   - Clean up hardcoded old project references in `supabase/functions/download-extension/index.ts`.
3. **Database Migration**:
   - Re-run all 30 migrations from `supabase/migrations/` against the new project.
   - Re-apply security hardening (GRANTs, SECURITY DEFINER functions).
4. **Data Import**:
   - Import user data once the dump is provided.
   - Verify row counts and FK integrity.
5. **Edge Function Deployment**:
   - Deploy: `chat`, `download-extension`, `google-assistant-webhook`, `multimodal-chat`, `process-notification`, `process-reminders`, `process-statement`, `sync-calendar`.
   - Configure secrets: `CRON_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `LOVABLE_API_KEY`.
6. **Live Verification**:
   - Test Auth flow (Signup/Login/Reset).
   - Verify Edge Functions with `curl` (security + functionality).
   - Run full regression: Account creation, credit card logic, installment projection, BB TXT upload (accent handling), and privacy controls.
   - Check for any leftover old project references.
