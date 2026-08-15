---
name: Supabase Migration and Hardening
description: Plan for migrating the Aura system to a new Supabase project and verifying end-to-end functionality.
type: feature
---

# Supabase Migration and Verification Plan

## 1. Environment Configuration
- Update `.env` with the new Supabase credentials (URL, Project ID, and Anon Key).
- Update `supabase/config.toml` with the new `project_id`.
- Remove hardcoded credentials from `supabase/functions/download-extension/index.ts`.
- Refactor `src/components/finance/StatementUpload.tsx` and `src/lib/googleCalendar.ts` to use environment variables instead of manual URL construction where possible, ensuring they point to the new project.

## 2. Schema and Security Replay
- Execute all 30 migrations from `supabase/migrations/` in chronological order against the new project.
- Verify that:
    - 22 tables are created with correct schemas.
    - All RLS policies are active.
    - GRANT/REVOKE statements have been applied to lock down `public` and `anon` access.
    - SECURITY DEFINER functions (like user profile creation) are correctly restricted.

## 3. Data Migration
- Import the user-provided data dump into the new project.
- Sequence the import to respect foreign key constraints (Profiles -> Accounts/Groups -> Transactions/Reminders).
- Perform a row-count audit to ensure zero data loss.
- Migrate Supabase Auth identities (if provided) or confirm user re-signup flow triggers profile creation correctly.

## 4. Edge Function Deployment
- Deploy the 8 Edge Functions: `chat`, `download-extension`, `google-assistant-webhook`, `multimodal-chat`, `process-notification`, `process-reminders`, `process-statement`, `sync-calendar`.
- Set the necessary secrets in the new project:
    - `CRON_SECRET`
    - `GOOGLE_CLIENT_ID`
    - `GOOGLE_CLIENT_SECRET`
    - `LOVABLE_API_KEY`

## 5. Live Verification (QA)
- **Auth**: Test signup, login, and profile creation.
- **Security**: Curl `process-reminders` and `google-assistant-webhook` to verify `x-cron-secret` protection.
- **Finance Flow**: Account creation, credit card closing day logic, and installment purchase projections.
- **Data Integrity**: Upload a BB TXT file and verify encoding/mojibake handling.
- **Privacy**: Mark a transaction as private and verify RLS isolation between group members.
- **Integration**: Sync a calendar event with Google Calendar.
- **Build**: Run `npm run build` and `npm run test` against the live backend schema.
