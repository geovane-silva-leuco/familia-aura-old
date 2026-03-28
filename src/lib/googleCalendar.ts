import { supabase } from '@/integrations/supabase/client';

/**
 * Store Google Calendar tokens after OAuth and sync events
 */
export async function storeGoogleTokensAndSync() {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    // provider_token and provider_refresh_token are available right after OAuth
    const providerToken = session.provider_token;
    const providerRefreshToken = session.provider_refresh_token;

    if (!providerToken) {
      console.log('[Calendar] No provider token available');
      return;
    }

    console.log('[Calendar] Storing Google tokens...');

    const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
    const res = await fetch(
      `https://${projectId}.supabase.co/functions/v1/sync-calendar`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          action: 'store_tokens',
          accessToken: providerToken,
          refreshToken: providerRefreshToken,
          expiresIn: 3600,
        }),
      }
    );

    if (res.ok) {
      console.log('[Calendar] Google tokens stored successfully');
    } else {
      console.error('[Calendar] Failed to store tokens:', await res.text());
    }
  } catch (err) {
    console.error('[Calendar] Error storing tokens:', err);
  }
}

/**
 * Push a local event to Google Calendar
 */
export async function pushEventToGoogle(eventId: string, event: {
  title: string;
  description?: string | null;
  location?: string | null;
  start_time: string;
  end_time?: string | null;
  reminderMinutes?: number[];
}) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;

    const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
    const res = await fetch(
      `https://${projectId}.supabase.co/functions/v1/sync-calendar`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          action: 'push',
          eventId,
          title: event.title,
          description: event.description || '',
          location: event.location || '',
          startTime: event.start_time,
          endTime: event.end_time || null,
          reminderMinutes: event.reminderMinutes || [30, 1440],
        }),
      }
    );

    const data = await res.json();
    if (!res.ok) {
      console.error('[Calendar] Push failed:', data.error);
      return null;
    }
    return data.googleEventId;
  } catch (err) {
    console.error('[Calendar] Push error:', err);
    return null;
  }
}

/**
 * Pull events from Google Calendar
 */
export async function pullEventsFromGoogle(timeMin?: string, timeMax?: string) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;

    const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
    const res = await fetch(
      `https://${projectId}.supabase.co/functions/v1/sync-calendar`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action: 'pull', timeMin, timeMax }),
      }
    );

    const data = await res.json();
    if (!res.ok) {
      console.error('[Calendar] Pull failed:', data.error);
      return null;
    }
    return data;
  } catch (err) {
    console.error('[Calendar] Pull error:', err);
    return null;
  }
}

/**
 * Delete a Google Calendar event
 */
export async function deleteGoogleCalendarEvent(googleEventId: string) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
    await fetch(
      `https://${projectId}.supabase.co/functions/v1/sync-calendar`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action: 'delete', googleEventId }),
      }
    );
  } catch (err) {
    console.error('[Calendar] Delete error:', err);
  }
}
