// Client wrapper for the /api model endpoints. Every call is logged to the
// cost ledger, and every failure or rejected output goes to the failure log.
import { logFailure, logModelCall } from './store.js';

export class ApiError extends Error {
  constructor(message, kind) {
    super(message);
    this.kind = kind;
  }
}

const OP_LABEL = {
  'analyze-audio': 'Audio analyzer',
  'analyze-photo': 'Vision analyzer',
  'merge-reports': 'Report merger',
  ask: 'Ask Maps',
};

export async function callApi(endpoint, payload, { timeoutMs = 30000, onFailHandled = '' } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const res = await fetch(`/api/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(data.error || `Server error ${res.status}`, data.kind || 'http');

    if (data.meta) {
      logModelCall({
        op: OP_LABEL[endpoint] || endpoint,
        model: data.meta.model,
        cost: data.meta.cost,
        latencyMs: data.meta.latencyMs,
        inputTokens: data.meta.inputTokens,
        outputTokens: data.meta.outputTokens,
        ok: true,
      });
    }
    for (const flag of data.flags || []) {
      logFailure({
        callType: OP_LABEL[endpoint] || endpoint,
        whatWasWrong: FLAG_TEXT[flag] || flag,
        howUiHandled: FLAG_HANDLING[flag] || 'Output sanitized before display.',
        modelOutput: data.raw ? JSON.stringify(data.raw).slice(0, 500) : null,
      });
    }
    return data;
  } catch (err) {
    const kind = err.name === 'AbortError' ? 'timeout' : err.kind || 'network';
    const message = kind === 'timeout' ? `No answer after ${Math.round(timeoutMs / 1000)} s` : err.message;
    logModelCall({ op: OP_LABEL[endpoint] || endpoint, model: null, cost: 0, latencyMs: Math.round(performance.now() - t0), ok: false, error: message });
    logFailure({ callType: OP_LABEL[endpoint] || endpoint, whatWasWrong: `${kind}: ${message}`, howUiHandled: onFailHandled || 'Showed an error and offered a manual path.' });
    throw new ApiError(message, kind);
  } finally {
    clearTimeout(timer);
  }
}

const FLAG_TEXT = {
  person_description: 'Model output described a person (appearance/demographics), which the app forbids.',
  unknown_category: 'Model returned a category outside the allowed list.',
  dropped_invalid_zones: 'Merger returned zones with invalid coordinates or unknown report ids.',
};
const FLAG_HANDLING = {
  person_description: 'Text replaced with a neutral placeholder and confidence lowered; user must describe the condition.',
  unknown_category: 'Mapped to "none"/"other" and shown as low confidence for the user to correct.',
  dropped_invalid_zones: 'Invalid zones discarded; remaining zones used.',
};

export function fmtCost(c) {
  if (!c) return '$0.0000';
  return c < 0.01 ? `$${c.toFixed(4)}` : `$${c.toFixed(3)}`;
}
