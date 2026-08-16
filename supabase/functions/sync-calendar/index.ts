import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";

// Refresh Google access token using refresh_token
async function refreshGoogleToken(refreshToken: string): Promise<{ access_token: string; expires_in: number } | null> {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  if (!clientId || !clientSecret || !refreshToken) return null;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    console.error("Token refresh failed:", await res.text());
    return null;
  }
  return await res.json();
}

// Get valid Google access token for a user
async function getGoogleAccessToken(supabaseAdmin: Record<string, unknown>, userId: string): Promise<string | null> {
  const { data: tokens } = await supabaseAdmin
    .from("google_tokens")
    .select("*")
    .eq("user_id", userId)
    .single();

  if (!tokens) return null;

  // Check if token is still valid (with 5 min buffer)
  if (tokens.expires_at && new Date(tokens.expires_at) > new Date(Date.now() + 5 * 60 * 1000)) {
    return tokens.access_token;
  }

  // Refresh the token
  if (!tokens.refresh_token) return null;
  const refreshed = await refreshGoogleToken(tokens.refresh_token);
  if (!refreshed) return null;

  // Update stored token
  await supabaseAdmin
    .from("google_tokens")
    .update({
      access_token: refreshed.access_token,
      expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
    })
    .eq("user_id", userId);

  return refreshed.access_token;
}

// Create event in Google Calendar
async function createGoogleEvent(accessToken: string, event: {
  title: string;
  description?: string;
  location?: string;
  startTime: string;
  endTime?: string;
  reminderMinutes?: number[];
}) {
  const start = new Date(event.startTime);
  const end = event.endTime ? new Date(event.endTime) : new Date(start.getTime() + 60 * 60 * 1000);

  const reminders = event.reminderMinutes?.length
    ? {
        useDefault: false,
        overrides: event.reminderMinutes.map((m) => ({ method: "popup", minutes: m })),
      }
    : {
        useDefault: false,
        overrides: [
          { method: "popup", minutes: 30 },
          { method: "popup", minutes: 1440 },
        ],
      };

  const body = {
    summary: event.title,
    description: event.description || "",
    location: event.location || "",
    start: { dateTime: start.toISOString(), timeZone: "America/Sao_Paulo" },
    end: { dateTime: end.toISOString(), timeZone: "America/Sao_Paulo" },
    reminders,
  };

  const res = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary/events`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error("Google Calendar create error:", err);
    throw new Error(`Google Calendar API error: ${res.status}`);
  }

  return await res.json();
}

// Update event in Google Calendar
async function updateGoogleEvent(accessToken: string, googleEventId: string, event: {
  title: string;
  description?: string;
  location?: string;
  startTime: string;
  endTime?: string;
}) {
  const start = new Date(event.startTime);
  const end = event.endTime ? new Date(event.endTime) : new Date(start.getTime() + 60 * 60 * 1000);

  const body = {
    summary: event.title,
    description: event.description || "",
    location: event.location || "",
    start: { dateTime: start.toISOString(), timeZone: "America/Sao_Paulo" },
    end: { dateTime: end.toISOString(), timeZone: "America/Sao_Paulo" },
  };

  const res = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary/events/${googleEventId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    console.error("Google Calendar update error:", await res.text());
    throw new Error(`Google Calendar update error: ${res.status}`);
  }
  return await res.json();
}

// Delete event from Google Calendar
async function deleteGoogleEvent(accessToken: string, googleEventId: string) {
  const res = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary/events/${googleEventId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 404) {
    console.error("Google Calendar delete error:", await res.text());
  }
}

// Pull events from Google Calendar
async function pullGoogleEvents(accessToken: string, timeMin: string, timeMax: string) {
  const params = new URLSearchParams({
    timeMin,
    timeMax,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
  });

  const res = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary/events?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    console.error("Google Calendar list error:", await res.text());
    throw new Error(`Google Calendar list error: ${res.status}`);
  }

  const data = await res.json();
  return data.items || [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // User-level client for RLS
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    // Service role client for token management
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { action } = body;

    // Get Google access token
    const accessToken = await getGoogleAccessToken(supabaseAdmin, user.id);
    if (!accessToken) {
      return new Response(
        JSON.stringify({ error: "Google Calendar não conectado. Ative nas Configurações." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let result: Record<string, unknown> = {};

    switch (action) {
      case "push": {
        // Create event in Google Calendar and save google_event_id
        const { eventId, title, description, location, startTime, endTime, reminderMinutes } = body;
        const gcalEvent = await createGoogleEvent(accessToken, {
          title, description, location, startTime, endTime, reminderMinutes,
        });

        // Update our event with the Google Calendar ID
        if (eventId && gcalEvent.id) {
          await supabase
            .from("events")
            .update({ google_event_id: gcalEvent.id })
            .eq("id", eventId);
        }

        result = { success: true, googleEventId: gcalEvent.id };
        break;
      }

      case "update": {
        const { googleEventId, title, description, location, startTime, endTime } = body;
        if (!googleEventId) throw new Error("googleEventId obrigatório");
        await updateGoogleEvent(accessToken, googleEventId, { title, description, location, startTime, endTime });
        result = { success: true };
        break;
      }

      case "delete": {
        const { googleEventId } = body;
        if (googleEventId) {
          await deleteGoogleEvent(accessToken, googleEventId);
        }
        result = { success: true };
        break;
      }

      case "pull": {
        // Pull events from Google Calendar and sync to our DB
        const now = new Date();
        const timeMin = body.timeMin || new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const timeMax = body.timeMax || new Date(now.getFullYear(), now.getMonth() + 2, 0).toISOString();

        const gcalEvents = await pullGoogleEvents(accessToken, timeMin, timeMax);

        // Get existing events with google_event_id
        const { data: existingEvents = [] } = await supabase
          .from("events")
          .select("id, google_event_id")
          .eq("user_id", user.id);

        const existingGoogleIds = new Set((existingEvents || []).map((e) => e.google_event_id).filter(Boolean));

        let imported = 0;
        let skipped = 0;

        for (const ge of gcalEvents) {
          if (existingGoogleIds.has(ge.id)) {
            skipped++;
            continue;
          }

          const startDt = ge.start?.dateTime || ge.start?.date;
          const endDt = ge.end?.dateTime || ge.end?.date;
          if (!startDt) continue;

          await supabase.from("events").insert({
            user_id: user.id,
            title: ge.summary || "Sem título",
            description: ge.description || null,
            location: ge.location || null,
            start_time: startDt,
            end_time: endDt || null,
            google_event_id: ge.id,
          });
          imported++;
        }

        result = { success: true, imported, skipped, total: gcalEvents.length };
        break;
      }

      case "store_tokens": {
        // Store Google tokens after OAuth
        const { accessToken: at, refreshToken: rt, expiresIn } = body;
        const expiresAt = expiresIn
          ? new Date(Date.now() + expiresIn * 1000).toISOString()
          : null;

        const { data: existing } = await supabaseAdmin
          .from("google_tokens")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();

        if (existing) {
          await supabaseAdmin.from("google_tokens").update({
            access_token: at,
            refresh_token: rt || undefined,
            expires_at: expiresAt,
            scopes: "calendar.events https://www.googleapis.com/auth/spreadsheets",
          }).eq("user_id", user.id);
        } else {
          await supabaseAdmin.from("google_tokens").insert({
            user_id: user.id,
            access_token: at,
            refresh_token: rt,
            expires_at: expiresAt,
            scopes: "calendar.events https://www.googleapis.com/auth/spreadsheets",
          });
        }

        // Enable calendar sync
        await supabase.from("profiles").update({ calendar_sync_enabled: true }).eq("id", user.id);

        result = { success: true };
        break;
      }

      default:
        return new Response(JSON.stringify({ error: `Ação desconhecida: ${action}` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const err = error as Error;
    console.error("sync-calendar error:", err);
    return new Response(
      JSON.stringify({ error: error.message || "Erro ao sincronizar calendário" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
