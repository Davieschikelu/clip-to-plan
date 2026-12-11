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
