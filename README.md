# Clip to plan

Feed it a workout video and it builds a weekly training plan, then schedules it day by day.

- Drop a video (8 still frames are read on-device and sent to Claude) or paste its description/transcript
- Choose training days, time, session length, level and goal
- Switch every exercise between **Gym** and **Home** versions
- Today's session with a tick-off checklist, plus the next 7 days
- Export the next 4 weeks to your calendar (.ics) with 15-minute reminders

Single-file app: `index.html`. AI plan building, saving and downloads use the Claude artifact runtime; outside it, the page still runs with the built-in starter plan and saves to localStorage.
