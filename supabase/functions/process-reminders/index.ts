import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Shared secret check for cron/scheduler
  // Note: This secret must be set in Supabase Edge Function secrets (CRON_SECRET)
  // and passed by whatever scheduler/cron calls this function in the "x-cron-secret" header.
  const cronSecret = Deno.env.get("CRON_SECRET");
  const requestSecret = req.headers.get("x-cron-secret");

  if (!cronSecret || requestSecret !== cronSecret) {
    console.error("Unauthorized cron request");
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const now = new Date().toISOString();

    // Fetch due reminders (remind_at <= now, is_active, not yet triggered or recurrent)
    const { data: dueReminders, error } = await supabase
      .from("reminders")
      .select("*")
      .eq("is_active", true)
      .lte("remind_at", now)
      .order("remind_at", { ascending: true })
      .limit(100);

    if (error) {
      console.error("Error fetching reminders:", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const processed: string[] = [];

    for (const reminder of (dueReminders || [])) {
      // Skip if already triggered recently (within last minute) for non-recurrent
      if (reminder.last_triggered_at && !reminder.recurrence) {
        continue;
      }

      // For recurrent reminders, skip if triggered within last 55 minutes (prevent double-fire)
      if (reminder.last_triggered_at && reminder.recurrence) {
        const lastTriggered = new Date(reminder.last_triggered_at).getTime();
        const fiftyFiveMinAgo = Date.now() - 55 * 60 * 1000;
        if (lastTriggered > fiftyFiveMinAgo) continue;
      }

      // Create a notification message in the user's chat
      const notificationText = `🔔 **Lembrete:** ${reminder.title}${reminder.description ? `\n${reminder.description}` : ''}`;

      await supabase.from("messages").insert({
        user_id: reminder.user_id,
        content: notificationText,
        role: "assistant",
        intent: "agenda",
        folder_id: null,
      });

      // Log the activity
      await supabase.from("activity_logs").insert({
        user_id: reminder.user_id,
        action_type: "reminder_triggered",
        entity_type: "reminder",
        entity_id: reminder.id,
        source: "cron",
        details: { title: reminder.title, recurrence: reminder.recurrence },
      });

      if (reminder.recurrence) {
        // Recurrent: update last_triggered_at and calculate next remind_at
        const nextRemindAt = calculateNextOccurrence(reminder.recurrence, new Date());
        await supabase
          .from("reminders")
          .update({
            last_triggered_at: now,
            remind_at: nextRemindAt.toISOString(),
            updated_at: now,
          })
          .eq("id", reminder.id);
      } else {
        // One-time: mark as inactive
        await supabase
          .from("reminders")
          .update({
            is_active: false,
            last_triggered_at: now,
            updated_at: now,
          })
          .eq("id", reminder.id);
      }

      processed.push(reminder.id);
    }

    console.log(`Processed ${processed.length} reminders`);

    return new Response(
      JSON.stringify({ processed: processed.length, ids: processed }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("process-reminders error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

/**
 * Calculate next occurrence from a cron expression.
 * Supports: minute hour dayOfMonth month dayOfWeek
 * Simple parser for common patterns.
 */
function calculateNextOccurrence(cron: string, from: Date): Date {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) {
    // Fallback: add 24 hours
    return new Date(from.getTime() + 24 * 60 * 60 * 1000);
  }

  const [minStr, hourStr, domStr, monStr, dowStr] = parts;
  const minute = minStr === "*" ? from.getMinutes() : parseInt(minStr);
  const hour = hourStr === "*" ? from.getHours() : parseInt(hourStr);

  const next = new Date(from);
  next.setSeconds(0, 0);
  next.setMinutes(minute);
  next.setHours(hour);

  // Day of month specific (e.g., "0 8 5 * *" = every 5th at 8am)
  if (domStr !== "*") {
    const dom = parseInt(domStr);
    next.setDate(dom);
    if (next <= from) {
      next.setMonth(next.getMonth() + 1);
      next.setDate(dom);
    }
    return next;
  }

  // Day of week specific (e.g., "0 9 * * 1" = every Monday at 9am)
  if (dowStr !== "*") {
    const dow = parseInt(dowStr); // 0=Sun, 1=Mon, ...
    const currentDow = next.getDay();
    let daysAhead = dow - currentDow;
    if (daysAhead <= 0) daysAhead += 7;
    if (daysAhead === 0 && next <= from) daysAhead = 7;
    next.setDate(next.getDate() + daysAhead);
    return next;
  }

  // Default: next day at same time
  if (next <= from) {
    next.setDate(next.getDate() + 1);
  }

  return next;
}
