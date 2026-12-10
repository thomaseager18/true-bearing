# True Bearing — setup progress

Personal project. Lives on personal accounts only (GitHub thomaseager18, Supabase and Google on thomaseager18@gmail.com, personal Claude). Nothing here belongs to Skelsee.

- Repo: https://github.com/thomaseager18/true-bearing (public, Pages on from main /)
- App: https://thomaseager18.github.io/true-bearing/ (test: /test/)
- Supabase project ref: wjnnbmcudxwslsymeztk (URL + anon key already filled into index.html and test/index.html)
- Local folder (work PC, temporary): C:\Users\ThomasEagerSkelsee\Projects\true-bearing — git name/email set for this folder only
- Secrets file stays out of the repo (.gitignore blocks *SECRETS*)

## Done (10 Dec 2026)
- Step 1 GitHub repo — done
- Step 2 Supabase project + sql/01_tables.sql — done. Checked: all 9 tables exist and refuse an outsider with the anon key
- Step 5 (part) — settings filled in, Pages switched on
- Step 3 Google Cloud — 3.1 Calendar API enabled only

## Next (pick up here)
Step 3 continued:
1. Enable Tasks API: https://console.cloud.google.com/apis/library/tasks.googleapis.com
2. Consent screen: https://console.cloud.google.com/auth/overview — External, scopes calendar.events + tasks, Publish → In production
3. OAuth client: https://console.cloud.google.com/auth/clients — Web application
   - JS origin: https://thomaseager18.github.io
   - Redirect: https://wjnnbmcudxwslsymeztk.supabase.co/auth/v1/callback
   - Client ID + secret → password manager (secret never into chat/GitHub)
Then Step 4 (Supabase Google provider, redirect URLs, Edge Function secrets, 4 functions), Step 6 (cron SQL — don't commit the filled copy), Step 7 (phone tests).

Not yet proven: that a signed-in user can read/write their own rows (only testable after Google sign-in works, Step 7).
