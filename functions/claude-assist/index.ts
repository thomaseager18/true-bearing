// True Bearing — claude-assist
// Asks Claude to: draft the 12 months of a year goal, draft the weeks and tasks
// of a month, or break a stuck task into smaller steps.
// Settings: "Verify JWT" ON (default).
// Secrets needed: ANTHROPIC_API_KEY  (optional: CLAUDE_MODEL, CLAUDE_DAILY_LIMIT)
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SYSTEM = `You help one person plan goals in an app called True Bearing.
The app's purpose: help people reach the goals they set, and hold them accountable.
Be practical and specific to the person's goal. Plain English, short titles (under 60 characters).
Never invent figures the person didn't give unless asked to estimate; use their numbers.
Reply with ONE JSON object only, no other text.`;

function prompt(mode: string, d: any): string {
  if (mode === "draft_months") {
    return `Draft the 12 monthly goals for this year goal.
5-year goal: ${JSON.stringify(d.five)}
Year goal: ${JSON.stringify(d.year)}
Year: ${d.yearNum}
Their monthly numbers (may be partial): ${JSON.stringify(d.numbers || {})}
If the goal is about income from units (houses, rentals, clients), each month should add a number of units,
and income from a unit starts the month AFTER it is finished. Choose a steady pace that reaches the year target.
Return: {"months":[{"month":"YYYY-MM","title":"...","units":number|null,"unit_income":number|null}], "note":"one sentence on the pace"}`;
  }
  if (mode === "draft_weeks") {
    return `Break this month goal into weeks, each with 2-4 concrete tasks that make the week happen.
Bigger picture: ${JSON.stringify(d.chain)}
Month goal: ${JSON.stringify(d.month)}
The month runs ${d.start} to ${d.end}. Use exactly these week ranges: ${JSON.stringify(d.weeks)}
Return: {"weeks":[{"title":"...","tasks":["...","..."]}]}  (same number and order as the week ranges)`;
  }
  if (mode === "unblock") {
    return `This task keeps slipping. Help break it into 2-5 smaller steps that get around the blocker.
Task: ${JSON.stringify(d.task)}
It serves: ${JSON.stringify(d.chain)}
Times moved: ${d.moves}
What's blocking it: ${JSON.stringify(d.blocker)}  More detail: ${JSON.stringify(d.note || "")}
Return: {"advice":"one or two sentences","steps":["...","..."]}`;
  }
  throw new Error("Unknown mode");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user) return reply({ error: "Not signed in" }, 401);

    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return reply({ error: "Claude isn't set up yet: add ANTHROPIC_API_KEY in Supabase Edge Function secrets." }, 500);

    // Simple daily limit so a bug can't run up a bill
    const limit = Number(Deno.env.get("CLAUDE_DAILY_LIMIT") || 60);
    const day = new Date().toISOString().slice(0, 10);
    const { count } = await admin.from("notification_log").select("*", { count: "exact", head: true })
      .eq("user_id", u.user.id).like("key", `claude:${day}:%`);
    if ((count || 0) >= limit) return reply({ error: `Daily Claude limit reached (${limit}). Try again tomorrow.` }, 429);
    await admin.from("notification_log").insert({ user_id: u.user.id, key: `claude:${day}:${crypto.randomUUID()}` });

    const { mode, data } = await req.json();
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-5-5",
        max_tokens: 2500,
        system: SYSTEM,
        messages: [{ role: "user", content: prompt(mode, data) }],
      }),
    });
    const j = await r.json();
    if (!r.ok) return reply({ error: "Claude: " + (j?.error?.message || r.status) }, 502);
    const text = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return reply({ error: "Claude's answer wasn't in the expected format. Try again." }, 502);
    return reply({ ok: true, result: JSON.parse(m[0]) });
  } catch (e) {
    return reply({ error: String((e as Error).message || e) }, 500);
  }
});
