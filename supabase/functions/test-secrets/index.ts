import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET");
  const requestSecret = req.headers.get("x-cron-secret");
  
  return new Response(JSON.stringify({ 
    cronSecretSet: !!cronSecret,
    match: cronSecret === requestSecret,
    received: requestSecret
  }), { headers: { "Content-Type": "application/json" } });
});
