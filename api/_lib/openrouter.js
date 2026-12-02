// Shared server-side helper for every model call. Holds the API key, asks
// OpenRouter to report usage cost, enforces a timeout, and parses JSON output.

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

export const MODELS = {
  audio: () => process.env.AUDIO_MODEL || 'google/gemini-3.8-flash',
  vision: () => process.env.VISION_MODEL || 'google/gemini-3.8-flash',
  text: () => process.env.TEXT_MODEL || 'google/gemini-2.5-flash-lite',
};

export class ModelError extends Error {
  constructor(message, kind, status = 502) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

export async function callModel({ model, messages, timeoutMs = 20000, temperature = 0.2 }) {
  const key = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!key) throw new ModelError('Server has no OPENROUTER_API_KEY configured.', 'nokey', 500);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = Date.now();
  let res;
  try {
    res = await fetch(OPENROUTER_URL, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'X-Title': 'Adaptive Map CS160',
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        response_format: { type: 'json_object' },
        usage: { include: true },
      }),
    });
  } catch (err) {
    throw new ModelError(
      err.name === 'AbortError' ? `Model timed out after ${timeoutMs / 1000}s.` : `Network error: ${err.message}`,
      err.name === 'AbortError' ? 'timeout' : 'network',
      504,
    );
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ModelError(data?.error?.message || `OpenRouter returned ${res.status}`, 'http', res.status);
  }
  const text = data?.choices?.[0]?.message?.content || '';
  const json = parseJson(text);
  if (!json) throw new ModelError('Model did not return valid JSON.', 'badjson');

  return {
    json,
    meta: {
      model: data.model || model,
      cost: Number(data?.usage?.cost ?? 0),
      inputTokens: data?.usage?.prompt_tokens ?? null,
      outputTokens: data?.usage?.completion_tokens ?? null,
      latencyMs: Date.now() - t0,
    },
  };
}

export function parseJson(text) {
  if (!text) return null;
  const cleaned = String(text).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
}

// Reports describe conditions, never people. Any output that mentions
// appearance, clothing or demographics is rejected and logged as a failure.
const PERSON_TERMS =
  /\b(black|white|asian|latin[oax]?|hispanic|african|race|racial|ethnic\w*|man|men|woman|women|male|female|boy|girl|teen\w*|elderly|old (?:man|woman)|young (?:man|woman)|homeless|transient|hoodie|jacket|shirt|hat|wearing|dressed|tattoo\w*|beard\w*|skin|hair)\b/i;

export function mentionsPeople(text) {
  return PERSON_TERMS.test(String(text || ''));
}

export function clamp01(n, fallback = 0) {
  const x = Number(n);
  return Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : fallback;
}

export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export function errorResponse(err) {
  const status = err instanceof ModelError ? err.status : 500;
  return jsonResponse({ error: err.message, kind: err.kind || 'server' }, status);
}

export async function readJson(request, maxBytes = 8 * 1024 * 1024) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > maxBytes) throw new ModelError('Upload too large.', 'toolarge', 413);
  try {
    return await request.json();
  } catch {
    throw new ModelError('Request body must be JSON.', 'badrequest', 400);
  }
}
