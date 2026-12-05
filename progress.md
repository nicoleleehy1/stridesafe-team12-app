# Progress

Last updated: 2026-12-02 (destination search, compare routes, live DataSF)

## Done

### Destination search, route comparison and live city data (2026-12-02)
- [x] Figma 11 · Find a destination: search bar (back / clear), Places results from Photon (OpenStreetMap search-as-you-type, no key, limited to SF), Recent destinations on the device, Choose on map (tap to drop a pin, named by reverse geocoding), Cancel
- [x] Figma 12 · Compare routes: up to three walking routes (Valhalla alternates, plus a route around strong hazard zones on the fastest one), each with time, distance, "Via" street and reports on route; the default pick is the one with fewer reports within the max detour; Start walk / Change destination; recenter button
- [x] The chosen destination and route become the walk (persisted); the search pill opens the search, and the usual demo commute stays one tap away under Recent
- [x] `api/datasf.js` pulls the data types from the research PDF "SF Safety Data, Scoring Plan & Citizen Comparison" (cached 2 min, optional `DATASF_APP_TOKEN`):
  - incidents: SFPD dispatched calls, real-time (`gnap-fj3t`), last 48 h, and SFPD incident reports (`wg3w-h783`), last 90 days. Person-directed only (assault, robbery, threats, weapons); no drug, warrant, traffic, "passing call", domestic, or calls about a person (suspicious person, homeless, sit/lie)
  - dark: open 311 Streetlights cases (`vw6y-z8j6`); 311 is used only for physical fixes
  - closed: active SFMTA temporary street closures (`8x25-yybr`) and active street-use permits that occupy the sidewalk (`b6tj-gt35`; contact fields are never fetched)
- [x] Route score from the plan (`src/lib/routeRisk.js`): risk = 0.25·dark + 0.25·quiet + 0.15·closed + 0.20·userReports + 0.15·incidents. Dark only counts after sunset (sun position computed on the device); incidents decay with age and are capped at 15%; quiet is 0 until OSM hours / BART hourly data are wired up. Compare routes shows the top two reasons in plain words, never the score
- [x] Detour cap is now 1.2× (the plan's number; old 40% settings move to 20% once). Compare routes drops longer options but always keeps the direct route
- [x] Live dispatch calls (under 3 h), streetlight cases, closures and permits merge into the report store as official pins (refreshed every 5 min, walkers' own votes kept), count in the reroute gate like one unconfirmed report each, and show as smaller outlined pins within 150 m of the route. Older dispatch calls and the 90-day incident reports are only used in the score and never drawn, so no neighborhood heat map. Settings has a "Live city data" toggle
- [x] DataSF failures go to the failure log; routing then uses community reports only

### UI restyle to Figma "Walking safety · Frame 3 style" (2026-12-02)
- [x] Design tokens from the Figma variables: accent `#ffb21a`, ink `#1a1814`, muted `#5b5b5b`, bg `#f0f0f0`, border `#cecece`, Inter
- [x] Grey 3D map (light blocks, light streets), amber safer route, grey usual route, "Reported danger" and "Safer route" map labels; the map turns so the walk runs bottom to top
- [x] Chrome: "Where to?" pill, Main / Alerts / Nearby rail, outlined round buttons, Map / Report / Profile nav
- [x] Screens built from the frames: 01 Your usual walk, 02 Sound permission, 03/05 Walking + turn card ("POWELL STREET · Right in 0.6 mi" from Valhalla maneuvers), 04 Detour suggestion, 06 Sound report, 07 Review report, 08 What did you notice?, 09 Still there? (auto-prompted within 45 m of an older report), 10 Walk activity, 15 Microphone is off, 19 Report posted (with undo), Nearby alerts page, arrival
- [x] Report places named from OpenStreetMap reverse geocoding (cached, 1 request/s), with a route-based fallback
- [x] Walk activity log (posted, route updated, sound dismissed, confirmations); AI calls and failure log are one tap away from it
- [x] 2D map mode: "2D/3D" round button and Settings → Map view; flat building footprints, no tilt; choice is remembered

### Foundation
- [x] React + Vite mobile web app scaffold, PWA manifest, Adaptive Map palette (`#20352b`, `#dafa63`, `#c3cdc4`, `#fafcf4`)
- [x] `/api` serverless functions (Vercel Web-standard `POST(request)` handlers) with a Vite dev middleware, so `npm run dev` serves them locally
- [x] Shared OpenRouter helper: key stays on the server, usage cost is reported, timeouts, JSON parsing, person-description post-filter
- [x] First map screen from the earlier design package (replaced by the Frame 3 restyle above)
- [x] Report store with seeded SF demo data, expiry by category, "Still there" (resets expiry) and "Cleared" votes, locations rounded to ~20 m
- [x] Cost ledger + visible running cost; failure log with "what went wrong / how the UI handled it"
- [x] Demo walk (10× along the active route) and real-GPS mode; arrival detection
- [x] Unit tests (`npm test`): geometry, scoring gate, clustering, person filter, JSON parsing

### Feature 01: Adaptive routing from community reports
- [x] Usual route from Valhalla (`pedestrian`), with a straight-line fallback marked approximate
- [x] Reports within 150 m of the route go to the AI **report merger** (`api/merge-reports.js`), which returns zones, a reroute decision and a one-sentence explanation
- [x] Deterministic fallback if the merger is slow (> 4.5 s) or fails: 80 m clustering plus a template sentence
- [x] Score gate: severity × (1 + confirmations) × freshness, and unconfirmed single reports are capped, so one person can't force a detour. Disagreements with the AI are logged.
- [x] Alternative route with `exclude_polygons`; offered only if it adds less than the user's max detour (default +40%)
- [x] "Safer route available" card (from the night-route draft): explanation, AI label, evidence chips, time comparison, *Use safer route* / *Keep usual*; spoken heads-up
- [x] Re-evaluates automatically when relevant reports change (new report, confirmation, cleared)
- [x] An offer the user already accepted or declined is not shown again

### Feature 02: AI environmental audio detection
- [x] Opt-in mic listening with a visible status, level meter, threshold marker and sensitivity slider
- [x] Loudness gate: RMS over threshold for 500 ms cuts a clip of 3 s before plus 5 s after; 20 s cooldown; screen wake lock
- [x] 16 kHz mono WAV sent to `api/analyze-audio.js` (Gemini audio input), giving category, confidence, summary, sounds heard and severity
- [x] "none" results are dropped silently; low confidence (< 0.6) triggers a warning in the draft
- [x] Spoken prompt plus optional voice "yes / no" confirmation; an ambiguous reply leaves the draft unposted
- [x] Manual "Check this sound now" trigger, and an audio-file upload for demos
- [x] Clips live only in memory and are never stored

### Feature 03: AI-assisted photo reporting
- [x] Camera capture (`capture="environment"`), resized to 1024 px JPEG
- [x] `api/analyze-photo.js` (vision) drafts category, severity, blocks-path, title and description
- [x] Shared draft review: edit category, severity, title and details; AI label plus confidence; edits are marked "edited by reporter"
- [x] Failure path keeps the photo and offers "Describe it myself"; a "no hazard" result is flagged for the user

### Map, alerts and drawn routes (2026-12-02)
- [x] Normal route (no detour) drawn in light yellow `#FFEDC2`; detours and safer routes stay amber
- [x] Alerts grouped into six types (Police and emergency, Noise and crowds, Dark streets, Street work and closures, Sidewalk hazards, Other), each with a stroke icon; emoji removed
- [x] Nearby alerts: "Recent news" (last 24 h, newest first) and "All alerts" (grouped by type, nearest first)
- [x] Every alert sheet shows its source; DataSF alerts link out to the dataset page on data.sf.gov
- [x] Draw your own route: trace "Go this way" and "Blocked" lines on the map; the router passes through the first and stays out of a corridor around the second (Valhalla limits: 10 locations, 100 polygon vertices). The drawn route joins Compare routes, scored like the others and exempt from the detour cap
- [x] Drawn lines snap to walkable streets and paths (Valhalla trace_route, map_snap) before they count; a line that matches no street is removed with a message
- [x] Settings is a full screen; "·" separators removed from the UI

### Time-of-day brief (2026-12-04)
- [x] "Brief" replaces Nearby on the side rail: a full-width Morning / Afternoon / Evening brief with a plain-language summary, the latest 12 hours as stories (photo when one exists, otherwise a tinted group icon), folders for every open alert by type, and an "Earlier this week" list
- [x] 311 streetlight cases carry their photo when the city stores a direct image link (spotmobile); form-download links are skipped
- [x] Police calls in the last 12 hours within ~300 m of the walk are counted in the summary (never shown as pins after 3 hours)

## Verified
- Transit and scooters (2026-12-04) at 375×812: the brief's "Rides near you" lists Civic Center BART and three Muni stops with live 511 departures, plus Lime scooters and Bay Wheels e-bikes nearby. Compare sheet to Alamo Square shows the walk, three Muni trips ($3 fare, leave times) and two scooter options, re-ranked by Safest / Fastest / Cheapest; picking a bus trip offers "Open in Google Maps"
- Shared reports against the live Supabase project (2026-12-04): a report posted in the app reached the database; a vote from a second device showed up in the app live (confirmations 0 → 1); duplicate votes are refused; the server sets the 90 min expiry; edits through the API are blocked; undo works only for the posting device. Undone reports leave other devices on the next two-minute reload (Realtime does not deliver deletes under these security rules). Test rows were removed
- `npm test` passes 44/44
- Brief at 375×812: summary, lead story with a 311 photo, folder grid and folder view, Earlier this week; test reports were removed afterwards
- Drawn route, groups, Nearby tabs and source links (2026-12-02) at 375×812: a "Go this way" line along Polk and a "Blocked" line on Van Ness produced a 23 min route via Polk; Nearby tabs and the DataSF link (data.sf.gov/d/8x25-yybr) work
- Bottom sheets (2026-12-02): every sheet is full width and takes the nav bar's place; tapping the dimmed map closes it (the usual walk and a pre-walk detour offer tuck away instead, and the Map tab brings them back). A detour offer mid-walk still needs an answer. Checked at 375×812.
- Live model calls with the OpenRouter key (2026-12-02): report merger (gemini-2.5-flash-lite, ~1 s, $0.0001), photo analysis and audio analysis (gemini-3.8-flash, 3–4 s, $0.001–0.002). gemini-2.5-flash was retired on OpenRouter, so audio and vision moved to gemini-3.8-flash
- `npm run build` passes
- Destination flow checked in the browser at 393×852: search "Zuni Cafe" → compare (Van Ness vs Franklin, live report counts) → pick Franklin → Start walk turns onto Franklin St; reload keeps the destination; Choose on map names the tapped address
- `/api/datasf` returns live SFPD calls and 311 cases for the demo area
- Frame 3 screens checked in the browser at 393×852: usual walk, detour suggestion, take detour, sound permission, walking + turn card, report chooser, what did you notice, review, report posted, nearby alerts
- In the browser at 402×874: map renders, seeded reports trigger the "Safer route available" card (fallback path without a key), accepting switches the route, demo walk progresses, a manual report posts and triggers a recheck
- API endpoints respond correctly locally, including a clean `nokey` error

## Not verified yet
- Score tuning with 3+ users (the plan's weights are starting points), and the neighborhood check from the plan's bias section (Mission, Tenderloin, Sunset)
- On-device testing (iOS Safari mic and camera permissions, earbud mic levels)
