// True Bearing — store-google-token
// Saves the Google "refresh token" you get when you sign in with Google,
// so the calendar-sync function can reach your calendar later.
// The token goes into a private table the app itself can never read.
// Settings: "Verify JWT" ON (default).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user) return reply({ error: "Not signed in" }, 401);

    const { refresh_token } = await req.json().catch(() => ({}));
    if (!refresh_token || typeof refresh_token !== "string" || refresh_token.length < 20) {
      return reply({ error: "No Google refresh token was sent. Sign out and sign in with Google again." }, 400);
    }
    const { error } = await admin.from("google_tokens").upsert(
      { user_id: u.user.id, refresh_token, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    if (error) return reply({ error: error.message }, 500);
    return reply({ ok: true });
  } catch (e) {
    return reply({ error: String((e as Error).message || e) }, 500);
  }
});
