# True Bearing — setup guide (v1, 10 Dec 2026)

*A program that helps you reach the goals you set, and holds you accountable to them.*

Allow about 1½ hours the first time. Do the steps in order: each one needs the one before.
You need: a Google account, a Supabase account, your GitHub account (thomaseager18), GitHub Desktop, and an Anthropic API key (console.anthropic.com).

Keep **TRUE-BEARING-SECRETS.txt** (sent separately) somewhere safe, like a password manager. **Never put it in the GitHub folder.**

---

## Step 1 — GitHub repo (5 min)
1. GitHub Desktop → File → New repository → Name: `true-bearing` → Create.
2. Copy everything from the True Bearing folder into it: `index.html`, `app.js`, `sw.js`, `manifest.json`, the three icons, and the `test`, `sql` and `functions` folders. **Don't** copy the secrets file.
3. Don't publish yet; step 5 fills in the settings first.

Your app address will be: **https://thomaseager18.github.io/true-bearing/**
(test copy: https://thomaseager18.github.io/true-bearing/test/)

## Step 2 — New Supabase project (10 min)
1. supabase.com → New project → Name `true-bearing`, region closest to you (e.g. South Africa / eu-west), strong DB password → Create.
2. When it's ready: **SQL Editor → New query** → paste all of `sql/01_tables.sql` → **Run**.
   - **Check:** the result lists 9 tables and every row says `rls_on = true`.
   - Then **New query** → paste all of `sql/03_grants.sql` → **Run**. (Newer Supabase projects do not hand out table permissions automatically; without this, sign-in fails with "permission denied for table google_tokens".)
3. **Project Settings → API**: copy the **Project URL** and the **anon public** key. (Never copy the `service_role` key anywhere.)

## Step 3 — Google Cloud: calendar access (20 min)
1. console.cloud.google.com → top bar project picker → **New project** → `True Bearing` → Create, then select it.
2. **APIs & Services → Library**: search and **Enable** both **Google Calendar API** and **Google Tasks API**.
3. **APIs & Services → OAuth consent screen** (may be called "Google Auth Platform"):
   - User type **External** → App name `True Bearing`, your email as support and developer contact.
   - **Scopes / Data access → Add scopes**: tick `.../auth/calendar.events` and `.../auth/tasks` → Save.
   - **Audience / Publishing status → Publish app → In production.**
     ⚠️ This matters: in "Testing", Google cuts calendar access after **7 days**. In production without verification, Google shows a one-off "unverified app" warning when you sign in; tap **Advanced → Go to True Bearing**. That's fine for up to 100 users.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Type **Web application**, name `True Bearing`.
   - **Authorised JavaScript origins:** `https://thomaseager18.github.io`
   - **Authorised redirect URIs:** `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback` (your Supabase URL from step 2 + `/auth/v1/callback`).
   - Create → copy the **Client ID** and **Client secret**.

## Step 4 — Supabase: Google sign-in + server functions (25 min)
**Sign-in**
1. Supabase → **Authentication → Sign In / Providers → Google** → Enable → paste Client ID and Client secret → Save.
2. **Authentication → URL Configuration**:
   - Site URL: `https://thomaseager18.github.io/true-bearing/`
   - Redirect URLs → add both `https://thomaseager18.github.io/true-bearing/` and `https://thomaseager18.github.io/true-bearing/test/`

**Secrets** — **Edge Functions → Secrets** (or Settings → Edge Functions) → add each one:
| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | from step 3 |
| `GOOGLE_CLIENT_SECRET` | from step 3 |
| `ANTHROPIC_API_KEY` | your key from console.anthropic.com |
| `VAPID_PUBLIC_KEY` | from TRUE-BEARING-SECRETS.txt |
| `VAPID_PRIVATE_KEY` | from TRUE-BEARING-SECRETS.txt |
| `VAPID_SUBJECT` | `mailto:` + your email, e.g. `mailto:tom@yourmail.com` |
| `CRON_SECRET` | from TRUE-BEARING-SECRETS.txt |

**Functions** — for each of the four, **Edge Functions → Deploy a new function → Via Editor**, name it **exactly** as below, delete the sample code, paste the whole file, **Deploy**:
| Function name | File | "Verify JWT" setting |
|---|---|---|
| `store-google-token` | functions/store-google-token/index.ts | leave ON |
| `calendar-sync` | functions/calendar-sync/index.ts | leave ON |
| `claude-assist` | functions/claude-assist/index.ts | leave ON |
| `push-nudge` | functions/push-nudge/index.ts | **turn OFF** (it checks the caller itself) |

## Step 5 — Fill in the app settings and publish (5 min)
1. Open `index.html` (and `test/index.html`) in VS Code. Near the top, in **YOUR SETTINGS**, replace:
   - `https://YOUR-PROJECT-REF.supabase.co` → your Project URL
   - `YOUR-ANON-PUBLIC-KEY` → your anon public key
   - The VAPID public key is **already filled in** (it's public, safe to publish).
2. GitHub Desktop → commit "True Bearing v1" → **Publish repository**. Untick "Keep this code private" if you want free GitHub Pages; the anon key is public by design and your data is protected by the database rules from step 2.
3. github.com → the repo → **Settings → Pages** → Source: *Deploy from a branch* → `main` / root → Save. Wait ~2 minutes.

## Step 6 — Reminder schedule (5 min)
1. Open `sql/02_reminders_cron.sql`, replace `YOUR-PROJECT-REF` and `YOUR-CRON-SECRET`, paste into Supabase **SQL Editor** → Run.
   - **Check:** one row named `true-bearing-reminders`.
2. **Don't save the filled-in copy back into the GitHub folder** (it holds your cron secret). Keep the repo copy with the placeholders.

## Step 7 — First run on your Samsung (10 min)
1. Chrome → https://thomaseager18.github.io/true-bearing/ → **Sign in with Google** → allow Calendar and Tasks.
   - **Check:** a "Google Calendar connected ✓" message.
2. Go through the 5 setup steps. Step 3 should show "Claude is drafting your months…" then 12 months.
   - **Check (Claude):** months appear within ~30 seconds. If you see "Couldn't reach Claude (…)", the message says why (usually the API key secret).
3. Chrome menu → **Add to Home screen** → open True Bearing from the icon from now on.
4. **More → Turn on reminders → Send a test.**
   - **Check:** a notification on the lock screen within ~10 seconds, and "Sent to 1 of 1 phone ✓".
5. **More → Sync calendar now.**
   - **Check:** Google Calendar shows your 4 January weeks as all-day "TB · …" blocks, and Google Tasks has a "True Bearing" list.

## Tests to run before trusting it
| Test | Do this | Expect |
|---|---|---|
| Offline save | Airplane mode → tick a task | Sync dot turns orange "1 waiting" immediately; turn data back on → "Saved" within ~1 minute (or tap the dot) |
| Offline start | Airplane mode → close the app fully → open it | Today screen within 2 seconds, with your tasks |
| Google tick | Tick a task in Google Tasks → More → Sync calendar now | It shows ticked in True Bearing |
| Off-plan check | + → Goal or expense → "Holiday", $20,000, no goal → Check | Orange "stretch on the money" card with % of your year target |
| 7pm nudge | Leave a task due today unticked | Notification shortly after 19:00 |

## Things to know (limits, stated up front)
- **First sign-in needs internet.** After that it works offline; a phone that has never signed in can't.
- **Live and test share the same data** (same account, same database). The test copy has its own cache, so app updates can be tried there first.
- **Supabase free tier pauses a project after 7 days with no use.** The hourly reminder schedule usually keeps it awake; if you go a week without opening the app and it seems dead, open the Supabase dashboard and press Restore.
- **Claude costs money** per draft (roughly a few cents each). There's a built-in cap of 60 Claude calls a day; change it with a `CLAUDE_DAILY_LIMIT` secret.
- **Calendar sync runs** when the app is open (every 10 minutes) or when you tap Sync. It doesn't run in the background while the phone is in your pocket.
- **Build cost** in Your numbers means *your cash part*. If a bank finances the build, put the deposit you pay there, and the monthly repayment under "Loan repayment".
- Signing out with unsent changes loses them; the app warns you first.

## Updating the app later
1. Change the files in `test/` first, bump both version strings (`app.js` APP_VERSION and `sw.js` CACHE) → push → test on the phone.
2. Copy to the live files with the live version strings → push. Close and reopen the app twice to pick up the new version, and check the version at the bottom of More.

## For the buyer hand-over (later)
- They need their own Supabase project, Google Cloud project and Anthropic key; nothing in this repo is tied to you except the VAPID public key (make new keys for them).
- Before going public with many users, Google will want the app **verified** (privacy policy page, a few weeks' review) because of the calendar scope.
