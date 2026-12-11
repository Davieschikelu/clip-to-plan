# Clip to plan

Feed it a workout video and it builds a weekly training plan, then schedules it day by day.

- Drop a video (8 still frames are read on-device and sent to Claude) or paste its description/transcript
- Choose training days, time, session length, level and goal
- Switch every exercise between **Gym** and **Home** versions
- Today's session with a tick-off checklist, plus the next 7 days
- Log every set with weight and reps; see last time's numbers and a target for next time
- Rest timer starts after each set, with a beep and +15 s / Skip
- Edit the plan by hand: rename, reorder, add or delete exercises and sessions
- Streaks, monthly stats and a 12-week history grid; tap a day to see what you lifted
- Export the next 4 weeks to your calendar (.ics) with 15-minute reminders

Single-file app: `index.html`. AI plan building, saving and downloads use the Claude artifact runtime; outside it, the page still runs with the built-in starter plan and saves to localStorage.

## Hosting on Vercel (plan building with Gemini's free tier)

Inside Claude, plans are built with your Claude account. On any other host, the page calls `/api/plan`, a Vercel serverless function that sends the frames to Google's Gemini API.

1. Get a free API key at https://aistudio.google.com ("Get API key").
2. Import this repo at https://vercel.com/new (Framework preset: Other, no build command).
3. In the Vercel project: **Settings → Environment Variables**, add `GEMINI_API_KEY` with your key. Optional: `GEMINI_MODEL` to pick a model (defaults to `gemini-flash-latest`, then `gemini-2.5-flash`).
4. Redeploy (Deployments → ⋯ → Redeploy) so the key takes effect.

The key stays on the server and is never sent to the browser. The endpoint only accepts workout settings plus up to 6 frames, with a basic per-visitor rate limit.

## Install as an app

The hosted site is a Progressive Web App (`manifest.webmanifest`, `sw.js`, `icons/`): it installs on PC, Android and iPhone, opens in its own window and works offline (plan building needs a connection).
- **PC (Chrome or Edge):** click **Install app** in the page header, or the install icon in the address bar.
- **Android (Chrome):** tap **Install app**, or ⋮ → **Install app** / **Add to Home screen**.
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**.
