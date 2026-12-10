// True Bearing — calendar-sync
// 1. Pulls ticks you made in Google Tasks back into True Bearing.
// 2. Puts each week goal into Google Calendar as an all-day block.
// 3. Puts each open task into a Google Tasks list called "True Bearing".
// 4. Returns today's calendar events for the Today screen.
// Settings: "Verify JWT" ON (default).
// Secrets needed: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const CAL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const TASKS = "https://tasks.googleapis.com/tasks/v1";

function addDays(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function todayIn(tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const log: string[] = [];
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user) return reply({ error: "Not signed in" }, 401);
    const uid = u.user.id;

    const { data: tok } = await admin.from("google_tokens").select("*").eq("user_id", uid).maybeSingle();
    if (!tok) return reply({ error: "Google Calendar isn't connected. In More, tap 'Connect Google Calendar' and sign in with Google." }, 400);

    // Swap the long-lived refresh token for a short-lived access token
    const tr = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
        client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
        refresh_token: tok.refresh_token,
        grant_type: "refresh_token",
      }),
    });
    const tj = await tr.json();
    if (!tr.ok) {
      if (tj.error === "invalid_grant") {
        await admin.from("google_tokens").delete().eq("user_id", uid);
        return reply({ error: "Google access has expired. In More, tap 'Connect Google Calendar' to sign in again." }, 400);
      }
      return reply({ error: "Google refused the key: " + (tj.error_description || tj.error) }, 400);
    }
    const g = { Authorization: "Bearer " + tj.access_token, "Content-Type": "application/json" };
    const gfetch = async (url: string, init: RequestInit = {}) => {
      const r = await fetch(url, { ...init, headers: g });
      if (r.status === 204) return { ok: true, status: 204, body: null };
      const body = await r.json().catch(() => null);
      return { ok: r.ok, status: r.status, body };
    };

    const { data: settings } = await admin.from("user_settings").select("tz").eq("user_id", uid).maybeSingle();
    const tz = settings?.tz || "Africa/Harare";

    // Make sure the "True Bearing" task list exists
    let listId = tok.tasklist_id as string | null;
    if (listId) {
      const chk = await gfetch(`${TASKS}/users/@me/lists/${listId}`);
      if (!chk.ok) listId = null;
    }
    if (!listId) {
      const mk = await gfetch(`${TASKS}/users/@me/lists`, { method: "POST", body: JSON.stringify({ title: "True Bearing" }) });
      if (!mk.ok) return reply({ error: "Couldn't create the Google Tasks list: " + JSON.stringify(mk.body?.error?.message || mk.status) }, 400);
      listId = mk.body.id;
      await admin.from("google_tokens").update({ tasklist_id: listId }).eq("user_id", uid);
    }

    const now = new Date().toISOString();
    let pulled = 0, events = 0, tasksPushed = 0;

    // ---- 1. Pull completions from Google Tasks ----
    const { data: openTasks } = await admin.from("tasks").select("id,gtask_id").eq("user_id", uid).eq("status", "open").not("gtask_id", "is", null);
    const byGid = new Map((openTasks || []).map((t) => [t.gtask_id, t.id]));
    if (byGid.size) {
      let pageToken = "";
      for (let page = 0; page < 5; page++) {
        const r = await gfetch(`${TASKS}/lists/${listId}/tasks?showCompleted=true&showHidden=true&maxResults=100${pageToken ? "&pageToken=" + pageToken : ""}`);
        if (!r.ok) { log.push("pull failed " + r.status); break; }
        for (const it of r.body.items || []) {
          if (it.status === "completed" && byGid.has(it.id)) {
            await admin.from("tasks").update({ status: "done", done_at: it.completed || now, updated_at: now, gsynced_at: now }).eq("id", byGid.get(it.id));
            pulled++;
          }
        }
        if (!r.body.nextPageToken) break;
        pageToken = r.body.nextPageToken;
      }
    }

    // ---- 2. Week goals → all-day calendar blocks ----
    const { data: goals } = await admin.from("goals").select("*").eq("user_id", uid);
    const gmap = new Map((goals || []).map((x) => [x.id, x]));
    const chain = (id: string | null) => {
      const names: string[] = [];
      let cur = id ? gmap.get(id) : null;
      while (cur) { names.unshift(cur.title); cur = cur.parent_id ? gmap.get(cur.parent_id) : null; }
      return names.join(" › ");
    };
    for (const w of (goals || []).filter((x) => x.level === "week")) {
      const changed = !w.gsynced_at || new Date(w.updated_at) > new Date(w.gsynced_at);
      if (!changed) continue;
      if (w.status === "cancelled") {
        if (w.gcal_event_id) await gfetch(`${CAL}/${w.gcal_event_id}`, { method: "DELETE" });
        await admin.from("goals").update({ gcal_event_id: null, gsynced_at: now }).eq("id", w.id);
        continue;
      }
      if (!w.start_date || !w.due_date) continue;
      const body = {
        summary: `${w.status === "done" ? "✓ " : ""}TB · ${w.title}`,
        description: "True Bearing week goal\n" + chain(w.parent_id),
        start: { date: w.start_date },
        end: { date: addDays(w.due_date, 1) },
        transparency: "transparent",
      };
      let r = w.gcal_event_id
        ? await gfetch(`${CAL}/${w.gcal_event_id}`, { method: "PATCH", body: JSON.stringify(body) })
        : await gfetch(CAL, { method: "POST", body: JSON.stringify(body) });
      if (!r.ok && w.gcal_event_id && (r.status === 404 || r.status === 410)) {
        r = await gfetch(CAL, { method: "POST", body: JSON.stringify(body) });
      }
      if (r.ok) {
        await admin.from("goals").update({ gcal_event_id: r.body?.id || w.gcal_event_id, gsynced_at: now }).eq("id", w.id);
        events++;
      } else log.push(`event "${w.title}": ${r.status} ${r.body?.error?.message || ""}`);
    }

    // ---- 3. Tasks → Google Tasks ----
    const { data: tasks } = await admin.from("tasks").select("*").eq("user_id", uid);
    for (const t of tasks || []) {
      const changed = !t.gsynced_at || new Date(t.updated_at) > new Date(t.gsynced_at);
      if (!changed) continue;
      if (t.status === "cancelled") {
        if (t.gtask_id) await gfetch(`${TASKS}/lists/${listId}/tasks/${t.gtask_id}`, { method: "DELETE" });
        await admin.from("tasks").update({ gtask_id: null, gsynced_at: now }).eq("id", t.id);
        continue;
      }
      if (t.status === "done" && !t.gtask_id) {
        await admin.from("tasks").update({ gsynced_at: now }).eq("id", t.id);
        continue;
      }
      const parent = t.goal_id ? gmap.get(t.goal_id) : null;
      const body: Record<string, unknown> = {
        title: t.title + (t.due_time ? ` (${t.due_time})` : ""),
        notes: parent ? "For: " + chain(t.goal_id) : "True Bearing",
        status: t.status === "done" ? "completed" : "needsAction",
      };
      if (t.due_date) body.due = t.due_date + "T00:00:00.000Z";
      let r = t.gtask_id
        ? await gfetch(`${TASKS}/lists/${listId}/tasks/${t.gtask_id}`, { method: "PATCH", body: JSON.stringify(body) })
        : await gfetch(`${TASKS}/lists/${listId}/tasks`, { method: "POST", body: JSON.stringify(body) });
      if (!r.ok && t.gtask_id && r.status === 404) {
        r = await gfetch(`${TASKS}/lists/${listId}/tasks`, { method: "POST", body: JSON.stringify(body) });
      }
      if (r.ok) {
        await admin.from("tasks").update({ gtask_id: r.body?.id || t.gtask_id, gsynced_at: now }).eq("id", t.id);
        tasksPushed++;
      } else log.push(`task "${t.title}": ${r.status} ${r.body?.error?.message || ""}`);
    }

    // ---- 4. Today's events for the Today screen ----
    const day = todayIn(tz);
    const ev = await gfetch(`${CAL}?singleEvents=true&orderBy=startTime&timeZone=${encodeURIComponent(tz)}&timeMin=${encodeURIComponent(new Date(Date.parse(day + "T00:00:00Z") - 14 * 3600e3).toISOString())}&timeMax=${encodeURIComponent(new Date(Date.parse(day + "T00:00:00Z") + 38 * 3600e3).toISOString())}`);
    const todayEvents: { time: string; title: string }[] = [];
    if (ev.ok) {
      for (const e of ev.body.items || []) {
        if (!e.start?.dateTime) continue; // skip all-day blocks (incl. our week goals)
        const local = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(e.start.dateTime));
        if (local !== day) continue;
        const time = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(e.start.dateTime));
        todayEvents.push({ time, title: e.summary || "(no title)" });
      }
      await admin.from("user_settings").upsert({ user_id: uid, today_events: { day, items: todayEvents } }, { onConflict: "user_id" });
    } else log.push("today's events: " + ev.status);

    return reply({ ok: true, pulled, events, tasks: tasksPushed, today: { day, items: todayEvents }, notes: log });
  } catch (e) {
    return reply({ error: String((e as Error).message || e), notes: log }, 500);
  }
});
