import { corsHeaders, json } from "../_shared/cors.ts";
import { darajaAccessToken } from "../_shared/daraja.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { config } = await darajaAccessToken();
    return json({
      configured: true,
      environment: config.environment,
      shortcode_configured: true,
    });
  } catch (error) {
    return json({ configured: false, error: error instanceof Error ? error.message : "Configuration unavailable" }, 500);
  }
});
