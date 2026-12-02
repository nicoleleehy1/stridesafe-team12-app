// AI call 2 (image understanding): turn a street photo into a draft safety report.
import {
  MODELS, callModel, clamp01, errorResponse, jsonResponse, mentionsPeople, readJson, ModelError,
} from './_lib/openrouter.js';

export const PHOTO_CATEGORIES = ['poor_lighting', 'broken_light', 'blocked_sidewalk', 'construction', 'debris', 'other', 'none'];

const SYSTEM = `You help pedestrians document unsafe STREET CONDITIONS from a photo.
Return JSON only:
{"category": one of ${JSON.stringify(PHOTO_CATEGORIES)},
 "severity": 1|2|3 (1 minor, 3 serious),
 "blocks_path": boolean (true if a walker would have to leave the sidewalk or turn back),
 "title": "3-6 word label, e.g. 'Streetlight out on corner'",
 "description": "1-2 factual sentences about the condition and where on the sidewalk it is",
 "confidence": number 0-1}
Rules:
- Describe infrastructure and conditions only. NEVER describe people, their appearance, clothing, age, race or gender. If people are visible, ignore them.
- "none" if the photo shows no hazard (say so in description). If the photo is too dark or blurry to tell, use low confidence.`;

export async function POST(request) {
  try {
    const body = await readJson(request);
    const { image, lat, lng, time, note } = body;
    if (!image || !/^data:image\/(jpeg|png|webp);base64,/.test(image)) {
      throw new ModelError('Expected a base64 data URL image.', 'badrequest', 400);
    }

    const { json, meta } = await callModel({
      model: MODELS.vision(),
      timeoutMs: 25000,
      messages: [
        { role: 'system', content: SYSTEM },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Photo taken ${time || new Date().toISOString()} near (${lat}, ${lng}).${note ? ` Walker's note: "${String(note).slice(0, 200)}"` : ''}`,
            },
            { type: 'image_url', image_url: { url: image } },
          ],
        },
      ],
    });

    const result = {
      category: PHOTO_CATEGORIES.includes(json.category) ? json.category : 'other',
      severity: [1, 2, 3].includes(json.severity) ? json.severity : 2,
      blocksPath: Boolean(json.blocks_path),
      title: String(json.title || 'Street condition').slice(0, 60),
      description: String(json.description || '').slice(0, 400),
      confidence: clamp01(json.confidence, 0.4),
    };

    const flags = [];
    if (mentionsPeople(`${result.title} ${result.description}`)) {
      flags.push('person_description');
      result.description = 'The AI description mentioned a person and was removed. Please describe the condition yourself.';
      result.confidence = Math.min(result.confidence, 0.4);
    }
    return jsonResponse({ result, flags, meta, raw: json });
  } catch (err) {
    return errorResponse(err);
  }
}
