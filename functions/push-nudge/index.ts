// True Bearing — push-nudge
// Sends lock-screen reminders. Two ways in:
//  • Hourly from the database schedule (02_reminders_cron.sql) with header x-cron-secret
//  • From the app's "Send a test" button, signed in as you
// Rules (in your time zone): 19:00 daily if tasks are due and nothing is ticked;
// Sunday 18:00 weekly review (+ a "keeps slipping" alert); last day of month 18:00 scorecard.
// Settings: turn "Verify JWT" OFF — this function checks the caller itself.
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:you@...), CRON_SECRET
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function localParts(tz: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" });
  const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  const last = new Date(Date.UTC(+p.year, +p.month, 0)).getUTCDate();
  return { date, hour: +p.hour, weekday: p.weekday, lastDay: +p.day === last, month: `${p.year}-${p.month}` };
}
function weekStart(date: string) {
  const d = new Date(date + "T00:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT")!, Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);

    const cronOk = req.headers.get("x-cron-secret") && req.headers.get("x-cron-secret") === Deno.env.get("CRON_SECRET");
    let testUser: string | null = null;
    if (!cronOk) {
      const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
      const { data: u } = await admin.auth.getUser(jwt);
      if (!u?.user) return reply({ error: "Not allowed" }, 401);
      testUser = u.user.id;
    }

    const send = async (uid: string, msg: { title: string; body: string; tag: string; url?: string }) => {
      const { data: subs } = await admin.from("push_subscriptions").select("*").eq("user_id", uid);
      let sent = 0, failed = 0; const why: string[] = [];
      await Promise.all((subs || []).map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify(msg), { TTL: 86400, urgency: "high" });
          sent++;
        } catch (e: any) {
          failed++;
          const code = e?.statusCode;
          why.push(String(code || e?.message));
          if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
          else await admin.from("push_subscriptions").update({ last_error: String(code || e?.message).slice(0, 200) }).eq("id", s.id);
        }
      }));
      return { sent, failed, phones: (subs || []).length, why };
    };
    // Send once per key, ever (dedupe across the hourly runs)
    const once = async (uid: string, key: string) => {
      const { error } = await admin.from("notification_log").insert({ user_id: uid, key });
      return !error;
    };

    if (testUser) {
      const r = await send(testUser, { title: "True Bearing", body: "Reminders are working. This is how your 7pm nudge will arrive.", tag: "tb-test", url: "./#today" });
      return reply(r);
    }

    // ---- Hourly run: everyone with a phone registered ----
    const { data: users } = await admin.from("push_subscriptions").select("user_id");
    const uids = [...new Set((users || []).map((x) => x.user_id))];
    const results: Record<string, unknown> = {};
    for (const uid of uids) {
      const { data: st } = await admin.from("user_settings").select("tz,data").eq("user_id", uid).maybeSingle();
      const tz = st?.tz || "Africa/Harare";
      const prefs = st?.data?.reminders || {};
      const L = localParts(tz);
      const out: string[] = [];

      // Daily 19:00 — only if something is due and nothing was ticked today
      if (L.hour === 19 && prefs.daily !== false) {
        const { data: due } = await admin.from("tasks").select("id,status,done_at,due_date,goal_id").eq("user_id", uid).lte("due_date", L.date);
        const open = (due || []).filter((t) => t.status === "open" && t.due_date === L.date);
        const tickedToday = (due || []).some((t) => t.status === "done" && t.done_at && new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(t.done_at)) === L.date);
        if (open.length && !tickedToday && await once(uid, `daily:${L.date}`)) {
          await send(uid, { title: "Nothing ticked today", body: `${open.length} task${open.length > 1 ? "s" : ""} still open. Tick what's done, or move it to tomorrow.`, tag: "tb-daily", url: "./#today" });
          out.push("daily");
        }
      }

      // Sunday 18:00 — weekly review, plus slipping tasks
      if (L.weekday === "Sun" && L.hour === 18 && prefs.weekly !== false) {
        const ws = weekStart(L.date);
        const { data: wk } = await admin.from("tasks").select("status,move_count,title").eq("user_id", uid).gte("due_date", ws).lte("due_date", L.date);
        const done = (wk || []).filter((t) => t.status === "done").length;
        const open = (wk || []).filter((t) => t.status === "open").length;
        if ((wk || []).length && await once(uid, `weekly:${L.date}`)) {
          await send(uid, { title: "How did this week go?", body: `${done} of ${done + open} done.${open ? ` ${open} to sort out — about 2 minutes.` : " Clean sweep!"}`, tag: "tb-weekly", url: "./#review" });
          out.push("weekly");
        }
        const { data: slip } = await admin.from("tasks").select("title,move_count").eq("user_id", uid).eq("status", "open").gte("move_count", 3).order("move_count", { ascending: false }).limit(1);
        if (slip?.length && await once(uid, `slip:${L.date}`)) {
          await send(uid, { title: `"${slip[0].title}" has moved ${slip[0].move_count} times`, body: "What's actually blocking it? Open the review to sort it out.", tag: "tb-slip", url: "./#review" });
          out.push("slip");
        }
      }

      // Last day of the month 18:00 — scorecard
      if (L.lastDay && L.hour === 18 && prefs.monthly !== false) {
        const { data: months } = await admin.from("goals").select("title,status,due_date").eq("user_id", uid).eq("level", "month").gte("due_date", L.month + "-01").lte("due_date", L.date);
        if (months?.length && await once(uid, `monthly:${L.month}`)) {
          const d = months.filter((m) => m.status === "done").length;
          await send(uid, { title: "Month-end scorecard", body: `${d} of ${months.length} month goal${months.length > 1 ? "s" : ""} done. Open True Bearing to see how the year looks.`, tag: "tb-monthly", url: "./#goals" });
          out.push("monthly");
        }
      }
      results[uid.slice(0, 8)] = out;
    }
    return reply({ ok: true, users: uids.length, results });
  } catch (e) {
    return reply({ error: String((e as Error).message || e) }, 500);
  }
});
