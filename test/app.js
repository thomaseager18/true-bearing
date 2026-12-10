/* True Bearing — app.js
   A program that helps you reach the goals you set, and holds you accountable to them.
   Offline-first: everything renders from the phone's copy, changes queue and upload when there's signal. */
'use strict';
const APP_VERSION = 'TEST v1 — 10 Dec 2026';           // must match CACHE in sw.js
const STORE_KEY = 'tb_state_TEST_v1';
const CFG = window.TB_CONFIG || {};
const CONFIGURED = CFG.SUPABASE_URL && !/YOUR-/.test(CFG.SUPABASE_URL) && CFG.SUPABASE_ANON_KEY && !/YOUR-/.test(CFG.SUPABASE_ANON_KEY);

/* ================= small helpers ================= */
function withTimeout(promise, ms = 8000) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('Network timeout')), ms))]);
}
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
const numOrNull = v => (String(v ?? '').trim() === '' ? null : num(v));
const money = v => (v == null || !isFinite(v)) ? '—' : (v < 0 ? '−$' : '$') + Math.round(Math.abs(v)).toLocaleString('en-US');
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const today = () => iso(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const addMonths = (s, n) => { const d = parse(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return iso(d); };
const ym = s => String(s || '').slice(0, 7);
const ymAdd = (k, n) => addMonths(k + '-01', n).slice(0, 7);
const monthStart = s => ym(s) + '-01';
const monthEnd = s => { const d = parse(monthStart(s)); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
const weekStartMon = s => { const d = parse(s); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return iso(d); };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fmtD = s => { if (!s) return '—'; const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const fmtDY = s => { if (!s) return '—'; const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const fmtM = k => { if (!k) return '—'; const [y, m] = k.split('-'); return `${MONTHS[+m - 1]} ${y}`; };
const monthsBetween = (a, b) => { const A = parse(a), B = parse(b); return (B.getFullYear() - A.getFullYear()) * 12 + (B.getMonth() - A.getMonth()); };
const LEVEL_NAME = { five: '5 years', year: 'Year', month: 'Month', week: 'Week', extra: 'Extra' };
const CHILD_LEVEL = { five: 'year', year: 'month', month: 'week' };
const ICON = {
  arrow: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  cal: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  half: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>',
  split: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v8M12 11l-6 9M12 11l6 9"/></svg>',
  x: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  warn: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>',
  ok: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>',
  spark: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></svg>',
  today: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/></svg>',
  goals: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 20h14M7 16h10M9 12h6M11 8h2"/></svg>',
  review: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/></svg>',
  plus: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  gear: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
};

/* ================= local store ================= */
const COLL = { goals: 'goals', tasks: 'tasks', numbers_versions: 'numbers', life_events: 'events', weekly_reviews: 'reviews' };
const SERVER_ONLY = ['gcal_event_id', 'gtask_id', 'gsynced_at', 'today_events'];
// same defaults as the database, so a row made offline behaves exactly like one from the server
const DEFAULTS = {
  goals: { status: 'active', kind: 'money', move_count: 0, history: [], off_plan: false, sort: 0 },
  tasks: { status: 'open', move_count: 0, history: [], sort: 0 },
  life_events: { temporary: false, changes: {} }, weekly_reviews: { summary: {} }, numbers_versions: { data: {} }
};
let S = loadState();
function blankState() { return { user: null, goals: [], tasks: [], numbers: [], events: [], reviews: [], settings: null, queue: [], lastSync: null, syncError: null, lastCal: null, todayEvents: null }; }
function loadState() { try { return Object.assign(blankState(), JSON.parse(localStorage.getItem(STORE_KEY) || 'null') || {}); } catch { return blankState(); } }
function saveState() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { toast('Phone storage is full: ' + e.message); } }
function clientRow(row) { const r = { ...row }; SERVER_ONLY.forEach(k => delete r[k]); return r; }
function put(table, row) {
  row.updated_at = new Date().toISOString();
  if (S.user && !row.user_id) row.user_id = S.user.id;
  if (table === 'user_settings') { S.settings = { ...(S.settings || {}), ...row }; }
  else {
    if (!row.id) row.id = uuid();
    const arr = S[COLL[table]]; const i = arr.findIndex(x => x.id === row.id);
    if (i >= 0) arr[i] = { ...arr[i], ...row }; else arr.push({ ...(DEFAULTS[table] || {}), created_at: row.updated_at, ...row });
  }
  const key = table === 'user_settings' ? 'settings' : row.id;
  const full = table === 'user_settings' ? S.settings : S[COLL[table]].find(x => x.id === row.id);
  // replace in place so a parent goal always uploads before the goals that hang off it
  const qi = S.queue.findIndex(q => q.table === table && q.key === key);
  if (qi >= 0) S.queue[qi] = { table, key, row: clientRow(full) }; else S.queue.push({ table, key, row: clientRow(full) });
  saveState(); scheduleSync();
  return full;
}
const G = id => S.goals.find(g => g.id === id);
const T = id => S.tasks.find(t => t.id === id);
const kids = (id, level) => S.goals.filter(g => g.parent_id === id && (!level || g.level === level)).sort((a, b) => (a.start_date || a.due_date || '').localeCompare(b.start_date || b.due_date || '') || a.sort - b.sort);
const live = g => g && g.status !== 'cancelled';
const tasksOf = id => S.tasks.filter(t => t.goal_id === id && t.status !== 'cancelled').sort((a, b) => (a.due_date || '').localeCompare(b.due_date || '') || a.sort - b.sort);
const chainOf = g => { const out = []; let c = g; let guard = 0; while (c && guard++ < 10) { out.unshift(c); c = c.parent_id ? G(c.parent_id) : null; } return out; };
const fiveGoal = () => S.goals.find(g => g.level === 'five' && live(g));
function coveringGoal(level, date) {
  return S.goals.filter(g => g.level === level && live(g) && g.start_date && g.due_date && g.start_date <= date && date <= g.due_date)
    .sort((a, b) => (a.status === 'active' ? -1 : 1) - (b.status === 'active' ? -1 : 1))[0];
}
function currentYearGoal() {
  const t = today(); const five = fiveGoal(); if (!five) return null;
  const ys = kids(five.id, 'year').filter(live);
  return ys.find(y => y.start_date <= t && t <= y.due_date) || ys.find(y => y.start_date > t) || ys[ys.length - 1] || null;
}
function currentMonthGoal() { const t = today(); return coveringGoal('month', t) || (() => { const y = currentYearGoal(); return y ? kids(y.id, 'month').filter(live).find(m => m.due_date >= t) : null; })(); }
function currentWeekGoal() { const t = today(); return coveringGoal('week', t) || (() => { const m = currentMonthGoal(); return m ? kids(m.id, 'week').filter(live).find(w => w.due_date >= t) : null; })(); }

/* ================= money engine ================= */
const INC = [['salary_self', 'Your salary'], ['salary_partner', "Partner's salary"], ['other_income', 'Other income']];
const EXP = [['exp_rent', 'Rent or bond'], ['exp_water', 'Water'], ['exp_electricity', 'Electricity'], ['exp_groceries', 'Groceries'], ['exp_school', 'School fees'], ['exp_transport', 'Transport & fuel'], ['exp_insurance', 'Insurance & medical'], ['exp_other', 'Everything else']];
const BIZ = [['rent_per_unit', 'Rent per house, per month'], ['build_cost', 'Build cost per house (your cash part)'], ['loan_repayment', 'Loan repayment / month'], ['upkeep_per_unit', 'Upkeep per house / month'], ['tax_pct', 'Tax on rent (%)']];
const SAV = [['saved_so_far', 'Saved toward your goal so far'], ['fun_budget', 'Fun budget for the year']];
const ALL_FIELDS = [...INC, ...EXP, ...BIZ, ...SAV];
function numbersAt(k, versions = S.numbers) {
  const vs = versions.filter(v => v.effective_from).sort((a, b) => a.effective_from.localeCompare(b.effective_from) || (a.created_at || '').localeCompare(b.created_at || ''));
  let pick = null; for (const v of vs) if (ym(v.effective_from) <= k) pick = v;
  return (pick || vs[0] || { data: {} }).data || {};
}
const latestNumbers = () => numbersAt('9999-12');
const income = n => INC.reduce((s, [k]) => s + num(n[k]), 0);
const spend = n => EXP.reduce((s, [k]) => s + num(n[k]), 0);
const householdMonthly = n => income(n) - spend(n) - num(n.fun_budget) / 12;
function unitGoals(goals) { return goals.filter(g => g.level === 'month' && g.status !== 'cancelled' && num(g.units) > 0 && g.due_date); }
function rentAt(k, goals, n) {   // gross rent and units earning in month k (units earn from the month after they're finished)
  let gross = 0, units = 0;
  for (const g of unitGoals(goals)) if (ym(g.due_date) < k) { const u = num(g.units); units += u; gross += u * (g.unit_income != null ? num(g.unit_income) : num(n.rent_per_unit)); }
  return { gross, units };
}
function savingsAt(k, goals, versions) {
  const n = numbersAt(k, versions); const r = rentAt(k, goals, n);
  const rentalNet = r.gross * (1 - num(n.tax_pct) / 100) - r.units * num(n.upkeep_per_unit) - num(n.loan_repayment);
  const extras = goals.filter(g => g.level === 'extra' && g.status !== 'cancelled' && g.fund === 'plan' && ym(g.due_date) === k).reduce((s, g) => s + num(g.cost), 0);
  // your cash part of building, paid in the month each unit is finished
  const building = unitGoals(goals).filter(g => ym(g.due_date) === k).reduce((s, g) => s + num(g.units), 0) * num(n.build_cost);
  return { total: householdMonthly(n) + rentalNet - extras - building, building, household: householdMonthly(n), rentalNet, gross: r.gross, units: r.units };
}
function yearProjection(y, goals = S.goals, versions = S.numbers) {
  let save = 0, rent = 0, household = 0, rental = 0, building = 0;
  for (let m = 1; m <= 12; m++) { const k = `${y}-${pad(m)}`; const s = savingsAt(k, goals, versions); save += s.total; rent += s.gross; household += s.household; rental += s.rentalNet; building += s.building; }
  return { save, rent, household, rental, building };
}
function reachDate(target, goals = S.goals, versions = S.numbers) {
  if (!target) return null;
  let cum = num(numbersAt(ym(today()), versions).saved_so_far); let k = ym(today());
  if (cum >= target) return k;
  for (let i = 0; i < 480; i++) { cum += savingsAt(k, goals, versions).total; if (cum >= target) return k; k = ymAdd(k, 1); }
  return null;
}
function cumulativeBy(endK, goals = S.goals, versions = S.numbers) {
  let cum = num(numbersAt(ym(today()), versions).saved_so_far); let k = ym(today()); let i = 0;
  while (k <= endK && i++ < 600) { cum += savingsAt(k, goals, versions).total; k = ymAdd(k, 1); }
  return cum;
}
const hasUnits = () => unitGoals(S.goals).length > 0;
function yearMeasure(yg, goals = S.goals, versions = S.numbers) {   // what the year goal is judged on
  const y = parse(yg.due_date || today()).getFullYear(); const p = yearProjection(y, goals, versions);
  const useRent = goals.some(g => g.level === 'month' && g.parent_id === yg.id && num(g.units) > 0);
  return { value: useRent ? p.rent : p.save, label: useRent ? 'Projected income' : 'Projected savings', p, y };
}

/* ================= Supabase, auth and sync ================= */
let sb = null; let session = null; let syncTimer = null; let syncing = false;
if (CONFIGURED && window.supabase) {
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true, autoRefreshToken: true } });
}
function scheduleSync(ms = 1500) { clearTimeout(syncTimer); syncTimer = setTimeout(() => sync(false), ms); }
async function fnError(error) { let why = error?.message || String(error); try { const b = await error.context.json(); if (b?.error) why = b.error; } catch { } return why; }
async function callFn(name, body, ms = 20000) {
  if (!sb || !session) throw new Error('Sign in first');
  if (!navigator.onLine) throw new Error("You're offline");
  const { data, error } = await withTimeout(sb.functions.invoke(name, { body }), ms);
  if (error) throw new Error(await fnError(error));
  if (data?.error) throw new Error(data.error);
  return data;
}
async function sync(manual) {
  if (!sb || syncing) return;
  if (!navigator.onLine) { if (manual) toast(`Offline — ${S.queue.length} change${S.queue.length === 1 ? '' : 's'} saved on your phone, will upload when back online.`); paintSync(); return; }
  syncing = true; paintSync();
  try {
    if (!session) {
      const { data } = await withTimeout(sb.auth.getSession(), 6000);
      session = data?.session || null;
      if (!session) { S.syncError = 'Signed out — sign in to upload. Nothing on your phone is lost.'; return; }
    }
    // 1. push the queue
    let networkDown = false; let lastError = null; const remaining = [];
    for (const item of S.queue) {
      if (networkDown) { remaining.push(item); continue; }
      try {
        const opts = item.table === 'user_settings' ? { onConflict: 'user_id' } : {};
        const { error } = await withTimeout(sb.from(item.table).upsert(item.row, opts), 8000);
        if (error) throw error;
      } catch (e) {
        const msg = e.message || String(e); remaining.push(item);
        if (/timeout|fetch|network/i.test(msg)) networkDown = true;
        else if (/JWT|expired|401/i.test(msg)) { networkDown = true; lastError = 'Your sign-in expired — open More and sign in again. Nothing is lost.'; }
        else lastError = `${item.table}: ${msg}`;
      }
    }
    // keep anything queued while we were uploading
    const sentKeys = new Set(S.queue.map(q => q.table + q.key));
    S.queue = remaining.concat(S.queue.filter(q => !sentKeys.has(q.table + q.key)));
    if (networkDown && !lastError) { S.syncError = 'Network slow or down — will retry.'; return; }
    // 2. pull
    await pull();
    S.syncError = lastError; S.lastSync = new Date().toISOString();
    if (manual) toast(lastError ? 'Upload problem: ' + lastError : (S.queue.length ? `${S.queue.length} still waiting` : 'All saved to the cloud ✓'));
    // 3. calendar every 10 minutes, if connected
    if (S.settings?.data?.gcal_connected && (!S.lastCal || Date.now() - Date.parse(S.lastCal) > 10 * 60e3)) calendarSync(false);
  } catch (e) {
    S.syncError = (e.message || String(e));
    if (manual) toast('Sync problem: ' + S.syncError);
  } finally { syncing = false; saveState(); paintSync(); }
}
async function pull() {
  const pending = new Set(S.queue.map(q => q.table + q.key));
  for (const table of Object.keys(COLL)) {
    const { data, error } = await withTimeout(sb.from(table).select('*'), 10000);
    if (error) throw new Error(`${table}: ${error.message}`);
    const arr = S[COLL[table]];
    for (const row of data || []) {
      if (pending.has(table + row.id)) continue;
      const i = arr.findIndex(x => x.id === row.id);
      if (i < 0) arr.push(row);
      else if (!arr[i].updated_at || row.updated_at >= arr[i].updated_at || row.gsynced_at) arr[i] = row;
    }
  }
  const { data: st } = await withTimeout(sb.from('user_settings').select('*').maybeSingle(), 8000);
  if (st && !pending.has('user_settingssettings')) S.settings = st;
  if (st?.today_events) S.todayEvents = st.today_events;
  render();
}
async function calendarSync(manual) {
  try {
    if (manual) toast('Syncing with Google…');
    const r = await callFn('calendar-sync', {}, 45000);
    S.lastCal = new Date().toISOString(); S.todayEvents = r.today || S.todayEvents; saveState();
    await pull();
    if (manual) toast(`Google synced: ${r.events} week blocks, ${r.tasks} tasks${r.pulled ? `, ${r.pulled} ticks pulled in` : ''}.${r.notes?.length ? ' Notes: ' + r.notes.slice(0, 2).join('; ') : ''}`);
  } catch (e) {
    S.lastCal = new Date().toISOString(); saveState();
    if (manual || /connect|expired/i.test(e.message)) toast('Calendar: ' + e.message);
  }
}
async function signIn(withCalendar = true) {
  if (!sb) return toast('Fill in your Supabase settings in index.html first.');
  if (!navigator.onLine) return toast('Signing in needs internet the first time.');
  const opts = { redirectTo: location.origin + location.pathname };
  if (withCalendar) { opts.scopes = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/tasks'; opts.queryParams = { access_type: 'offline', prompt: 'consent' }; }
  const { error } = await withTimeout(sb.auth.signInWithOAuth({ provider: 'google', options: opts }), 15000).catch(e => ({ error: e }));
  if (error) toast('Sign-in problem: ' + (error.message || error));
}
async function onSignedIn(sess) {
  session = sess;
  const first = !S.user || S.user.id !== sess.user.id;
  if (first && S.user && S.user.id !== sess.user.id) { const keepQ = []; S = blankState(); S.queue = keepQ; }
  S.user = { id: sess.user.id, email: sess.user.email, name: sess.user.user_metadata?.full_name || '' };
  saveState();
  if (sess.provider_refresh_token) {
    try {
      await callFn('store-google-token', { refresh_token: sess.provider_refresh_token });
      put('user_settings', { user_id: sess.user.id, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Harare', data: { ...(S.settings?.data || {}), gcal_connected: true } });
      toast('Google Calendar connected ✓');
      S.lastCal = null;
    } catch (e) { toast('Signed in, but calendar link failed: ' + e.message); }
  }
  await sync(false);
  if (location.hash === '#login' || !location.hash) go(fiveGoal() ? 'today' : 'setup');
  else render();
}

/* ================= UI plumbing ================= */
const app = document.getElementById('app');
let toastT = null;
function toast(msg, ms = 4200) { const t = document.getElementById('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', ms); }
function openModal(html) { document.getElementById('sheet').innerHTML = html; document.getElementById('modal').style.display = 'flex'; }
function closeModal() { document.getElementById('modal').style.display = 'none'; }
document.getElementById('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
const go = r => { if (location.hash === '#' + r) render(); else location.hash = r; };
window.addEventListener('hashchange', () => { closeModal(); render(); window.scrollTo(0, 0); });
window.addEventListener('online', () => { paintSync(); scheduleSync(300); });
window.addEventListener('offline', paintSync);
function syncLabel() {
  if (!sb) return ['off', 'Not set up'];
  if (!navigator.onLine) return ['off', S.queue.length ? `Offline · ${S.queue.length} waiting` : 'Offline'];
  if (syncing) return ['wait', 'Saving…'];
  if (S.syncError) return ['err', 'Tap: problem'];
  if (S.queue.length) return ['wait', `${S.queue.length} waiting`];
  return ['', 'Saved'];
}
function syncBtn() { const [c, t] = syncLabel(); return `<button class="sync ${c}" data-act="syncnow" id="syncbtn"><i></i>${esc(t)}</button>`; }
function paintSync() { const b = document.getElementById('syncbtn'); if (b) b.outerHTML = syncBtn(); }
function nav(on) {
  const a = (r, ic, t) => `<a href="#${r}" class="${on === r ? 'on' : ''}">${ic}${t}</a>`;
  return `<nav class="bot"><div class="in">${a('today', ICON.today, 'Today')}${a('goals', ICON.goals, 'Goals')}<a href="#add" class="plus" aria-label="Add a task or goal">${ICON.plus}</a>${a('review', ICON.review, 'Review')}${a('more', ICON.gear, 'More')}</div></nav>`;
}
function steps(n, of) { return `<div class="steps" style="--n:${of}">${Array.from({ length: of }, (_, i) => `<span class="${i < n ? 'on' : ''}"></span>`).join('')}</div>`; }
function trail(g) {
  if (!g) return '';
  const c = chainOf(g);
  const short = x => x.level === 'five' ? (x.target ? `${money(x.target)} by ${parse(x.due_date).getFullYear()}` : x.title) : x.level === 'week' ? `Wk: ${x.title}` : x.title;
  return `<a class="trail" href="#goals">${c.map((x, i) => `<span class="t ${i === c.length - 1 ? 'cur' : ''}">${esc(short(x))}</span>`).join('<span class="a">›</span>')}</a>`;
}
const bar = pct => `<div class="bar"><div style="width:${Math.max(0, Math.min(100, Math.round(pct)))}%"></div></div>`;

/* ================= router ================= */
const WIZ_KEY = STORE_KEY + '_wizard';
let W = JSON.parse(localStorage.getItem(WIZ_KEY) || 'null');   // setup wizard draft
let LIFE = null;                                                      // life event draft
let REV = { i: 0, mode: null, note: '', blocker: null, ai: null, counts: null };    // review state
let ADD = { type: 'task' };
const saveW = () => localStorage.setItem(WIZ_KEY, JSON.stringify(W));
function render() {
  const h = (location.hash || '').slice(1); const [r, a] = h.split('/');
  let html;
  try {
    if (!CONFIGURED) html = vNotConfigured();
    else if (!S.user) html = vLogin();
    else if (r === 'setup') html = vSetup(+a || 1);
    else if (!fiveGoal() && r !== 'more') html = vSetup(W?.step || 1);
    else if (r === 'goals') html = vGoals();
    else if (r === 'goal') html = vGoal(a);
    else if (r === 'add') html = vAdd();
    else if (r === 'review') html = vReview();
    else if (r === 'numbers') html = vNumbers();
    else if (r === 'life') html = vLife(+a || 1);
    else if (r === 'more') html = vMore();
    else html = vToday();
  } catch (e) { console.error(e); html = `<div class="scr"><h1>Something went wrong</h1><div class="note warn">${esc(e.message)}</div><a class="btn" href="#today">Back to Today</a></div>`; }
  app.innerHTML = html;
}

/* ================= screens ================= */
function vNotConfigured() {
  return `<div class="scr"><div class="lbl">True Bearing ${esc(APP_VERSION)}</div><h1>Almost there</h1>
  <div class="note warn">The app's Supabase settings aren't filled in yet. Open <b>index.html</b>, find "YOUR SETTINGS" near the top, and paste your project URL, public (anon) key and VAPID public key. See SETUP.md step 5.</div></div>`;
}
function vLogin() {
  return `<div class="scr" style="justify-content:center;gap:18px">
  <div style="display:flex;align-items:center;gap:12px"><img src="./icon-192.png" alt="" width="52" height="52" style="border-radius:12px"><div><h1>True Bearing</h1><div class="sm">${esc(APP_VERSION)}</div></div></div>
  <p style="margin:0;font-size:16px;line-height:1.5">A program that helps you reach the goals you set, and holds you accountable to them.</p>
  <button class="btn pri" data-act="signin">Sign in with Google</button>
  <div class="sm">Signing in also connects Google Calendar and Google Tasks, so your weeks and daily tasks show there. Google may warn the app is "unverified" — that's expected for a private app; tap Advanced → Continue.</div>
  ${navigator.onLine ? '' : '<div class="note warn">You\'re offline. The first sign-in needs internet; after that the app works without signal.</div>'}
  </div>`;
}

/* ----- Setup wizard ----- */
function wInit() {
  if (W) return;
  const d = new Date(); const yearNum = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
  W = { step: 1, five: { title: '', kind: 'money', target: '', due: `${d.getFullYear() + 5}-12-31`, how: '' }, year: { title: '', target: '', yearNum }, months: [], monthNote: '', weeks: [], numbers: { ...latestNumbers() }, gcal: true };
  saveW();
}
function vSetup(step) {
  wInit(); W.step = step; saveW();
  const head = (t) => `<div class="top"><div class="lbl">Step ${step} of 5 · ${t}</div>${step > 1 ? `<a class="link" href="#setup/${step - 1}">‹ Back</a>` : syncBtn()}</div>${steps(step, 5)}`;
  if (step === 1) {
    const f = W.five;
    return `<div class="scr">${head('Your big goal')}<h1>Where do you want to be in 5 years?</h1>
    <label class="f">Your goal<input class="fld" id="f_title" value="${esc(f.title)}" placeholder="e.g. Be worth $1 million through saving"></label>
    <div class="f" style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600">What kind of goal?<div class="chips">${['money', 'health', 'family', 'skills', 'other'].map(k => `<button class="chip ${f.kind === k ? 'on' : ''}" data-act="wkind" data-k="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></div>
    <div class="grid2"><label class="f">Target ($)<input class="fld" id="f_target" inputmode="decimal" value="${esc(f.target)}" placeholder="1,000,000"></label><label class="f">By<input class="fld" id="f_due" type="date" value="${esc(f.due)}"></label></div>
    <label class="f">How will you get there?<textarea class="fld" id="f_how" placeholder="e.g. Build houses and rent them out, save the rent">${esc(f.how)}</textarea></label>
    <div class="note ok">Everything you add after this links back to a goal above it. That's how the app spots plans that don't fit.</div>
    <button class="btn pri" data-act="w1">Next: this year</button></div>`;
  }
  if (step === 2) {
    const y = W.year; const share = num(W.five.target) ? num(y.target) / num(W.five.target) : 0;
    const yrs = Math.max(1, parse(W.five.due).getFullYear() - y.yearNum + 1);
    return `<div class="scr">${head('This year')}<div class="serves"><span class="lbl" style="font-size:11px">Serves</span><b>${esc(W.five.title || '5-year goal')}</b></div>
    <h1>What does ${y.yearNum} need to look like?</h1>
    <label class="f">${y.yearNum} goal<input class="fld" id="y_title" value="${esc(y.title)}" placeholder="e.g. $200,000 income from house rentals"></label>
    <div class="grid2"><label class="f">Target ($)<input class="fld" id="y_target" inputmode="decimal" value="${esc(y.target)}" data-act-input="wfit"></label><label class="f">Year<input class="fld" id="y_year" type="number" value="${y.yearNum}"></label></div>
    <div class="card" id="fitcard" style="border:1px solid var(--tintline)">${fitHtml(share, yrs)}</div>
    <button class="btn pri" data-act="w2">Next: plan the months</button></div>`;
  }
  if (step === 3) {
    const rent = num(W.numbers.rent_per_unit);
    const proj = W.months.reduce((s, m, i) => s + num(m.units) * (m.unit_income != null && m.unit_income !== '' ? num(m.unit_income) : rent) * (11 - i), 0);
    const anyUnits = W.months.some(m => num(m.units) > 0);
    return `<div class="scr">${head('Months')}<div class="serves"><span class="lbl" style="font-size:11px">Serves</span><b>${esc(W.year.title || 'Year goal')}</b></div>
    <h1>${W.year.yearNum}, month by month</h1>
    ${W.busy ? `<div class="card" style="align-items:center;flex-direction:row;gap:12px"><div class="spin"></div><span>Claude is drafting your months…</span></div>` : `
    <div class="sm" style="display:flex;gap:8px;align-items:center">${ICON.spark}<span>${W.monthNote ? esc(W.monthNote) : 'Drafted for you. Edit anything — units means things finished that month (e.g. houses).'}</span></div>
    ${!rent ? `<label class="f">Rent each unit brings per month (optional)<input class="fld" id="w_rent" inputmode="decimal" value="${esc(W.numbers.rent_per_unit || '')}" placeholder="e.g. 1200"></label>` : ''}
    <div class="card" style="padding:6px 14px"><div class="mt lbl" style="font-size:11px"><span>Month</span><span>Goal</span><span style="text-align:right">Units</span></div>
    ${W.months.map((m, i) => `<div class="mt sep"><b>${MONTHS[i]}</b><input class="fld" data-mi="${i}" data-mf="title" value="${esc(m.title)}"><input class="fld" data-mi="${i}" data-mf="units" inputmode="numeric" value="${esc(m.units ?? '')}" style="text-align:right"></div>`).join('')}
    </div>
    ${anyUnits ? `<div class="card row" style="border:1px solid var(--tintline);flex-direction:row"><div><div class="sm">Projected ${W.year.yearNum} income from units</div><h2>${money(proj)}</h2></div><span class="badge ${proj >= num(W.year.target) ? 'b-ok' : 'b-warn'}">${proj >= num(W.year.target) ? 'Beats ' : 'Short of '}${money(num(W.year.target))}</span></div>` : ''}
    <div class="grid2"><button class="btn" data-act="wdraftm">Ask Claude again</button><button class="btn pri" data-act="w3">Looks good</button></div>`}
    </div>`;
  }
  if (step === 4) {
    const m0 = W.months[W.firstMonthIdx || 0] || {};
    return `<div class="scr">${head('Weeks & tasks')}<div class="serves"><span class="lbl" style="font-size:11px">Serves</span><b>${esc(fmtM(W.firstMonth))}: ${esc(m0.title || '')}</b></div>
    <h1>${esc(fmtM(W.firstMonth))}, week by week</h1>
    ${W.busy ? `<div class="card" style="align-items:center;flex-direction:row;gap:12px"><div class="spin"></div><span>Claude is planning the weeks…</span></div>` : `
    <div class="sm">One task per line. You can change all of this later.</div>
    ${W.weeks.map((w, i) => `<div class="card"><div class="row"><b>Week ${i + 1}</b><span class="sm">${fmtD(w.start)} – ${fmtD(w.end)}</span></div>
      <input class="fld" data-wi="${i}" data-wf="title" value="${esc(w.title)}" placeholder="Week focus">
      <textarea class="fld" data-wi="${i}" data-wf="tasks" placeholder="Tasks, one per line">${esc((w.tasks || []).join('\n'))}</textarea></div>`).join('')}
    <div class="card"><label class="tick"><input type="checkbox" id="w_gcal" ${W.gcal ? 'checked' : ''}><span>Put weeks in Google Calendar and tasks in Google Tasks</span></label></div>
    <div class="grid2"><button class="btn" data-act="wdraftw">Ask Claude again</button><button class="btn pri" data-act="w4">Next: your numbers</button></div>`}
    </div>`;
  }
  return `<div class="scr">${head('Your numbers')}<h1>Your numbers</h1><div class="sm">Monthly figures. Leave blank what you don't know yet — you can update them on the 1st of each month.</div>
  ${numbersForm(W.numbers)}<button class="btn pri" data-act="w5">Save plan &amp; open Today</button></div>`;
}
function fitHtml(share, yrs) {
  const ok = share * yrs >= 0.999;
  return `<div style="display:flex;align-items:center;gap:8px;font-weight:600;color:${ok ? 'var(--green2)' : 'var(--amber)'}">${ok ? ICON.ok : ICON.warn}${ok ? 'Fits your 5-year goal' : 'Below the pace for your 5-year goal'}</div>
  <div class="sm" style="color:var(--ink2)">This year is ${Math.round(share * 100)}% of your 5-year target. At this pace for ${yrs} year${yrs > 1 ? 's' : ''} you'd reach ${Math.round(share * yrs * 100)}% — before costs. Your numbers (step 5) make this check sharper.</div>${bar(share * 100)}`;
}
function weekRanges(monthK) {
  const s = monthK + '-01'; const e = monthEnd(s);
  return [[s, addDays(s, 6)], [addDays(s, 7), addDays(s, 13)], [addDays(s, 14), addDays(s, 20)], [addDays(s, 21), e]];
}
function localMonths() {
  const rent = num(W.numbers.rent_per_unit); const target = num(W.year.target);
  if (rent > 0 && target > 0) {
    const k = Math.max(1, Math.ceil(target / (rent * 66)));
    return { months: MONTHS.map((_, i) => ({ month: `${W.year.yearNum}-${pad(i + 1)}`, title: `Finish ${k} rental unit${k > 1 ? 's' : ''}`, units: k, unit_income: null })), note: `${k} a month, each earning from the month after it's finished, reaches your target.` };
  }
  return { months: MONTHS.map((_, i) => ({ month: `${W.year.yearNum}-${pad(i + 1)}`, title: target ? `Put ${money(target / 12)} toward the year goal` : 'Set this month\'s focus', units: null, unit_income: null })), note: 'An even split. Claude can do better when you\'re online.' };
}
async function draftMonths() {
  W.busy = true; saveW(); render();
  try {
    const r = await callFn('claude-assist', { mode: 'draft_months', data: { five: W.five, year: W.year, yearNum: W.year.yearNum, numbers: W.numbers } }, 60000);
    const ms = (r.result.months || []).slice(0, 12);
    W.months = MONTHS.map((_, i) => { const m = ms[i] || {}; return { month: `${W.year.yearNum}-${pad(i + 1)}`, title: m.title || 'Set this month\'s focus', units: m.units ?? null, unit_income: m.unit_income ?? null }; });
    W.monthNote = r.result.note || '';
  } catch (e) { const l = localMonths(); W.months = l.months; W.monthNote = `Couldn't reach Claude (${e.message}). ${l.note}`; }
  W.busy = false; saveW(); render();
}
async function draftWeeks() {
  W.busy = true; saveW(); render();
  const ranges = weekRanges(W.firstMonth); const m0 = W.months[W.firstMonthIdx] || {};
  try {
    const r = await callFn('claude-assist', { mode: 'draft_weeks', data: { chain: [W.five.title, W.year.title], month: m0, start: ranges[0][0], end: ranges[3][1], weeks: ranges } }, 60000);
    const ws = r.result.weeks || [];
    W.weeks = ranges.map(([s, e], i) => ({ start: s, end: e, title: ws[i]?.title || `Week ${i + 1}`, tasks: (ws[i]?.tasks || []).slice(0, 6) }));
  } catch (e) { W.weeks = ranges.map(([s, e], i) => ({ start: s, end: e, title: `Week ${i + 1} focus`, tasks: [] })); toast(`Couldn't reach Claude (${e.message}). Fill the weeks in yourself.`); }
  W.busy = false; saveW(); render();
}
function readWizardInputs() {
  document.querySelectorAll('[data-mi]').forEach(el => { const m = W.months[+el.dataset.mi]; if (!m) return; m[el.dataset.mf] = el.dataset.mf === 'units' ? numOrNull(el.value) : el.value; });
  document.querySelectorAll('[data-wi]').forEach(el => { const w = W.weeks[+el.dataset.wi]; if (!w) return; if (el.dataset.wf === 'tasks') w.tasks = el.value.split('\n').map(s => s.trim()).filter(Boolean); else w.title = el.value; });
  const r = document.getElementById('w_rent'); if (r) W.numbers.rent_per_unit = numOrNull(r.value);
  const gc = document.getElementById('w_gcal'); if (gc) W.gcal = gc.checked;
  saveW();
}
function spreadDue(start, end, i, n) { const days = Math.max(0, Math.round((parse(end) - parse(start)) / 864e5)); return addDays(start, n <= 1 ? 0 : Math.round(i * Math.min(days, 6) / (n - 1))); }
function commitWizard() {
  const uid = S.user.id; const now = today();
  const five = put('goals', { level: 'five', title: W.five.title || 'My 5-year goal', kind: W.five.kind, target: numOrNull(W.five.target), how: W.five.how, start_date: now, due_date: W.five.due });
  const y = W.year.yearNum;
  const year = put('goals', { level: 'year', parent_id: five.id, title: W.year.title || `${y} goal`, kind: W.five.kind, target: numOrNull(W.year.target), start_date: `${y}-01-01`, due_date: `${y}-12-31` });
  const monthIds = [];
  W.months.forEach((m, i) => {
    const s = `${y}-${pad(i + 1)}-01`;
    const g = put('goals', { level: 'month', parent_id: year.id, title: m.title || `${MONTHS[i]} focus`, kind: W.five.kind, units: numOrNull(m.units), unit_income: numOrNull(m.unit_income), start_date: s, due_date: monthEnd(s), sort: i });
    monthIds.push(g.id);
  });
  const parentMonth = monthIds[W.firstMonthIdx] || monthIds[0];
  W.weeks.forEach((w, i) => {
    const wk = put('goals', { level: 'week', parent_id: parentMonth, title: w.title || `Week ${i + 1}`, kind: W.five.kind, start_date: w.start, due_date: w.end, sort: i });
    (w.tasks || []).forEach((t, j) => put('tasks', { goal_id: wk.id, title: t, due_date: spreadDue(w.start, w.end, j, w.tasks.length), sort: j }));
  });
  put('numbers_versions', { effective_from: monthStart(now), data: cleanNumbers(W.numbers), reason: 'Setup' });
  put('user_settings', { user_id: uid, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Harare', data: { ...(S.settings?.data || {}), gcal_wanted: W.gcal } });
  const wantCal = W.gcal;
  W = null; localStorage.removeItem(WIZ_KEY);
  toast('Plan saved ✓');
  sync(false).then(() => { if (wantCal && S.settings?.data?.gcal_connected) calendarSync(true); });
  go('today');
}
function cleanNumbers(n) { const o = {}; ALL_FIELDS.forEach(([k]) => { if (n[k] !== '' && n[k] != null && isFinite(num(n[k]))) o[k] = num(n[k]); }); return o; }

/* ----- Numbers ----- */
function numbersForm(n) {
  const row = ([k, l], i) => `<label class="row ${i ? 'sep' : ''}" style="min-height:44px;font-size:14px">${esc(l)}<input class="fld num" data-n="${k}" inputmode="decimal" value="${esc(n[k] ?? '')}" placeholder="—"></label>`;
  const t = numbersTotals(n);
  return `<div class="card"><div class="lbl" style="font-size:11px">Household income · per month</div>${INC.map(row).join('')}<div class="row sep" style="min-height:40px;font-weight:600"><span>Household income</span><span id="t_inc">${money(t.inc)}</span></div></div>
  <div class="card"><div class="lbl" style="font-size:11px">Household spending · monthly budget</div>${EXP.map(row).join('')}<div class="row sep" style="min-height:40px;font-weight:600"><span>Household spending</span><span id="t_exp">${money(t.exp)}</span></div></div>
  <div class="card" style="background:var(--green);color:#fff"><div class="lbl" style="font-size:11px;color:#D4E5DB">What the household can save</div>
    <div class="row" style="font-size:14px"><span>Income minus spending minus fun budget</span></div>
    <div class="row"><b>Can save each month</b><b id="t_mo" style="font-size:20px;font-family:'Space Grotesk',sans-serif">${money(t.mo)}</b></div>
    <div class="row"><b>× 12 = a year</b><b id="t_yr" style="font-size:20px;font-family:'Space Grotesk',sans-serif">${money(t.mo * 12)}</b></div>
    <div style="font-size:12px;color:#D4E5DB">If you don't spend it. Anything spent above budget comes off this number.</div></div>
  <div class="card"><div class="lbl" style="font-size:11px">Rental business</div>${BIZ.map(row).join('')}</div>
  <div class="card"><div class="lbl" style="font-size:11px">Savings &amp; fun</div>${SAV.map(row).join('')}</div>`;
}
function numbersTotals(n) { const inc = income(n), exp = spend(n); return { inc, exp, mo: inc - exp - num(n.fun_budget) / 12 }; }
function readNumbers() { const n = {}; document.querySelectorAll('[data-n]').forEach(el => n[el.dataset.n] = numOrNull(el.value)); return n; }
function vNumbers() {
  const n = latestNumbers(); const y = currentYearGoal(); const five = fiveGoal();
  const yr = y ? parse(y.due_date).getFullYear() : new Date().getFullYear(); const p = yearProjection(yr);
  const reach = five ? reachDate(num(five.target)) : null;
  return `<div class="scr"><div class="top"><div class="lbl">Update on the 1st of each month</div><a class="link" href="#more">‹ Back</a></div><h1>Your numbers</h1>
  ${numbersForm(n)}
  <div class="card" style="border:1px solid var(--tintline)"><div class="lbl" style="font-size:11px">${yr} savings forecast</div>
    <div class="row" style="font-size:14px"><span>Household savings</span><span>${money(p.household)}</span></div>
    <div class="row" style="font-size:14px"><span>plus rental profit</span><span>${money(p.rental)}</span></div>
    ${p.building ? `<div class="row" style="font-size:14px"><span>minus your cash for building</span><span>${money(-p.building)}</span></div>` : ''}
    <div class="row sep" style="padding-top:8px"><b>Toward your goal</b><b style="font-size:20px;font-family:'Space Grotesk',sans-serif">${money(p.save)}</b></div>
    ${five ? `<div class="sm">${money(five.target)} target ${reach ? `reached around <b>${fmtM(reach)}</b>` : 'not reached within 40 years on these numbers'} (goal date ${fmtM(ym(five.due_date))}).</div>` : ''}</div>
  <button class="btn pri" data-act="savenumbers">Save numbers</button>
  <div class="sm">Saving makes a new version from this month. Older months keep the numbers they had, so your history stays honest.</div></div>${nav('more')}`;
}

/* ----- Today ----- */
function vToday() {
  const t = today(); const d = new Date();
  const week = currentWeekGoal(); const month = currentMonthGoal();
  const due = S.tasks.filter(x => x.due_date === t && (x.status === 'open' || (x.status === 'done' && x.done_at && iso(new Date(x.done_at)) === t)));
  const overdue = S.tasks.filter(x => x.status === 'open' && x.due_date && x.due_date < t);
  const wt = week ? tasksOf(week.id) : []; const wd = wt.filter(x => x.status === 'done').length;
  const latestV = S.numbers.map(v => v.effective_from).sort().pop();
  const needNumbers = d.getDate() <= 5 && (!latestV || ym(latestV) < ym(t));
  const noWeeks = month && !kids(month.id, 'week').filter(live).length;
  const ev = S.todayEvents && S.todayEvents.day === t ? S.todayEvents.items : null;
  const tick = x => `<label class="tick ${x.status === 'done' ? 'done' : ''}"><input type="checkbox" data-act="tick" data-id="${x.id}" ${x.status === 'done' ? 'checked' : ''}><span class="tt" style="flex:1">${esc(x.title)}</span>${x.due_time ? `<span class="sm">${esc(x.due_time)}</span>` : ''}</label>`;
  return `<div class="scr">
  <div class="top"><div class="lbl">${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}</div>${syncBtn()}</div>
  <h1>Today</h1>
  ${trail(week || month)}
  ${needNumbers ? `<a class="note warn" href="#numbers" style="text-decoration:none">${ICON.cal}<span>New month — update your numbers so the forecasts stay real. Takes 2 minutes.</span></a>` : ''}
  ${noWeeks ? `<div class="note ok" style="align-items:center">${ICON.spark}<span style="flex:1">${esc(fmtM(ym(month.start_date)))} has no weeks planned yet.</span><a class="link" href="#goal/${month.id}">Plan</a></div>` : ''}
  <div class="card" style="padding:8px 16px;gap:0"><div class="row" style="padding:6px 0"><span class="lbl" style="font-size:11px">To do today</span><span class="sm">${due.filter(x => x.status === 'done').length} of ${due.length} done</span></div>
    ${due.length ? due.map(x => `<div class="sep">${tick(x)}</div>`).join('') : `<div class="sep sm" style="padding:12px 0">Nothing due today. Add one with +.</div>`}
  </div>
  ${overdue.length ? `<a class="note warn" href="#review" style="text-decoration:none">${ICON.warn}<span><b>${overdue.length} unfinished from earlier.</b> Sort them out in the review — move, split or cancel.</span></a>` : ''}
  ${week ? `<a class="card" href="#goal/${week.id}" style="text-decoration:none;color:inherit"><div class="row"><span class="lbl" style="font-size:11px">This week · ${esc(week.title)}</span><span class="sm">${fmtD(week.start_date)}–${fmtD(week.due_date)}</span></div>${bar(wt.length ? wd / wt.length * 100 : 0)}<div class="sm">${wd} of ${wt.length} weekly tasks done</div></a>` : ''}
  ${ev ? `<div class="card"><div class="lbl" style="font-size:11px;display:flex;gap:6px;align-items:center">${ICON.cal} From Google Calendar</div>${ev.length ? ev.map(e => `<div class="row" style="justify-content:flex-start;font-size:14px"><span class="sm" style="width:46px">${esc(e.time)}</span><span>${esc(e.title)}</span></div>`).join('') : '<div class="sm">No timed events today.</div>'}</div>` : ''}
  </div>${nav('today')}`;
}

/* ----- Goals ladder ----- */
function goalStats(g) {
  if (g.level === 'five') {
    const reach = reachDate(num(g.target)); const ok = reach && reach <= ym(g.due_date);
    const start = parse(g.start_date || g.created_at || today()); const span = Math.max(1, monthsBetween(iso(start), g.due_date)); const el = Math.max(0, monthsBetween(iso(start), today()));
    return { pct: el / span * 100, right: reach ? `Reach ${fmtM(reach)}` : 'Add your numbers', badge: S.numbers.length ? (ok ? ['b-ok', 'On track'] : ['b-warn', 'Behind']) : null };
  }
  if (g.level === 'year') { const m = yearMeasure(g); const ok = m.value >= num(g.target); return { pct: num(g.target) ? m.value / num(g.target) * 100 : 0, right: `${m.label}: ${money(m.value)}`, badge: num(g.target) ? (ok ? ['b-ok', 'On track'] : ['b-warn', 'Short']) : null }; }
  if (g.level === 'month') { const ws = kids(g.id, 'week').filter(live); const done = ws.filter(w => w.status === 'done').length; return { pct: g.status === 'done' ? 100 : (ws.length ? done / ws.length * 100 : 0), right: g.status === 'done' ? 'Done' : `${done} of ${ws.length} weeks done` }; }
  if (g.level === 'week') { const ts = tasksOf(g.id); const d = ts.filter(t => t.status === 'done').length; return { pct: ts.length ? d / ts.length * 100 : (g.status === 'done' ? 100 : 0), right: `${d} of ${ts.length} tasks` }; }
  return { pct: 0, right: '' };
}
function ladderCard(g, indent, cur) {
  if (!g) return '';
  const st = goalStats(g);
  return `<a class="card" href="#goal/${g.id}" style="margin-left:${indent}px;${cur ? 'border:1px solid var(--green)' : ''}">
    <div class="row" style="font-size:11px;font-weight:600;letter-spacing:.06em;color:var(--grey)"><span>${g.level === 'year' ? parse(g.due_date).getFullYear() : g.level === 'month' ? esc(fmtM(ym(g.start_date))).toUpperCase() : LEVEL_NAME[g.level].toUpperCase()}</span><span>${esc(st.right)}</span></div>
    <div class="row"><b style="font-size:16px">${esc(g.title)}</b>${st.badge ? `<span class="badge ${st.badge[0]}">${st.badge[1]}</span>` : ''}</div>${bar(st.pct)}</a>`;
}
function vGoals() {
  const five = fiveGoal(); const y = currentYearGoal(); const m = currentMonthGoal(); const w = currentWeekGoal();
  const extras = S.goals.filter(g => g.level === 'extra' && live(g) && g.off_plan).sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''));
  const events = [...S.events].sort((a, b) => b.start_date.localeCompare(a.start_date));
  return `<div class="scr"><div class="top"><div class="lbl">Your ladder</div>${syncBtn()}</div><h1>Goals</h1>
  <div class="ladder" style="display:flex;flex-direction:column;gap:8px">${ladderCard(five, 0)}${ladderCard(y, 12)}${ladderCard(m, 24)}${ladderCard(w, 36, true)}</div>
  <a class="btn" href="#life/1" style="border-style:dashed">Life changed? Log an event</a>
  ${extras.length ? `<div class="lbl" style="font-size:11px">Not linked to a goal</div>${extras.map(x => `<a class="note warn" href="#goal/${x.id}" style="text-decoration:none;justify-content:space-between"><b>${esc(x.title)}${x.cost ? ' · ' + money(x.cost) : ''}</b><span>${fmtM(ym(x.due_date))}${x.fund === 'fun' ? ' · fun budget' : ''}</span></a>`).join('')}` : ''}
  ${events.length ? `<div class="lbl" style="font-size:11px">Life events</div><div class="card">${events.map((e, i) => `<div class="row ${i ? 'sep' : ''}" style="padding:6px 0;font-size:14px"><span>${fmtDY(e.start_date)} · ${esc(e.kind)}</span><span class="sm">${esc(CHOICE_NAME[e.choice] || 'logged')}</span></div>`).join('')}</div>` : ''}
  </div>${nav('goals')}`;
}

/* ----- Goal detail ----- */
function vGoal(id) {
  const g = G(id); if (!g) return `<div class="scr"><div class="empty">That goal isn't on this phone.</div><a class="btn" href="#goals">Back</a></div>${nav('goals')}`;
  const parent = g.parent_id ? G(g.parent_id) : null; const st = goalStats(g);
  const childLevel = CHILD_LEVEL[g.level]; const ch = childLevel ? kids(g.id, childLevel) : [];
  const ts = g.level === 'week' ? S.tasks.filter(t => t.goal_id === g.id).sort((a, b) => (a.due_date || '').localeCompare(b.due_date || '')) : [];
  let extra = '';
  if (g.level === 'year') {
    const m = yearMeasure(g);
    extra = `<div class="card"><div class="lbl" style="font-size:11px">How ${m.y} looks</div>
      <div class="row" style="font-size:14px"><span>${m.label}</span><b>${money(m.value)}</b></div>
      <div class="row" style="font-size:14px"><span>Target</span><b>${money(g.target)}</b></div>
      <div class="row sep" style="font-size:14px;padding-top:8px"><span>Savings forecast (household + rentals)</span><b>${money(m.p.save)}</b></div></div>`;
  }
  if (g.level === 'five') { const reach = reachDate(num(g.target)); extra = `<div class="card"><div class="row" style="font-size:14px"><span>Target</span><b>${money(g.target)} by ${fmtM(ym(g.due_date))}</b></div><div class="row" style="font-size:14px"><span>On current numbers you reach it</span><b>${reach ? fmtM(reach) : '—'}</b></div>${g.how ? `<div class="sm">${esc(g.how)}</div>` : ''}</div>`; }
  if (g.level === 'month' && num(g.units)) extra = `<div class="card"><div class="row" style="font-size:14px"><span>Units this month</span><b>${g.units}</b></div><div class="row" style="font-size:14px"><span>Each earns / month (from next month)</span><b>${money(g.unit_income != null ? g.unit_income : num(latestNumbers().rent_per_unit))}</b></div></div>`;
  if (g.level === 'extra') extra = `<div class="card"><div class="row" style="font-size:14px"><span>Cost</span><b>${money(g.cost)}</b></div><div class="row" style="font-size:14px"><span>Paid from</span><b>${g.fund === 'fun' ? 'Fun budget' : g.fund === 'plan' ? 'Savings (off-plan)' : '—'}</b></div></div>`;
  return `<div class="scr"><div class="top">${parent ? `<a class="link" href="#goal/${parent.id}">‹ ${esc(parent.title)}</a>` : `<a class="link" href="#goals">‹ Goals</a>`}${syncBtn()}</div>
  <div class="lbl">${LEVEL_NAME[g.level]} · ${fmtD(g.start_date)} – ${fmtDY(g.due_date)}${g.move_count ? ` · moved ${g.move_count}×` : ''}</div>
  <div class="row"><h1>${esc(g.title)}</h1>${g.status !== 'active' ? `<span class="badge ${g.status === 'done' ? 'b-ok' : 'b-grey'}">${g.status}</span>` : ''}</div>
  ${g.level !== 'extra' ? `${bar(st.pct)}<div class="sm">${esc(st.right)}</div>` : ''}
  ${extra}
  ${g.level === 'week' ? `<div class="card" style="padding:8px 16px;gap:0"><div class="lbl" style="font-size:11px;padding:6px 0">Tasks</div>${ts.map(x => `<div class="sep"><label class="tick ${x.status === 'done' ? 'done' : ''}"><input type="checkbox" data-act="tick" data-id="${x.id}" ${x.status === 'done' ? 'checked' : ''} ${x.status === 'cancelled' ? 'disabled' : ''}><span class="tt" style="flex:1;${x.status === 'cancelled' ? 'text-decoration:line-through;color:var(--grey)' : ''}">${esc(x.title)}</span><span class="sm">${fmtD(x.due_date)}</span></label></div>`).join('') || '<div class="sm sep" style="padding:10px 0">No tasks yet.</div>'}
    <div class="sep" style="display:flex;gap:8px;padding-top:8px"><input class="fld" id="newtask" placeholder="Add a task"><button class="btn small pri" data-act="addtask" data-id="${g.id}">Add</button></div></div>` : ''}
  ${childLevel ? `<div class="lbl" style="font-size:11px">${LEVEL_NAME[childLevel]} goals</div>${ch.map(c => { const s2 = goalStats(c); return `<a class="card" href="#goal/${c.id}" style="text-decoration:none;color:inherit;${c.status === 'cancelled' ? 'opacity:.55' : ''}"><div class="row"><b style="font-size:15px">${esc(c.title)}</b><span class="sm">${c.level === 'month' ? fmtM(ym(c.start_date)) : fmtD(c.start_date)}</span></div><div class="row"><span class="sm">${esc(s2.right)}</span>${c.status !== 'active' ? `<span class="badge ${c.status === 'done' ? 'b-ok' : 'b-grey'}">${c.status}</span>` : ''}</div></a>`; }).join('') || '<div class="sm">None yet.</div>'}
    ${g.level === 'month' && !ch.filter(live).length ? `<button class="btn pri" data-act="planweeks" data-id="${g.id}">${ICON.spark} Plan the weeks with Claude</button>` : ''}
    <button class="btn" data-act="addchild" data-id="${g.id}">+ Add a ${LEVEL_NAME[childLevel].toLowerCase()} goal</button>` : ''}
  <div class="lbl" style="font-size:11px">Actions</div>
  <div class="grid2">${g.status === 'active' ? `<button class="btn" data-act="gdone" data-id="${g.id}">${ICON.ok} Mark done</button>` : `<button class="btn" data-act="greopen" data-id="${g.id}">Reopen</button>`}<button class="btn" data-act="gedit" data-id="${g.id}">Edit</button></div>
  ${g.status === 'active' && ['month', 'week', 'extra'].includes(g.level) ? `<div class="grid2"><button class="btn" data-act="gmove" data-id="${g.id}" data-by="${g.level === 'week' ? 'week' : 'month'}">${g.level === 'week' ? 'Move a week' : 'Move a month'}</button><button class="btn danger" data-act="gcancel" data-id="${g.id}">Cancel</button></div>` : ''}
  </div>${nav('goals')}`;
}

/* ----- Add ----- */
function vAdd() {
  const weeks = S.goals.filter(g => g.level === 'week' && g.status === 'active').sort((a, b) => a.start_date.localeCompare(b.start_date));
  const goals = S.goals.filter(g => ['five', 'year', 'month', 'week'].includes(g.level) && g.status === 'active').sort((a, b) => ['five', 'year', 'month', 'week'].indexOf(a.level) - ['five', 'year', 'month', 'week'].indexOf(b.level) || (a.start_date || '').localeCompare(b.start_date || ''));
  const cw = currentWeekGoal();
  const seg = `<div class="grid2"><button class="chip ${ADD.type === 'task' ? 'on' : ''}" data-act="addtype" data-t="task">Task</button><button class="chip ${ADD.type === 'goal' ? 'on' : ''}" data-act="addtype" data-t="goal">Goal or expense</button></div>`;
  if (ADD.type === 'task') {
    return `<div class="scr"><div class="top"><h1>Add</h1><a class="link" href="#today">Close</a></div>${seg}
    <label class="f">Task<input class="fld" id="a_title" placeholder="e.g. Call CABS about the loan"></label>
    <div class="grid2"><label class="f">Day<input class="fld" id="a_date" type="date" value="${today()}"></label><label class="f">Time (optional)<input class="fld" id="a_time" type="time"></label></div>
    <label class="f">For which week goal?<select class="fld" id="a_week"><option value="">Pick by date automatically</option>${weeks.map(w => `<option value="${w.id}" ${cw && cw.id === w.id ? 'selected' : ''}>${esc(fmtD(w.start_date))} · ${esc(w.title)}</option>`).join('')}</select></label>
    <button class="btn pri" data-act="savetask">Add task</button></div>${nav('')}`;
  }
  return `<div class="scr"><div class="top"><h1>Add a goal</h1><a class="link" href="#today">Close</a></div>${seg}
  <label class="f">What<input class="fld" id="a_title" value="${esc(ADD.title || '')}" placeholder="e.g. Holiday in Mauritius"></label>
  <div class="grid2"><label class="f">When<input class="fld" id="a_date" type="date" value="${esc(ADD.date || addMonths(today(), 1))}"></label><label class="f">Cost ($)<input class="fld" id="a_cost" inputmode="decimal" value="${esc(ADD.cost || '')}" placeholder="0"></label></div>
  <label class="f">Which goal does it serve?<select class="fld" id="a_serves"><option value="">None — it's a treat / extra</option>${goals.map(g => `<option value="${g.id}" ${ADD.serves === g.id ? 'selected' : ''}>${LEVEL_NAME[g.level]} · ${esc(g.title)}</option>`).join('')}</select></label>
  <button class="btn" data-act="checkplan">Check it against my plan</button>
  <div id="plancheck">${ADD.checked ? planCheckHtml() : ''}</div></div>${nav('')}`;
}
function planCheck() {
  const cost = num(ADD.cost); const date = ADD.date || today(); const y = parse(date).getFullYear();
  const yg = S.goals.find(g => g.level === 'year' && live(g) && parse(g.due_date).getFullYear() === y) || currentYearGoal();
  const target = yg ? num(yg.target) : 0; const n = numbersAt(ym(date));
  const funUsed = S.goals.filter(g => g.level === 'extra' && live(g) && g.fund === 'fun' && parse(g.due_date || today()).getFullYear() === y).reduce((s, g) => s + num(g.cost), 0);
  const funLeft = num(n.fun_budget) - funUsed;
  const yp = yearProjection(y); const perMonth = yp.save / 12;
  return { cost, y, target, pct: target ? cost / target : 0, monthsPace: target ? cost / (target / 12) : 0, funLeft, fun: num(n.fun_budget), delay: perMonth > 0 ? cost / perMonth : null, save: yp.save };
}
function planCheckHtml() {
  if (ADD.serves) return `<div class="note ok">${ICON.ok}<span>This serves a goal in your plan.</span></div><button class="btn pri" data-act="savegoal" data-fund="">Add it</button>`;
  const c = planCheck();
  if (!c.cost) return `<div class="note warn">${ICON.warn}<span>It isn't linked to any goal, so it'll show under "Not linked". No cost, so no money impact.</span></div><button class="btn pri" data-act="savegoal" data-fund="">Add it</button>`;
  const big = c.pct >= 0.03 || c.cost > c.funLeft;
  return `<div class="card" style="border:1px solid ${big ? 'var(--amberline)' : 'var(--tintline)'}">
    <div style="display:flex;gap:8px;align-items:center;font-weight:600;color:${big ? 'var(--amber)' : 'var(--green2)'}">${big ? ICON.warn : ICON.ok}${big ? "That's a stretch on the money" : 'Fits your fun budget'}</div>
    <div class="grid2">${c.target ? `<div style="padding:10px;border-radius:10px;background:var(--bg)"><h2>${Math.round(c.pct * 100)}%</h2><div class="sm">of your ${c.y} target</div></div><div style="padding:10px;border-radius:10px;background:var(--bg)"><h2>${c.monthsPace.toFixed(1)} mo</h2><div class="sm">of income at goal pace</div></div>` : ''}</div>
    <div class="sm" style="color:var(--ink2)">Your ${c.y} fun budget is <b>${money(c.fun)}</b> with <b>${money(c.funLeft)}</b> left. ${c.cost > c.funLeft ? `This is <b>${money(c.cost - Math.max(0, c.funLeft))} over</b>.` : 'This fits inside it.'} ${c.delay ? `If it comes out of savings instead, it's about <b>${c.delay.toFixed(1)} months</b> of your planned saving.` : ''}</div></div>
  <button class="btn pri" data-act="savegoal" data-fund="fun">${c.cost <= c.funLeft ? 'Pay from my fun budget' : `Fit it to my ${money(c.funLeft > 0 ? c.funLeft : 0)} fun budget`}</button>
  <div class="grid2"><button class="btn" data-act="addnextyear">Move to ${c.y + 1}</button><button class="btn warn" data-act="savegoal" data-fund="plan">Add anyway</button></div>
  <div class="sm" style="text-align:center">"Add anyway" keeps it, marked as off-plan, and takes it off your savings forecast.</div>`;
}

/* ----- Review (Sunday sweep) ----- */
function reviewItems() {
  const t = today(); const isSun = new Date().getDay() === 0;
  const tasks = S.tasks.filter(x => x.status === 'open' && x.due_date && (x.due_date < t || (isSun && x.due_date <= t))).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const months = S.goals.filter(g => g.level === 'month' && g.status === 'active' && g.due_date && g.due_date < t);
  return [...months.map(g => ({ kind: 'goal', id: g.id })), ...tasks.map(x => ({ kind: 'task', id: x.id }))];
}
function vReview() {
  const items = reviewItems(); const w = currentWeekGoal(); const wt = w ? tasksOf(w.id) : []; const wd = wt.filter(x => x.status === 'done').length;
  const d = new Date(); const ws = weekStartMon(today());
  const head = `<div class="top"><div class="lbl">Review · week of ${fmtD(ws)}</div>${syncBtn()}</div>`;
  if (!items.length && REV.counts) {
    const c = REV.counts; const parts = Object.entries(c).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`);
    put('weekly_reviews', { week_start: ws, summary: { ...c, week_done: wd, week_total: wt.length } });
    REV.summary = `${fmtD(today())}: ${parts.join(', ') || 'nothing to change'}. This week ${wd} of ${wt.length} tasks done.`; REV.counts = null;
  }
  if (!items.length) {
    return `<div class="scr">${head}<h1>All sorted</h1>${w ? `<div class="card"><div class="row"><span class="lbl" style="font-size:11px">This week · ${esc(w.title)}</span><span class="sm">${wd} of ${wt.length}</span></div>${bar(wt.length ? wd / wt.length * 100 : 0)}</div>` : ''}
    <div class="note ok">${ICON.ok}<span>Nothing unfinished from earlier days. ${d.getDay() === 0 ? 'Good week.' : 'Come back Sunday evening for the weekly sweep.'}</span></div>
    ${REV.summary ? `<div class="card"><b>Last sweep</b><div class="sm">${esc(REV.summary)}</div></div>` : ''}</div>${nav('review')}`;
  }
  if (REV.i >= items.length) REV.i = 0;
  const it = items[REV.i];
  const progress = `<div class="row" style="font-size:12px;font-weight:600;color:var(--grey)"><span>UNFINISHED · ${REV.i + 1} OF ${items.length}</span></div>`;
  if (it.kind === 'goal') {
    const g = G(it.id);
    return `<div class="scr">${head}<h1>${esc(fmtM(ym(g.start_date)))} has ended</h1>${trail(g)}
    <div class="card" style="gap:14px">${progress}<div><h2>${esc(g.title)}</h2><div class="sm">Month goal${num(g.units) ? ` · ${g.units} units` : ''} · not marked done</div></div>
    <button class="opt" data-act="rgdone" data-id="${g.id}">${ICON.ok}<span>It's done</span></button>
    <button class="opt" data-act="gmove" data-id="${g.id}" data-by="month">${ICON.cal}<span>Move to next month</span><span class="h">see the ripple</span></button>
    <button class="opt" data-act="gcancel" data-id="${g.id}" style="color:var(--red)">${ICON.x}<span>Cancel it</span><span class="h">asks why</span></button></div></div>${nav('review')}`;
  }
  const x = T(it.id); const g = x.goal_id ? G(x.goal_id) : null;
  if (x.move_count >= 3) return vSlipping(x, g, head, progress);
  return `<div class="scr">${head}<h1>${w ? `${esc(w.title)}` : 'Weekly sweep'}</h1>
  ${w ? `<div class="row sm"><span>${wd} of ${wt.length} tasks done this week</span><span>${items.length} to sort out</span></div>${bar(wt.length ? wd / wt.length * 100 : 0)}` : ''}
  ${trail(g)}
  <div class="card" style="gap:12px">${progress.replace('</span></div>', `</span><span>Moved ${x.move_count}×</span></div>`)}
    <div><h2>${esc(x.title)}</h2><div class="sm">Was due ${fmtD(x.due_date)}${x.progress_note ? ` · progress: ${esc(x.progress_note)}` : ''}</div></div>
    ${REV.mode === 'partial' ? `<label class="f">What got done?<input class="fld" id="r_note" placeholder="e.g. Found the financier, terms not agreed"></label><button class="btn pri" data-act="rpartial" data-id="${x.id}">Save & carry to next week</button><button class="link" data-act="rmode" data-m="">Back</button>` :
    REV.mode === 'split' ? `<label class="f">What's left for later?<input class="fld" id="r_split" value="${esc(x.title)} (part 2)"></label><label class="f">What got done now?<input class="fld" id="r_note" placeholder="Optional"></label><button class="btn pri" data-act="rsplit" data-id="${x.id}">Split it</button><button class="link" data-act="rmode" data-m="">Back</button>` :
    REV.mode === 'cancel' ? cancelPicker('rcancel', x.id) :
    `<button class="opt" data-act="rmove" data-id="${x.id}" data-by="week">${ICON.arrow}<span>Move to next week</span></button>
     <button class="opt" data-act="rmove" data-id="${x.id}" data-by="month">${ICON.cal}<span>Move to next month</span></button>
     <button class="opt" data-act="rmode" data-m="partial">${ICON.half}<span>Partly done</span><span class="h">log progress</span></button>
     <button class="opt" data-act="rmode" data-m="split">${ICON.split}<span>Split it</span><span class="h">part now, part later</span></button>
     <button class="opt" data-act="rmode" data-m="cancel" style="color:var(--red)">${ICON.x}<span>Cancel task</span><span class="h">asks why</span></button>`}
  </div>
  ${!REV.mode ? `<div class="sm" style="text-align:center">Not now? <button class="link" data-act="rallnext">Move all ${items.length} to next week</button></div>` : ''}
  </div>${nav('review')}`;
}
function revCount(k) { REV.counts = REV.counts || { moved: 0, 'partly done': 0, split: 0, cancelled: 0, 'broken down': 0, done: 0 }; REV.counts[k]++; }
function cancelPicker(act, id) {
  return `<div class="lbl" style="font-size:11px">Why cancel it?</div><div class="chips">${['No money', 'No longer needed', 'Changed plan', 'Done another way'].map(r => `<button class="chip" data-act="${act}" data-id="${id}" data-r="${r}">${r}</button>`).join('')}</div><button class="link" data-act="rmode" data-m="">Back</button>`;
}
function vSlipping(x, g, head, progress) {
  const hist = [{ to: (x.history[0] && x.history[0].from) || x.due_date }, ...x.history].slice(-5);
  const blockers = ['Waiting on someone', 'No money', 'No time', 'Not sure how', 'Something else'];
  return `<div class="scr">${head}${progress}
  <div class="note warn" style="font-weight:600;font-size:14px">${ICON.warn}<span>This one keeps slipping</span></div>
  <div><h1>${esc(x.title)}</h1><div class="sm">Moved ${x.move_count} times${g ? ` · for ${esc(g.title)}` : ''}</div></div>
  <div class="card"><div class="lbl" style="font-size:11px">History</div><div class="hist" style="--n:${hist.length}">${hist.map((h, i) => `<div><i></i><span>${fmtD(h.to)}<br><span class="sm">${i ? 'moved' : 'planned'}</span></span></div>`).join('')}</div></div>
  <h3>What's actually blocking it?</h3>
  <div class="chips">${blockers.map(b => `<button class="chip ${REV.blocker === b ? 'on' : ''}" data-act="rblock" data-b="${b}">${b}</button>`).join('')}</div>
  <label class="f" style="font-weight:500;color:var(--grey)">Tell me more (optional)<textarea class="fld" id="r_bnote" rows="2" placeholder="e.g. council keeps losing my file">${esc(REV.note)}</textarea></label>
  ${REV.ai ? `<div class="card" style="border:1px solid var(--tintline)"><div style="display:flex;gap:8px;font-weight:600;color:var(--green2)">${ICON.spark} Claude suggests</div><div class="sm" style="color:var(--ink2)">${esc(REV.ai.advice || '')}</div>${(REV.ai.steps || []).map((s, i) => `<label class="tick"><input type="checkbox" data-aistep="${i}" checked><span>${esc(s)}</span></label>`).join('')}<button class="btn pri" data-act="raisteps" data-id="${x.id}">Add these as tasks next week</button></div>` :
    `<button class="btn pri" data-act="runblock" data-id="${x.id}">${REV.busy ? '<div class="spin"></div> Thinking…' : ICON.spark + ' Ask Claude to break it down'}</button>`}
  ${REV.mode === 'cancel' ? cancelPicker('rcancel', x.id) : `<div class="grid2"><button class="btn" data-act="rmove" data-id="${x.id}" data-by="week">Move again</button><button class="btn danger" data-act="rmode" data-m="cancel">Cancel task</button></div>`}
  </div>${nav('review')}`;
}

/* ----- Life events ----- */
const LIFE_KINDS = ['Lost my job', 'Partner lost job', 'New baby', 'Illness or injury', 'Extra income', 'Moved house', 'Something else'];
const CHOICE_NAME = { date: 'moved the date', target: 'lowered the target', pause: 'paused', steps: 'changed the steps', none: 'logged only' };
function lifeVersions() {   // the numbers as they'd be with this event
  const L = LIFE; const base = numbersAt(ym(L.start));
  const changed = { ...base }; Object.entries(L.changes).forEach(([k, v]) => { if (v !== '' && v != null) changed[k] = num(v); });
  const vs = [...S.numbers, { id: 'tmp1', effective_from: monthStart(L.start), data: changed, created_at: '9999' }];
  if (L.temporary && L.end) vs.push({ id: 'tmp2', effective_from: monthStart(addMonths(L.end, 0)), data: base, created_at: '9999z' });
  return { vs, changed, base };
}
function vLife(step) {
  if (!LIFE) LIFE = { kind: LIFE_KINDS[0], start: today(), end: addMonths(today(), 3), temporary: true, changes: { salary_self: 0 }, choice: 'date' };
  const L = LIFE; const head = t => `<div class="top"><div class="lbl">Life event · ${step} of 3</div>${step > 1 ? `<a class="link" href="#life/${step - 1}">‹ Back</a>` : `<a class="link" href="#goals">Close</a>`}</div>${steps(step, 3)}`;
  if (step === 1) {
    const cur = numbersAt(ym(L.start));
    return `<div class="scr">${head()}<h1>Something big changed?</h1>
    <div class="grid2">${LIFE_KINDS.map(k => `<button class="chip ${L.kind === k ? 'on' : ''}" style="border-radius:12px;text-align:left" data-act="lkind" data-k="${k}">${k}</button>`).join('')}</div>
    <div class="grid2"><label class="f">From<input class="fld" id="l_start" type="date" value="${L.start}"></label><label class="f">Until (if temporary)<input class="fld" id="l_end" type="date" value="${L.end || ''}" ${L.temporary ? '' : 'disabled'}></label></div>
    <div class="grid2"><button class="chip ${L.temporary ? 'on' : ''}" style="border-radius:12px" data-act="ltemp" data-v="1">Temporary</button><button class="chip ${!L.temporary ? 'on' : ''}" style="border-radius:12px" data-act="ltemp" data-v="0">Permanent</button></div>
    <div class="card"><div class="lbl" style="font-size:11px">What changes in your numbers (per month)</div>
      ${Object.keys(L.changes).map(k => `<div class="row sep" style="min-height:44px;font-size:14px"><span>${esc((ALL_FIELDS.find(f => f[0] === k) || [k, k])[1])}<br><span class="sm">now ${money(num(cur[k]))}</span></span><span style="display:flex;gap:6px;align-items:center"><input class="fld num" data-lc="${k}" inputmode="decimal" value="${esc(L.changes[k])}"><button class="link" data-act="ldelchg" data-k="${k}" aria-label="Remove">✕</button></span></div>`).join('')}
      <div class="sep" style="display:flex;gap:8px;padding-top:8px"><select class="fld" id="l_addf">${ALL_FIELDS.filter(([k]) => !(k in L.changes)).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select><button class="btn small" data-act="laddchg">+ Add</button></div></div>
    <div class="sm" style="text-align:center">Nothing before ${fmtD(L.start)} changes. Your history stays as it is.</div>
    <button class="btn pri" data-act="l1">See what it does to the plan</button></div>`;
  }
  const five = fiveGoal(); const yg = currentYearGoal(); const y = yg ? parse(yg.due_date).getFullYear() : new Date().getFullYear();
  const { vs } = lifeVersions();
  const before = { save: yearProjection(y).save, reach: five ? reachDate(num(five.target)) : null };
  const after = { save: yearProjection(y, S.goals, vs).save, reach: five ? reachDate(num(five.target), S.goals, vs) : null };
  if (step === 2) {
    const ba = (l, b, a, warn) => `<div class="sep" style="padding:10px 0"><div class="sm">${l}</div><div style="display:flex;gap:8px;align-items:center;font-size:15px"><span class="sm" style="text-decoration:line-through">${b}</span><span class="sm">→</span><b style="color:${warn ? 'var(--amber)' : 'var(--ink)'}">${a}</b></div></div>`;
    return `<div class="scr">${head()}<h1>What "${esc(L.kind.toLowerCase())}" does to the plan</h1>
    <div class="card" style="gap:0"><div class="lbl" style="font-size:11px;padding-bottom:6px">Before → after</div>
      ${ba(`${y} savings forecast`, money(before.save), money(after.save), after.save < before.save)}
      ${five ? ba(`${money(five.target)} reached`, before.reach ? fmtM(before.reach) : '—', after.reach ? fmtM(after.reach) : 'not within 40 years', (after.reach || '9999') > (before.reach || '0')) : ''}
      ${five ? ba('Goal date', fmtM(ym(five.due_date)), (after.reach && after.reach <= ym(five.due_date)) ? 'still on track' : 'missed on these numbers', !(after.reach && after.reach <= ym(five.due_date))) : ''}
    </div>
    <div class="sm">From ${fmtDY(L.start)} you're judged against the new plan. Before that, the old one.</div>
    <a class="btn pri" href="#life/3">Choose how to adjust</a></div>`;
  }
  const pm = L.temporary && L.end ? Math.max(1, monthsBetween(L.start, L.end)) : 3;
  const opt = (k, t, s) => `<button class="radio ${L.choice === k ? 'on' : ''}" data-act="lchoice" data-k="${k}"><span class="dot"></span><span style="display:flex;flex-direction:column;gap:2px"><b style="font-size:15px">${t}</b><span class="sm">${s}</span></span></button>`;
  return `<div class="scr">${head()}<h1>How do you want to adjust?</h1>
  ${opt('date', 'Keep the goal, move the date', five ? `${money(five.target)} by ${after.reach ? fmtM(after.reach) : 'a later date'}` : '')}
  ${opt('target', 'Keep the date, lower the target', five ? `${money(Math.max(0, Math.round(cumulativeBy(ym(five.due_date), S.goals, vs) / 1000) * 1000))} by ${fmtM(ym(five.due_date))}` : '')}
  ${opt('pause', `Pause for ${pm} month${pm > 1 ? 's' : ''}`, `Every goal and task from ${fmtD(L.start)} shifts ${pm} month${pm > 1 ? 's' : ''} later`)}
  ${opt('steps', 'Change the steps', 'Claude redrafts the rest of the year\'s months from the event date')}
  ${opt('none', 'Just log it', 'Keep the plan as it is for now')}
  <div class="note ok">${ICON.review}<span>Your history will show: <b>${fmtDY(L.start)} · ${esc(L.kind)} · plan recalibrated.</b> No entries are erased.</span></div>
  <button class="btn pri" data-act="lsave">${LIFE.busy ? '<div class="spin"></div> Working…' : 'Recalibrate'}</button></div>`;
}

/* ----- More ----- */
function vMore() {
  const st = S.settings?.data || {}; const rem = st.reminders || {};
  const pushOK = 'serviceWorker' in navigator && 'PushManager' in window;
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  return `<div class="scr"><div class="top"><h1>More</h1>${syncBtn()}</div>
  <div class="card"><div class="row"><b>Sync</b><span class="sm">${S.lastSync ? 'Last ' + new Date(S.lastSync).toLocaleString() : 'Never'}</span></div>
    <div class="sm">${S.queue.length} change${S.queue.length === 1 ? '' : 's'} waiting to upload.${S.syncError ? `<br><span style="color:var(--red)">${esc(S.syncError)}</span>` : ''}</div>
    <button class="btn" data-act="syncnow">Sync now</button></div>
  <a class="card" href="#numbers" style="text-decoration:none;color:inherit"><div class="row"><b>Your numbers</b><span class="link">Open ›</span></div><div class="sm">Household income, spending, rentals, savings. Update on the 1st of each month.</div></a>
  <div class="card"><div class="row"><b>Google Calendar &amp; Tasks</b><span class="badge ${st.gcal_connected ? 'b-ok' : 'b-grey'}">${st.gcal_connected ? 'Connected' : 'Not connected'}</span></div>
    <div class="sm">Week goals appear as all-day blocks; tasks go to a "True Bearing" list in Google Tasks. Ticks you make in Google come back here.${S.lastCal ? ' Last synced ' + new Date(S.lastCal).toLocaleString() + '.' : ''}</div>
    ${st.gcal_connected ? `<button class="btn" data-act="calsync">Sync calendar now</button>` : ''}<button class="btn ${st.gcal_connected ? '' : 'pri'}" data-act="calconnect">${st.gcal_connected ? 'Reconnect Google' : 'Connect Google Calendar'}</button></div>
  <div class="card"><div class="row"><b>Lock-screen reminders</b><span class="badge ${perm === 'granted' ? 'b-ok' : 'b-grey'}">${perm === 'granted' ? 'On' : perm === 'denied' ? 'Blocked' : 'Off'}</span></div>
    ${!pushOK ? '<div class="note warn">This browser can\'t do push. On iPhone, add True Bearing to your Home Screen first and open it from there.</div>' :
      perm === 'denied' ? '<div class="note warn">Notifications are blocked. Allow them in your phone settings → Apps → Chrome (or True Bearing) → Notifications.</div>' :
      `<div class="sm">So the 7pm nudge, Sunday review and month-end scorecard reach you like a text, even with the app closed.</div>
       ${perm === 'granted' ? '' : '<button class="btn pri" data-act="pushon">Turn on reminders</button>'}`}
    ${perm === 'granted' ? `${[['daily', '7pm nudge (only if nothing ticked)'], ['weekly', 'Sunday 6pm review'], ['monthly', 'Month-end scorecard']].map(([k, l]) => `<label class="tick"><input type="checkbox" data-act="rempref" data-k="${k}" ${rem[k] !== false ? 'checked' : ''}><span>${l}</span></label>`).join('')}
      <div class="grid2"><button class="btn" data-act="pushtest">Send a test</button><button class="btn" data-act="pushon">Re-register phone</button></div>` : ''}</div>
  <div class="card"><b>Purpose</b><div class="sm">A program that helps you reach the goals you set, and holds you accountable to them.</div></div>
  <div class="grid2"><button class="btn" data-act="export">Back up (download)</button><button class="btn" data-act="restartsetup">Redo setup</button></div>
  <button class="btn danger" data-act="signout">Sign out</button>
  <div class="sm" style="text-align:center">True Bearing ${esc(APP_VERSION)}${S.user ? ' · ' + esc(S.user.email || '') : ''}</div>
  </div>${nav('more')}`;
}

/* ================= actions ================= */
function moveTask(x, by, extra = {}) {
  const to = by === 'month' ? addMonths(x.due_date || today(), 1) : addDays(x.due_date || today(), 7);
  const newWeek = coveringGoal('week', to);
  put('tasks', { ...x, ...extra, due_date: to, goal_id: newWeek ? newWeek.id : x.goal_id, move_count: (x.move_count || 0) + 1, history: [...(x.history || []), { from: x.due_date, to, at: today() }] });
  return to;
}
function shiftGoal(g, months, days) {
  const f = d => d ? (months ? addMonths(d, months) : addDays(d, days)) : d;
  const s2 = months && g.level === 'month' ? monthStart(f(g.start_date)) : f(g.start_date);
  const d2 = months && g.level === 'month' ? monthEnd(f(g.start_date)) : f(g.due_date);
  return { ...g, start_date: s2, due_date: d2, move_count: (g.move_count || 0) + 1, history: [...(g.history || []), { from: g.due_date, to: d2, at: today() }] };
}
function rippleModal(g, by) {
  const months = by === 'month' ? 1 : 0; const days = by === 'week' ? 7 : 0;
  const moved = shiftGoal(g, months, days);
  const after = S.goals.map(x => x.id === g.id ? moved : x);
  const yg = g.level === 'month' ? G(g.parent_id) : null;
  const five = fiveGoal();
  let rows = '';
  if (yg) {
    const m0 = yearMeasure(yg), m1 = yearMeasure(yg, after);
    const sibs = kids(yg.id, 'month').filter(m => live(m) && ym(m.due_date) === ym(g.due_date));
    rows += `<div class="row sep" style="padding:10px 0"><div><b style="font-size:14px">${esc(fmtM(ym(g.due_date)))}</b><div class="sm">${sibs.length - 1 ? `${sibs.length - 1} other month goal${sibs.length > 2 ? 's' : ''} stay` : 'Nothing else planned this month'}</div></div><span class="badge b-warn">Moves out</span></div>`;
    rows += `<div class="row sep" style="padding:10px 0"><div><b style="font-size:14px">${esc(yg.title)}</b><div class="sm">${money(m0.value)} → ${money(m1.value)}</div></div><span class="badge ${m1.value >= num(yg.target) ? 'b-ok' : 'b-warn'}">${m1.value >= num(yg.target) ? 'On track' : 'Short'}</span></div>`;
  }
  if (five) { const r0 = reachDate(num(five.target)), r1 = reachDate(num(five.target), after); rows += `<div class="row sep" style="padding:10px 0"><div><b style="font-size:14px">${esc(five.title)}</b><div class="sm">5-year goal</div></div><span class="sm">${r0 === r1 ? 'No change' : `${r0 ? fmtM(r0) : '—'} → ${r1 ? fmtM(r1) : '—'}`}</span></div>`; }
  const depWeeks = g.level === 'month' ? kids(g.id, 'week').filter(w => w.status === 'active') : [];
  const depTasks = g.level === 'month' ? depWeeks.flatMap(w => S.tasks.filter(t => t.goal_id === w.id && t.status === 'open')) : g.level === 'week' ? S.tasks.filter(t => t.goal_id === g.id && t.status === 'open') : [];
  openModal(`<div class="lbl">Move to next ${by}</div><h2>${esc(g.title)} → ${by === 'month' ? esc(fmtM(ym(moved.due_date))) : fmtD(moved.start_date)}</h2>
    ${rows ? `<div class="card" style="gap:0"><div class="lbl" style="font-size:11px;padding-bottom:4px">Effect on your goals</div>${rows}</div>` : ''}
    ${depWeeks.length + depTasks.length ? `<div class="card"><label class="tick"><input type="checkbox" id="mv_deps" checked><span>Move the ${depWeeks.length ? depWeeks.length + ' week goal' + (depWeeks.length > 1 ? 's' : '') + ' and ' : ''}${depTasks.length} open task${depTasks.length === 1 ? '' : 's'} that depend on this too</span></label></div>` : ''}
    ${S.settings?.data?.gcal_connected ? `<div class="sm" style="display:flex;gap:8px;align-items:center">${ICON.cal} Google Calendar entries move with it.</div>` : ''}
    <button class="btn pri" data-act="domove" data-id="${g.id}" data-by="${by}">Move it</button><button class="btn" data-act="closemodal">Pick something else</button>`);
}
function doMove(id, by) {
  const g = G(id); const months = by === 'month' ? 1 : 0; const days = by === 'week' ? 7 : 0;
  const deps = document.getElementById('mv_deps')?.checked;
  put('goals', shiftGoal(g, months, days));
  if (deps) {
    const weeks = g.level === 'month' ? kids(g.id, 'week').filter(w => w.status === 'active') : [];
    weeks.forEach(w => put('goals', shiftGoal(w, months, days)));
    const tids = g.level === 'month' ? weeks.flatMap(w => S.tasks.filter(t => t.goal_id === w.id && t.status === 'open')) : S.tasks.filter(t => t.goal_id === g.id && t.status === 'open');
    tids.forEach(t => { const to = months ? addMonths(t.due_date || today(), months) : addDays(t.due_date || today(), days); put('tasks', { ...t, due_date: to, history: [...(t.history || []), { from: t.due_date, to, at: today(), with: g.id }] }); });
  }
  closeModal(); toast('Moved. The plan has been updated.'); render();
}
function inputVal(id) { const el = document.getElementById(id); return el ? el.value : ''; }
async function lifeSave() {
  const L = LIFE; L.busy = true; render();
  const { changed, base } = lifeVersions();
  const ev = put('life_events', { kind: L.kind, start_date: L.start, end_date: L.temporary ? L.end : null, temporary: L.temporary, changes: L.changes, choice: L.choice });
  put('numbers_versions', { effective_from: monthStart(L.start), data: changed, reason: 'Life event: ' + L.kind, life_event_id: ev.id });
  if (L.temporary && L.end) put('numbers_versions', { effective_from: monthStart(L.end), data: base, reason: 'Back to normal after: ' + L.kind, life_event_id: ev.id });
  const five = fiveGoal(); let detail = {};
  if (L.choice === 'date' && five) { const r = reachDate(num(five.target)); const nd = r ? monthEnd(r + '-01') : addMonths(five.due_date, 12); detail = { from: five.due_date, to: nd }; put('goals', { ...five, due_date: nd, history: [...(five.history || []), { from: five.due_date, to: nd, at: today(), why: L.kind }] }); }
  if (L.choice === 'target' && five) { const nt = Math.max(0, Math.round(cumulativeBy(ym(five.due_date)) / 1000) * 1000); detail = { from: five.target, to: nt }; put('goals', { ...five, target: nt, history: [...(five.history || []), { target_from: five.target, target_to: nt, at: today(), why: L.kind }] }); }
  if (L.choice === 'pause') {
    const pm = L.temporary && L.end ? Math.max(1, monthsBetween(L.start, L.end)) : 3; detail = { months: pm };
    S.goals.filter(g => ['month', 'week'].includes(g.level) && g.status === 'active' && g.start_date >= L.start).forEach(g => put('goals', shiftGoal(g, pm, 0)));
    S.tasks.filter(t => t.status === 'open' && t.due_date >= L.start).forEach(t => put('tasks', { ...t, due_date: addMonths(t.due_date, pm), history: [...(t.history || []), { from: t.due_date, to: addMonths(t.due_date, pm), at: today(), why: 'pause' }] }));
  }
  if (L.choice === 'steps') {
    const yg = currentYearGoal();
    if (yg) {
      const future = kids(yg.id, 'month').filter(m => m.status === 'active' && m.start_date >= monthStart(L.start) && !kids(m.id, 'week').length);
      try {
        const r = await callFn('claude-assist', { mode: 'draft_months', data: { five, year: { title: yg.title, target: yg.target, note: `Life event from ${L.start}: ${L.kind}. Only plan months from ${ym(L.start)} onward; earlier months are fixed.` }, yearNum: parse(yg.due_date).getFullYear(), numbers: changed } }, 60000);
        const byMonth = Object.fromEntries((r.result.months || []).map(m => [m.month, m]));
        future.forEach(m => { const d = byMonth[ym(m.start_date)]; if (d) put('goals', { ...m, title: d.title || m.title, units: d.units ?? null, unit_income: d.unit_income ?? m.unit_income, history: [...(m.history || []), { redrafted: today(), why: L.kind }] }); });
        detail = { redrafted: future.length };
      } catch (e) { toast("Couldn't reach Claude: " + e.message + '. Edit the months yourself from the Goals ladder.'); detail = { redrafted: 0 }; }
    }
  }
  put('life_events', { ...ev, choice_detail: detail });
  LIFE = null; toast('Plan recalibrated. History kept ✓'); go('goals');
}
async function pushOn() {
  try {
    if (!CFG.VAPID_PUBLIC_KEY || /YOUR-/.test(CFG.VAPID_PUBLIC_KEY)) throw new Error('VAPID public key missing in index.html');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { render(); return toast('Notifications not allowed.'); }
    const reg = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(CFG.VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - CFG.VAPID_PUBLIC_KEY.length % 4) % 4)), c => c.charCodeAt(0));
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON();
    const { error } = await withTimeout(sb.from('push_subscriptions').upsert({ user_id: S.user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, last_error: null, updated_at: new Date().toISOString() }, { onConflict: 'endpoint' }), 8000);
    if (error) throw error;
    toast('Reminders on ✓ Tap "Send a test" to check.'); render();
  } catch (e) { toast('Reminders: ' + (e.message || e)); render(); }
}
const ACT = {
  signin: () => signIn(true),
  syncnow: () => sync(true),
  closemodal: closeModal,
  // wizard
  wkind: el => { W.five.title = inputVal('f_title'); W.five.target = inputVal('f_target'); W.five.due = inputVal('f_due'); W.five.how = inputVal('f_how'); W.five.kind = el.dataset.k; saveW(); render(); },
  w1: () => { Object.assign(W.five, { title: inputVal('f_title').trim(), target: inputVal('f_target'), due: inputVal('f_due'), how: inputVal('f_how') }); if (!W.five.title) return toast('Write your 5-year goal first.'); saveW(); go('setup/2'); },
  w2: () => { const yn = +inputVal('y_year') || W.year.yearNum; if (yn !== W.year.yearNum) W.months = []; Object.assign(W.year, { title: inputVal('y_title').trim(), target: inputVal('y_target'), yearNum: yn }); if (!W.year.title) return toast('Write this year\'s goal first.'); saveW(); go('setup/3'); if (!W.months.length) draftMonths(); },
  wdraftm: () => { readWizardInputs(); draftMonths(); },
  w3: () => {
    readWizardInputs(); const t = today(); const ty = parse(t).getFullYear();
    W.firstMonthIdx = W.year.yearNum === ty ? parse(t).getMonth() : 0; W.firstMonth = `${W.year.yearNum}-${pad(W.firstMonthIdx + 1)}`;
    if (!W.weeks.length || ym(W.weeks[0].start) !== W.firstMonth) { W.weeks = []; saveW(); go('setup/4'); draftWeeks(); } else { saveW(); go('setup/4'); }
  },
  wdraftw: () => { readWizardInputs(); draftWeeks(); },
  w4: () => { readWizardInputs(); go('setup/5'); },
  w5: () => { W.numbers = { ...W.numbers, ...readNumbers() }; saveW(); commitWizard(); },
  restartsetup: () => { if (fiveGoal() && !confirm('Start a new plan? Your current goals stay saved, but the app will follow the new 5-year goal.')) return; const f = fiveGoal(); if (f) put('goals', { ...f, status: 'paused' }); W = null; localStorage.removeItem(WIZ_KEY); go('setup/1'); },
  // today / tasks
  tick: el => { const x = T(el.dataset.id); if (!x) return; const done = el.checked; put('tasks', { ...x, status: done ? 'done' : 'open', done_at: done ? new Date().toISOString() : null }); setTimeout(render, 150); },
  addtask: el => { const t = inputVal('newtask').trim(); if (!t) return; const w = G(el.dataset.id); put('tasks', { goal_id: w.id, title: t, due_date: today() > w.start_date && today() <= w.due_date ? today() : w.start_date }); render(); },
  addtype: el => { ADD = { type: el.dataset.t }; render(); },
  savetask: () => { const title = inputVal('a_title').trim(); if (!title) return toast('Write the task first.'); const date = inputVal('a_date') || today(); const wk = inputVal('a_week') || coveringGoal('week', date)?.id || null; put('tasks', { title, due_date: date, due_time: inputVal('a_time') || null, goal_id: wk }); toast(wk ? 'Task added ✓' : 'Task added — not linked to a week goal'); ADD = { type: 'task' }; go('today'); },
  checkplan: () => { ADD = { ...ADD, title: inputVal('a_title').trim(), date: inputVal('a_date'), cost: inputVal('a_cost'), serves: inputVal('a_serves'), checked: true }; if (!ADD.title) return toast('Say what it is first.'); render(); },
  addnextyear: () => { ADD.date = addMonths(ADD.date || today(), 12); toast(`Moved to ${parse(ADD.date).getFullYear()} — check again or add it.`); render(); },
  savegoal: el => {
    const fund = el.dataset.fund || null; const parent = ADD.serves ? G(ADD.serves) : null; const date = ADD.date || today();
    if (parent && parent.level === 'week') { put('tasks', { goal_id: parent.id, title: ADD.title, due_date: date }); }
    else if (parent) { const lvl = CHILD_LEVEL[parent.level]; const s = lvl === 'month' ? monthStart(date) : lvl === 'week' ? date : `${parse(date).getFullYear()}-01-01`; const e = lvl === 'month' ? monthEnd(date) : lvl === 'week' ? addDays(date, 6) : `${parse(date).getFullYear()}-12-31`; put('goals', { level: lvl, parent_id: parent.id, title: ADD.title, kind: parent.kind, cost: numOrNull(ADD.cost), start_date: s, due_date: e }); }
    else { const c = planCheck(); const cost = num(ADD.cost); const fitCost = fund === 'fun' && cost > c.funLeft ? Math.max(0, c.funLeft) : cost; put('goals', { level: 'extra', title: ADD.title, cost: fitCost || null, fund: cost ? fund : null, off_plan: true, start_date: date, due_date: date, note: fitCost !== cost ? `Trimmed from ${money(cost)} to fit the fun budget` : null }); }
    toast(fund === 'plan' ? 'Added — marked off-plan and taken off your forecast.' : 'Added ✓'); ADD = { type: 'task' }; go('goals');
  },
  // goals
  gdone: el => { const g = G(el.dataset.id); put('goals', { ...g, status: 'done' }); toast('Marked done ✓'); render(); },
  greopen: el => { const g = G(el.dataset.id); put('goals', { ...g, status: 'active' }); render(); },
  rgdone: el => { const g = G(el.dataset.id); revCount('done'); put('goals', { ...g, status: 'done' }); toast('Done ✓'); render(); },
  gmove: el => rippleModal(G(el.dataset.id), el.dataset.by),
  domove: el => doMove(el.dataset.id, el.dataset.by),
  gcancel: el => openModal(`<h2>Cancel "${esc(G(el.dataset.id).title)}"?</h2><div class="sm">It moves to history with your reason. Nothing is deleted.</div>${cancelPicker('gcancelr', el.dataset.id).replace('<button class="link" data-act="rmode" data-m="">Back</button>', '<button class="btn" data-act="closemodal">Keep it</button>')}`),
  gcancelr: el => { const g = G(el.dataset.id); put('goals', { ...g, status: 'cancelled', cancel_reason: el.dataset.r }); if (g.level === 'week') S.tasks.filter(t => t.goal_id === g.id && t.status === 'open').forEach(t => put('tasks', { ...t, status: 'cancelled', cancel_reason: 'Week cancelled: ' + el.dataset.r })); closeModal(); toast('Cancelled — kept in history.'); render(); },
  gedit: el => {
    const g = G(el.dataset.id);
    openModal(`<h2>Edit ${LEVEL_NAME[g.level].toLowerCase()} goal</h2><label class="f">Title<input class="fld" id="e_title" value="${esc(g.title)}"></label>
      <div class="grid2"><label class="f">Start<input class="fld" type="date" id="e_start" value="${g.start_date || ''}"></label><label class="f">Due<input class="fld" type="date" id="e_due" value="${g.due_date || ''}"></label></div>
      ${['five', 'year'].includes(g.level) ? `<label class="f">Target ($)<input class="fld" id="e_target" inputmode="decimal" value="${esc(g.target ?? '')}"></label>` : ''}
      ${g.level === 'month' ? `<div class="grid2"><label class="f">Units<input class="fld" id="e_units" inputmode="numeric" value="${esc(g.units ?? '')}"></label><label class="f">Income each / month<input class="fld" id="e_ui" inputmode="decimal" value="${esc(g.unit_income ?? '')}" placeholder="from your numbers"></label></div>` : ''}
      ${g.level === 'extra' ? `<label class="f">Cost ($)<input class="fld" id="e_cost" inputmode="decimal" value="${esc(g.cost ?? '')}"></label>` : ''}
      <button class="btn pri" data-act="gsave" data-id="${g.id}">Save</button><button class="btn" data-act="closemodal">Close</button>`);
  },
  gsave: el => {
    const g = G(el.dataset.id); const u = { ...g, title: inputVal('e_title').trim() || g.title, start_date: inputVal('e_start') || g.start_date, due_date: inputVal('e_due') || g.due_date };
    if (document.getElementById('e_target')) u.target = numOrNull(inputVal('e_target'));
    if (document.getElementById('e_units')) { u.units = numOrNull(inputVal('e_units')); u.unit_income = numOrNull(inputVal('e_ui')); }
    if (document.getElementById('e_cost')) u.cost = numOrNull(inputVal('e_cost'));
    put('goals', u); closeModal(); render();
  },
  addchild: el => {
    const p = G(el.dataset.id); const lvl = CHILD_LEVEL[p.level]; const last = kids(p.id, lvl).filter(live).pop();
    const s = last ? addDays(last.due_date, 1) : p.start_date; const e = lvl === 'week' ? addDays(s, 6) : lvl === 'month' ? monthEnd(s) : `${parse(s).getFullYear()}-12-31`;
    openModal(`<h2>New ${LEVEL_NAME[lvl].toLowerCase()} goal</h2><div class="serves"><span class="lbl" style="font-size:11px">Serves</span><b>${esc(p.title)}</b></div><label class="f">Title<input class="fld" id="c_title"></label>
      <div class="grid2"><label class="f">Start<input class="fld" type="date" id="c_start" value="${s}"></label><label class="f">Due<input class="fld" type="date" id="c_due" value="${e}"></label></div>
      ${lvl === 'year' ? '<label class="f">Target ($)<input class="fld" id="c_target" inputmode="decimal"></label>' : ''}${lvl === 'month' ? '<label class="f">Units (optional)<input class="fld" id="c_units" inputmode="numeric"></label>' : ''}
      <button class="btn pri" data-act="childsave" data-id="${p.id}" data-l="${lvl}">Add</button><button class="btn" data-act="closemodal">Close</button>`);
  },
  childsave: el => { const t = inputVal('c_title').trim(); if (!t) return toast('Give it a title.'); const p = G(el.dataset.id); put('goals', { level: el.dataset.l, parent_id: p.id, title: t, kind: p.kind, start_date: inputVal('c_start'), due_date: inputVal('c_due'), target: numOrNull(inputVal('c_target')), units: numOrNull(inputVal('c_units')) }); closeModal(); render(); },
  planweeks: async el => {
    const m = G(el.dataset.id); const ranges = weekRanges(ym(m.start_date)); el.disabled = true; el.innerHTML = '<div class="spin"></div> Claude is planning…';
    let ws = [];
    try { const r = await callFn('claude-assist', { mode: 'draft_weeks', data: { chain: chainOf(m).map(x => x.title), month: { title: m.title, units: m.units }, start: ranges[0][0], end: ranges[3][1], weeks: ranges } }, 60000); ws = r.result.weeks || []; }
    catch (e) { toast(`Couldn't reach Claude (${e.message}). Added 4 blank weeks to fill in.`); }
    ranges.forEach(([s, e], i) => { const w = put('goals', { level: 'week', parent_id: m.id, title: ws[i]?.title || `Week ${i + 1} focus`, kind: m.kind, start_date: s, due_date: e, sort: i }); (ws[i]?.tasks || []).forEach((t, j, a) => put('tasks', { goal_id: w.id, title: t, due_date: spreadDue(s, e, j, a.length), sort: j })); });
    render();
  },
  // review
  rmode: el => { REV.mode = el.dataset.m || null; render(); },
  rmove: el => { const x = T(el.dataset.id); const to = moveTask(x, el.dataset.by); revCount('moved'); REV = { ...REV, i: 0, mode: null, note: '', blocker: null, ai: null }; toast(`Moved to ${fmtD(to)}`); render(); },
  rpartial: el => { const x = T(el.dataset.id); revCount('partly done'); moveTask(x, 'week', { progress_note: inputVal('r_note') || x.progress_note }); REV.mode = null; toast('Progress logged, carried to next week.'); render(); },
  rsplit: el => { const x = T(el.dataset.id); revCount('split'); const rest = inputVal('r_split').trim() || x.title + ' (part 2)'; put('tasks', { ...x, status: 'done', done_at: new Date().toISOString(), progress_note: inputVal('r_note') || 'Split — part done' }); const to = addDays(x.due_date || today(), 7); const w = coveringGoal('week', to); put('tasks', { goal_id: w ? w.id : x.goal_id, title: rest, due_date: to, history: [{ from: x.due_date, to, at: today(), split_from: x.id }] }); REV.mode = null; toast('Split: first part ticked, the rest is next week.'); render(); },
  rcancel: el => { const x = T(el.dataset.id); revCount('cancelled'); put('tasks', { ...x, status: 'cancelled', cancel_reason: el.dataset.r }); REV.mode = null; REV.ai = null; REV.blocker = null; REV.note = ''; toast('Cancelled — kept in history.'); render(); },
  rallnext: () => { const items = reviewItems(); revCount('moved'); items.filter(i => i.kind === 'task').forEach(i => moveTask(T(i.id), 'week')); toast('All moved to next week. Ask again Sunday.'); render(); },
  rblock: el => { REV.note = inputVal('r_bnote'); REV.blocker = el.dataset.b; put('tasks', { ...T(reviewItems()[REV.i].id), blocker: el.dataset.b }); render(); },
  runblock: async el => {
    const x = T(el.dataset.id); REV.note = inputVal('r_bnote'); if (!REV.blocker) return toast('Pick what\'s blocking it first.');
    REV.busy = true; render();
    try { const g = x.goal_id ? G(x.goal_id) : null; const r = await callFn('claude-assist', { mode: 'unblock', data: { task: x.title, chain: g ? chainOf(g).map(c => c.title) : [], moves: x.move_count, blocker: REV.blocker, note: REV.note } }, 60000); REV.ai = r.result; put('tasks', { ...x, blocker: REV.blocker, blocker_note: REV.note }); }
    catch (e) { toast("Couldn't reach Claude: " + e.message); }
    REV.busy = false; render();
  },
  raisteps: el => {
    const x = T(el.dataset.id); const picks = [...document.querySelectorAll('[data-aistep]')].filter(c => c.checked).map(c => REV.ai.steps[+c.dataset.aistep]);
    const start = addDays(today(), 1); picks.forEach((s, i) => { const d = addDays(start, i); const w = coveringGoal('week', d); put('tasks', { goal_id: w ? w.id : x.goal_id, title: s, due_date: d, sort: i }); });
    put('tasks', { ...x, status: 'cancelled', cancel_reason: 'Broken into smaller steps' });
    revCount('broken down'); REV = { ...REV, i: 0, mode: null, note: '', blocker: null, ai: null }; toast(`${picks.length} smaller steps added for the coming days.`); render();
  },
  // numbers
  savenumbers: () => {
    const n = cleanNumbers({ ...latestNumbers(), ...readNumbers() }); const k = monthStart(today());
    const existing = S.numbers.find(v => v.effective_from === k && !v.life_event_id);
    put('numbers_versions', existing ? { ...existing, data: n } : { effective_from: k, data: n, reason: 'Monthly update' });
    toast('Numbers saved ✓'); render();
  },
  // life
  lkind: el => { lifeRead(); LIFE.kind = el.dataset.k; const preset = { 'Lost my job': { salary_self: 0 }, 'Partner lost job': { salary_partner: 0 }, 'New baby': { exp_other: '' }, 'Extra income': { other_income: '' }, 'Moved house': { exp_rent: '' } }[el.dataset.k]; if (preset) LIFE.changes = preset; LIFE.temporary = !['New baby', 'Moved house'].includes(el.dataset.k); render(); },
  ltemp: el => { lifeRead(); LIFE.temporary = el.dataset.v === '1'; render(); },
  laddchg: () => { lifeRead(); const k = inputVal('l_addf'); if (k) LIFE.changes[k] = ''; render(); },
  ldelchg: el => { lifeRead(); delete LIFE.changes[el.dataset.k]; render(); },
  l1: () => { lifeRead(); if (!Object.keys(LIFE.changes).length) return toast('Add at least one number that changes.'); go('life/2'); },
  lchoice: el => { LIFE.choice = el.dataset.k; render(); },
  lsave: () => { if (!LIFE.busy) lifeSave(); },
  // more
  calconnect: () => signIn(true),
  calsync: () => calendarSync(true),
  pushon: pushOn,
  pushtest: async () => { try { const r = await callFn('push-nudge', { mode: 'test' }); toast(r.sent ? `Sent to ${r.sent} of ${r.phones} phone${r.phones > 1 ? 's' : ''} ✓` : `Not delivered (${r.phones} phones registered${r.why?.length ? ': ' + r.why.join(', ') : ''})`); } catch (e) { toast('Test failed: ' + e.message); } },
  rempref: el => { const d = { ...(S.settings?.data || {}) }; d.reminders = { ...(d.reminders || {}), [el.dataset.k]: el.checked }; put('user_settings', { user_id: S.user.id, data: d }); },
  export: () => { const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), version: APP_VERSION, goals: S.goals, tasks: S.tasks, numbers: S.numbers, events: S.events, reviews: S.reviews }, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `true-bearing-backup-${today()}.json`; a.click(); },
  signout: async () => { if (S.queue.length && !confirm(`${S.queue.length} changes haven't uploaded yet. Signing out now loses them. Sign out anyway?`)) return; try { await withTimeout(sb.auth.signOut(), 6000); } catch { } S = blankState(); saveState(); session = null; go('login'); }
};
function lifeRead() {
  if (!LIFE) return; const s = document.getElementById('l_start'); if (s) LIFE.start = s.value || LIFE.start; const e = document.getElementById('l_end'); if (e && !e.disabled) LIFE.end = e.value || null;
  document.querySelectorAll('[data-lc]').forEach(el => LIFE.changes[el.dataset.lc] = el.value === '' ? '' : num(el.value));
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const f = ACT[el.dataset.act]; if (!f) return;
  if (el.tagName !== 'INPUT') e.preventDefault();
  try { const r = f(el, e); if (r && r.catch) r.catch(err => toast(err.message)); } catch (err) { console.error(err); toast('Problem: ' + err.message); }
});
document.addEventListener('input', e => {
  if (e.target.dataset.n !== undefined) {   // live totals on the numbers form
    const t = numbersTotals(readNumbers()); const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = money(v); };
    set('t_inc', t.inc); set('t_exp', t.exp); set('t_mo', t.mo); set('t_yr', t.mo * 12);
  }
  if (e.target.id === 'y_target' && W) { const share = num(W.five.target) ? num(e.target.value) / num(W.five.target) : 0; const yrs = Math.max(1, parse(W.five.due).getFullYear() - (+inputVal('y_year') || W.year.yearNum) + 1); const c = document.getElementById('fitcard'); if (c) c.innerHTML = fitHtml(share, yrs); }
});

/* ================= start-up (local first, network second) ================= */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e));
render();
if (sb) {
  sb.auth.onAuthStateChange((ev, sess) => {
    if (ev === 'SIGNED_IN' && sess) { onSignedIn(sess); }
    else if (ev === 'TOKEN_REFRESHED' && sess) { session = sess; }
    else if (ev === 'SIGNED_OUT') { session = null; }
  });
  withTimeout(sb.auth.getSession(), 6000).then(({ data }) => {
    if (data?.session) { session = data.session; if (!S.user) onSignedIn(data.session); else scheduleSync(200); }
  }).catch(() => { /* offline or slow: we already rendered from the phone's copy */ });
}
setInterval(() => { if (navigator.onLine && (S.queue.length || Date.now() - Date.parse(S.lastSync || 0) > 5 * 60e3)) sync(false); }, 60e3);
