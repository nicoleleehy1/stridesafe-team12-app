// AI call 3 (language): merge nearby community reports into hazard zones,
// decide whether a reroute is worth offering, and explain it in one sentence.
import { MODELS, callModel, clamp01, errorResponse, jsonResponse, mentionsPeople, readJson } from './_lib/openrouter.js';

const SYSTEM = `You are the hazard merger for a walking-safety app used by night-shift workers.
Input: a summary of the walker's route and community reports near it (id, category, severity 1-3,
age in minutes, confirmations, dismissals, source, distance to route in meters, lat/lng).
Group reports that describe the same situation (same category family and within ~80 m) into zones.
Return JSON only:
{"zones":[{"report_ids":[...],"center":{"lat":n,"lng":n},"radius_m":40-150,"severity":1-3,"label":"2-4 words"}],
 "reroute": boolean,
 "explanation": "ONE sentence under 25 words, spoken aloud to the walker, e.g. 'Two people reported a disturbance on O'Farrell near Jones 10 minutes ago, so this route avoids that block.'",
 "confidence": 0-1}
Rules:
- reroute=true only if a zone is ON the route (distance < 60 m) AND it is fresh, severe or confirmed. A single unconfirmed low-severity report should NOT trigger a reroute.
- Never describe people. Describe conditions and when/where they were reported.
- Never claim an area is "dangerous" or rate neighborhoods; report what was observed.`;

export async function POST(request) {
  try {
    const { route, reports } = await readJson(request);
    const list = (reports || []).slice(0, 20);
    if (!list.length) {
      return jsonResponse({ result: { zones: [], reroute: false, explanation: 'No recent reports along your route.', confidence: 1 }, meta: null });
    }

    const { json, meta } = await callModel({
      model: MODELS.text(),
      timeoutMs: 8000,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: JSON.stringify({ route, reports: list }) },
      ],
    });

    const ids = new Set(list.map((r) => r.id));
    const zones = (Array.isArray(json.zones) ? json.zones : [])
      .map((z) => ({
        reportIds: (z.report_ids || []).filter((id) => ids.has(id)),
        center: { lat: Number(z.center?.lat), lng: Number(z.center?.lng) },
        radiusM: Math.max(30, Math.min(200, Number(z.radius_m) || 60)),
        severity: [1, 2, 3].includes(z.severity) ? z.severity : 2,
        label: String(z.label || 'Reported condition').slice(0, 40),
      }))
      .filter((z) => z.reportIds.length && Number.isFinite(z.center.lat) && Number.isFinite(z.center.lng));

    const flags = [];
    let explanation = String(json.explanation || '').slice(0, 240);
    if (mentionsPeople(explanation)) {
      flags.push('person_description');
      explanation = '';
    }
    if (Array.isArray(json.zones) && zones.length < json.zones.length) flags.push('dropped_invalid_zones');

    return jsonResponse({
      result: { zones, reroute: Boolean(json.reroute), explanation, confidence: clamp01(json.confidence, 0.6) },
      flags,
      meta,
      raw: json,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
