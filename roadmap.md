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

## Requested by Nicole (2 Dec), not started
- [x] Nearby transport: nearest BART station and Muni stops with live departures (511) and Lime, Spin and Bay Wheels vehicles (public GBFS), in the brief under "Rides near you". Ride-hail deep links still to do. Veo has no public San Francisco feed listed
- [x] Mixed-transport comparison (walk + BART/bus + Lime/Spin/Bay Wheels): "Transit and scooters" tab in the compare sheet, Google Routes for transit and bike timing. Next: draw the chosen trip on the map
  - Original note: (walk + BART/bus + Veo/Lime scooter) with a priority choice (safest, fastest, cheapest). Transit legs need a transit router (Google Routes API or a hosted OpenTripPlanner); scooter locations from the operators' public GBFS feeds; unlocking a scooter happens in the operator's app
- [x] Snap drawn lines to streets and paths (Valhalla trace_route map matching), so a trace follows the road network and can't cross buildings
- [x] Alerts in folders by type, plus a "Morning / Afternoon / Evening brief" page of recent incidents and reports, with photos where they exist (walker photos, 311 media_url; police data has no photos)
- [ ] Live-incident banner at the top of the app; Web Push notifications once there is a server (iOS needs the app added to the Home Screen, 16.4+)
- [ ] Spoken nearby alerts through AirPods (works today through browser speech while the app is open); trigger-word listening through the AirPods mic while the app is open (screen-locked listening needs a native app)

- [~] Shared backend: reports and votes sync through Supabase with Realtime (`supabase/schema.sql`, `src/lib/sharedReports.js`), localStorage kept as the offline copy. Waiting on the schema being run in the Supabase SQL editor. PostGIS segment join still to do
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
