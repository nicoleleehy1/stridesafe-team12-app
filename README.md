# Adaptive Map

Safety-aware walking navigation for people who walk home after a night shift. CS 160 Fall 2026, team 12.

Adaptive Map takes in community reports and AI analysis of the street around you, then changes your walking route when conditions change. It always explains why, and you always make the final call.

## Core features

| # | Feature | How it works | Main files |
|---|---------|--------------|------------|
| 01 | **Adaptive routing from community reports** | Finds active reports within 150 m of your route. An AI merger groups them into hazard zones and writes a one-sentence spoken explanation. A deterministic score gate means one unconfirmed report can't force a detour. Valhalla walking directions then avoid the zones, and the app offers the safer route along with its time cost. | `src/lib/useAdaptiveRoute.js`, `src/lib/hazards.js`, `src/lib/routing.js`, `api/merge-reports.js`, `src/components/RoutePanels.jsx` |
| 02 | **AI environmental audio detection** | An on-device loudness gate (Web Audio) listens continuously. A sustained spike cuts a roughly 8 s, 16 kHz clip, and an audio model classifies it (disturbance, emergency, crowd, construction, none). You get a draft report to confirm by tap or by saying "yes". Clips are never stored. | `src/lib/audioMonitor.js`, `src/lib/useAudioReporting.js`, `api/analyze-audio.js` |
| 03 | **AI-assisted photo reporting** | Take a photo. It's resized to 1024 px, and a vision model drafts the category, severity and a description. You review and edit before posting. | `src/components/ReportFlow.jsx`, `api/analyze-photo.js` |

Requirements carried over from the course brief:
- Every AI output carries an **AI-generated** label.
- The **running cost** shows in the top bar, with a per-call ledger under Activity → AI calls.
- A **failure log** (Activity → Failure log, and `docs/failure-log.md`) records timeouts, malformed output, outputs that describe people (rejected by a post-filter), and merger decisions that the score gate overrode, along with how the UI handled each one.
- Every model call has a fallback, so the user is never left stuck.

## Run it locally

```bash
npm install
```

```bash
cp .env.example .env.local
```

Then put your OpenRouter key in `.env.local` as `OPENROUTER_API_KEY=...`. That file is gitignored, and only the server-side `/api` functions read it.

```bash
npm run dev
```

Open http://localhost:5173. Camera and mic need HTTPS or localhost.

Optional: `DATASF_APP_TOKEN=...` raises the DataSF rate limit for live city data. It works without one.

The app works without a key, but each AI call then falls back: the merger uses distance clustering and template sentences, and photo and audio drop to manual reporting. Each fallback shows up in the failure log.

```bash
npm test
```

## Deploy (Vercel)

Import the repo in Vercel. It auto-detects Vite, and the files in `/api` become serverless functions. Set `OPENROUTER_API_KEY` under Environment Variables. You can optionally override `AUDIO_MODEL`, `VISION_MODEL` and `TEXT_MODEL`.

## Stack

- React 19 + Vite, as a mobile web app (PWA manifest)
- MapLibre GL with OpenFreeMap vector tiles (no key), restyled to the Figma "Walking safety · Frame 3 style" page (grey 3D map, amber `#ffb21a` accent, Inter)
- OpenStreetMap Nominatim reverse geocoding for report street names (cached, throttled)
- Valhalla public routing server (`pedestrian` costing with `exclude_polygons`)
- OpenRouter for model calls: Gemini 2.5 Flash for audio and vision, Flash-Lite for the merger
- Browser `speechSynthesis` for spoken alerts and Web Speech recognition for "yes / no"
- Reports are kept in `localStorage` for now. The Supabase/PostGIS backend from the technical design is on the roadmap.

## Demo data

The commute (demo office near Van Ness & O'Farrell → Powell St BART) and the six seeded reports are **sample data**. Settings → *Demo walk* moves you along the route at 10× speed. Turn it off to use real GPS. Settings → *Reset demo data* restores the seeds.

See `progress.md` for what's done and `roadmap.md` for what's next.
