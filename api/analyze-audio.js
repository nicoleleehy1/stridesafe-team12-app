// AI call 1 (audio input): classify a short environmental clip captured after a
// loudness trigger. The clip is analyzed in memory and never stored.
import {
  MODELS, callModel, clamp01, errorResponse, jsonResponse, mentionsPeople, readJson, ModelError,
} from './_lib/openrouter.js';

export const AUDIO_CATEGORIES = ['loud_disturbance', 'emergency_activity', 'crowd', 'construction_noise', 'none'];

const SYSTEM = `You help pedestrians walking at night stay aware of street conditions.
You receive a short audio clip recorded on a walker's phone after a loudness spike.
Classify what is happening in the ENVIRONMENT. Return JSON only:
{"category": one of ${JSON.stringify(AUDIO_CATEGORIES)},
 "confidence": number 0-1,
 "summary": "one short sentence describing the event, under 18 words",
 "heard": ["up to 4 short sound labels, e.g. 'siren', 'raised voices', 'breaking glass'"],
 "severity": 1|2|3}
Rules:
- Describe sounds and events, NEVER people: no gender, age, race, clothing, appearance or speech content.
- "emergency_activity" = sirens, alarms, emergency vehicles. "loud_disturbance" = shouting, fighting sounds, breaking glass, aggressive yelling. "crowd" = many voices or a gathering. "construction_noise" = jackhammers, machinery.
- Ordinary traffic, music, conversation, wind or silence => "none".
- If unsure, lower confidence instead of guessing.`;

export async function POST(request) {
  try {
    const body = await readJson(request);
    const { audio, format = 'wav', lat, lng, time } = body;
    if (!audio || typeof audio !== 'string') throw new ModelError('Missing base64 audio.', 'badrequest', 400);

    const { json, meta } = await callModel({
      model: MODELS.audio(),
      timeoutMs: 25000,
      messages: [
        { role: 'system', content: SYSTEM },
        {
          role: 'user',
          content: [
            { type: 'text', text: `Recorded at ${time || new Date().toISOString()} near (${lat}, ${lng}). Classify this clip.` },
            { type: 'input_audio', input_audio: { data: audio, format } },
          ],
        },
      ],
    });

    const category = AUDIO_CATEGORIES.includes(json.category) ? json.category : 'none';
    const result = {
      category,
      confidence: clamp01(json.confidence, 0.3),
      summary: String(json.summary || '').slice(0, 200),
      heard: Array.isArray(json.heard) ? json.heard.slice(0, 4).map(String) : [],
      severity: [1, 2, 3].includes(json.severity) ? json.severity : 2,
    };

    const flags = [];
    if (mentionsPeople(result.summary)) {
      flags.push('person_description');
      result.summary = 'Possible disturbance detected nearby (details withheld).';
      result.confidence = Math.min(result.confidence, 0.5);
    }
    if (!json.category || !AUDIO_CATEGORIES.includes(json.category)) flags.push('unknown_category');

    return jsonResponse({ result, flags, meta, raw: json });
  } catch (err) {
    return errorResponse(err);
  }
}
