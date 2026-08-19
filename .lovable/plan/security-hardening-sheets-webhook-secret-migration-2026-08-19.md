# Security Hardening: Sheets Webhook Secret Migration

Isolate the `CRON_SECRET` by implementing a dedicated `SHEETS_WEBHOOK_SECRET`. This prevents a leak in the Google Apps Script environment from compromising other critical system functions like reminders or Google Assistant integrations.`SHEETS_WEBHOOK_SECRET`. This prevents a leak in the Google Apps Script environment from compromising other critical system functions like reminders or Google Assistant integrations.

## User Review Requiredquired

> [!IMPORTANT]
>
> - A new secret `SHEETS_WEBHOOK_SECRET` has been registered. You must provide its value via the backend configuration (Settings > Secrets).
> - You will need to update your Google Apps Script script properties with this new secret value.

## Proposed Changes

### Backend (Edge Functions)

- **sheets-sync/index.ts**: 
  - Change authorization logic in the `webhook` action to check for `SHEETS_WEBHOOK_SECRET` instead of `CRON_SECRET`.
  - Keep `CRON_SECRET` usage for the `sync` action if called by a scheduler (internal trust).
- **Security Audit**:
  - Verify `process-reminders/index.ts` and `google-assistant-webhook/index.ts` still use `CRON_SECRET` and remain secure/unaffected.

### Integration (Google App

- **google_sheets_apps_script.js**:
  - Refactor to use `PropertiesService.getScriptProperties()` to retrieve the webhook secret rather than hardcoding it.ardcoding it.
  - Update documentation in the script comments to guide the user on setting up script properties.

## Technical Details

- **Environment Variable**: `SHEETS_WEBHOOK_SECRET` (New)
- **Header**: `x-webhook-secret`
- **Google Apps Script**: Uses `PropertiesServicepertiesService` which is a secure server-side storage for secrets within the Google environment, preventing them from being exposed in the client-side sheet or script editor UI if shared with "Viewer" access (though Editors can still see it, it's better than plain text).oogle environment, preventing them from being exposed in the client-side sheet or script editor UI if shared with "Viewer" access (though Editors can still see it, it's better than plain text).