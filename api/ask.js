// Ask Maps: understands a plain-language request ("Plan a safer route for my
// walk back home from work") and returns what to do with it. The app then
// builds the route from its own data, so every number shown on screen comes
// from the safety scoring, never from the model.
// POST /api/ask {message, context:{hour, home, work, here, area}}
import { MODELS, callModel, errorResponse, jsonResponse, mentionsPeople, readJson } from './_lib/openrouter.js';

const SYSTEM = `You are Ask Maps inside a walking-safety app for night-shift workers in San Francisco.
Understand the request and return JSON only:
{"intent":"route"|"nearby"|"report"|"chat",
 "reply":"one or two short friendly sentences, no markdown",
 "origin":"here"|"home"|"work"|"<place name>"|null,
 "destination":"home"|"work"|"<place name in San Francisco>"|null,
 "preference":"safer"|"fastest"|"lit",
 "nearby":"bart"|"bus"|"scooters"|"open_late"|null}
Rules:
- "route": the person wants a walk somewhere. "walk back home from work" means origin work, destination home. If the origin is not stated, use "here".
- "nearby": transit, scooters or places near them. "report": they want to report something they saw or heard.
- "reply" only says what you are about to do ("Looking for the safest way home from work."). Never state times, distances or counts: the app adds them.
- Never rate neighborhoods as dangerous or safe, never describe people. Talk about conditions: lighting, closures, recent reports.
- If the request is unrelated to getting around safely, intent "chat" and answer in one sentence, then offer a route.`;

export async function POST(request) {
  try {
    const { message, context = {}, history = [] } = await readJson(request);
    const text = String(message || '').slice(0, 400);
    if (!text) return jsonResponse({ error: 'Say what you need.', kind: 'badrequest' }, 400);
    const { json, meta } = await callModel({
      model: MODELS.text(),
      timeoutMs: 9000,
      messages: [
        { role: 'system', content: SYSTEM },
        ...history.slice(-4).map((h) => ({ role: h.role === 'user' ? 'user' : 'assistant', content: String(h.text || '').slice(0, 300) })),
        { role: 'user', content: JSON.stringify({ request: text, context }) },
      ],
    });
    let reply = String(json.reply || '').slice(0, 280);
    if (mentionsPeople(reply)) reply = '';
    return jsonResponse({
      result: {
        intent: ['route', 'nearby', 'report', 'chat'].includes(json.intent) ? json.intent : 'chat',
        reply,
        origin: json.origin ? String(json.origin).slice(0, 80) : null,
        destination: json.destination ? String(json.destination).slice(0, 80) : null,
        preference: ['safer', 'fastest', 'lit'].includes(json.preference) ? json.preference : 'safer',
        nearby: ['bart', 'bus', 'scooters', 'open_late'].includes(json.nearby) ? json.nearby : null,
      },
      meta,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
