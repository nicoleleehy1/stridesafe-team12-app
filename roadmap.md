# Roadmap

Key dates from the brief: **presentation Tue 8 Dec**, **showcase Thu 10 Dec**, **final materials Sun 13 Dec**.

## Now (by Fri 4 Dec)
- [x] Add the OpenRouter key locally and run all three AI calls end to end (still to do: the Vercel env var for production)
- [ ] Deploy to Vercel and open it on a phone; check camera, mic and GPS permissions on iOS Safari and Android Chrome
- [ ] Tune the loudness threshold with earbud mics during a real walk
- [ ] Confirm the model choices against the list the course enables for the final project, and record the reasons in `docs/decisions.md`
- [x] Restyle to Figma "Walking safety · Frame 3 style"
- [x] 11 Find a destination, 12 Compare routes
- [x] Live DataSF reports (SFPD dispatched calls, open 311 cases) in routing
- [x] DataSF data types and route score from the "SF Safety Data, Scoring Plan" PDF
- [x] Full-width sheets, full-screen settings, 2D/3D map, alert groups with icons, Nearby tabs, source links, draw your own route
- [ ] Scoring plan terms still missing: quiet_s (OSM opening_hours, BART hourly exits, street class), OSM lit=yes/no for dark_s, segment join via cnn in PostGIS
- [ ] Test the score on routes in the Mission, Tenderloin and Sunset and confirm it avoids conditions, not whole areas (for the report)
- [ ] Remaining Frame 3 screens: 13 Edit your commute (with weekday chips), 14 Location is off, 16 Report saved offline, 17 Location uncertain, 18 Off route
- [ ] Optional "Send to Berkeley/SF 311" toggle on Review report (design 07)

## Next (Sat 5 – Mon 7 Dec)
- [ ] Shared backend: move reports from `localStorage` to Supabase Postgres + PostGIS (`supabase/schema.sql`), with Realtime so walkers see each other's reports
- [ ] Hosted TTS model for spoken alerts, keeping browser speech as the fallback, so the 4th model call counts as a speech-output modality
- [ ] Optional on-device YAMNet pre-filter (TensorFlow.js) to skip model calls on obvious non-events
- [ ] Offline queue: posts made while offline are marked pending until the server acknowledges them
- [ ] Copy the real failure-log entries from user tests into `docs/failure-log.md` for the write-up
- [ ] User test on a real walk with 2–3 night-shift workers, then fix the top issues

## Later / nice to have
- [ ] Remember blocked streets drawn by the walker and avoid them on future walks
- [ ] 311 forwarding draft for infrastructure reports (lighting, blocked sidewalk)
- [ ] Code-split MapLibre to reduce the 1.3 MB bundle
- [ ] Native wrapper to keep listening with the screen locked (a web limit, documented for the presentation)

## Known limits (say these in the presentation)
- iOS stops the mic and GPS when the screen locks. While listening, the app holds a wake lock; background listening is Wizard-of-Oz.
- Seeded reports and the demo commute are sample data. DataSF reports are real city data: dispatch locations are the nearest intersection and lag by up to ~30 min.
- The public Valhalla server is fair-use and has no SLA. If it fails, the route falls back to a straight line marked approximate.
