// Features 02 and 03 UI: hands-free audio listening, photo reporting, the
// manual fallback, and the shared draft review where the user edits, posts or
// discards whatever the AI drafted. Nothing is posted without the user.
import { useEffect, useRef, useState } from 'react';
import { categoryInfo, MANUAL_CATEGORIES } from '../data/categories.js';
import { callApi } from '../lib/api.js';
import { resizeImage } from '../lib/media.js';
import { AiLabel, Sheet } from './Chrome.jsx';
import { IconCamera, IconEdit, IconMic } from './Icons.jsx';

export const LOW_CONFIDENCE = 0.6;

export function ReportHome({ onPhoto, onListen, onManual, listening, onClose }) {
  return (
    <Sheet title="Report a condition" onClose={onClose}>
      <p className="muted small">Reports describe conditions, never people. They expire automatically.</p>
      <div className="report-options">
        <button className="option-card" onClick={onPhoto}>
          <IconCamera />
          <strong>Take a photo</strong>
          <span>AI drafts the report for you to check.</span>
        </button>
        <button className={`option-card ${listening ? 'on' : ''}`} onClick={onListen}>
          <IconMic />
          <strong>{listening ? 'Listening…' : 'Hands-free listening'}</strong>
          <span>Loud sounds become draft reports you confirm.</span>
        </button>
        <button className="option-card" onClick={onManual}>
          <IconEdit />
          <strong>Quick manual report</strong>
          <span>Pick a category. Works offline and without AI.</span>
        </button>
      </div>
    </Sheet>
  );
}

/* ---------------- Photo (feature 03) ---------------- */

export function PhotoReport({ coord, onDraft, onManual, onClose }) {
  const inputRef = useRef(null);
  const [state, setState] = useState({ phase: 'pick' });
  const [note, setNote] = useState('');

  async function handleFile(file) {
    if (!file) return;
    let image;
    try {
      image = await resizeImage(file);
    } catch (err) {
      setState({ phase: 'error', message: err.message });
      return;
    }
    setState({ phase: 'analyzing', image });
    try {
      const data = await callApi(
        'analyze-photo',
        { image, lat: coord[1], lng: coord[0], time: new Date().toISOString(), note },
        { timeoutMs: 30000, onFailHandled: 'Kept the photo and offered a manual report form with it attached.' },
      );
      const r = data.result;
      onDraft({
        source: 'photo',
        photo: image,
        category: r.category === 'none' ? 'other' : r.category,
        severity: r.severity,
        title: r.title,
        description: r.description,
        confidence: r.category === 'none' ? Math.min(r.confidence, 0.4) : r.confidence,
        aiGenerated: true,
        model: data.meta?.model,
        noHazard: r.category === 'none',
        blocksPath: r.blocksPath,
        coord,
      });
    } catch (err) {
      setState({ phase: 'failed', image, message: err.message });
    }
  }

  return (
    <Sheet title="Photo report" onClose={onClose}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      {state.phase === 'pick' && (
        <>
          <p className="muted small">Photograph the condition: a dark corner, a blocked sidewalk, debris. Avoid people; the AI is told to ignore them.</p>
          <input className="field" placeholder="Optional note (e.g. 'whole block is dark')" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn primary wide big" onClick={() => inputRef.current?.click()}>
            <IconCamera /> Open camera
          </button>
        </>
      )}
      {state.phase === 'analyzing' && (
        <div className="analyzing">
          <img src={state.image} alt="Your photo" className="detail-photo" />
          <div className="spinner-row"><span className="spinner" /> Analyzing photo… usually 3–8 s</div>
          <button className="btn ghost wide" onClick={() => onManual({ photo: state.image, coord })}>Skip AI, describe it myself</button>
        </div>
      )}
      {state.phase === 'failed' && (
        <div>
          <img src={state.image} alt="Your photo" className="detail-photo" />
          <p className="warn">The AI couldn't analyze this photo ({state.message}). Your photo is kept.</p>
          <div className="btn-row">
            <button className="btn primary" onClick={() => onManual({ photo: state.image, coord })}>Describe it myself</button>
            <button className="btn secondary" onClick={() => handleFile(dataUrlToFile(state.image))}>Try again</button>
          </div>
        </div>
      )}
      {state.phase === 'error' && <p className="warn">{state.message}</p>}
    </Sheet>
  );
}

function dataUrlToFile(dataUrl) {
  const [head, b64] = dataUrl.split(',');
  const mime = head.match(/data:(.*);/)[1];
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], 'photo.jpg', { type: mime });
}

/* ---------------- Audio (feature 02) ---------------- */

export function ListenPanel({ audio, onClose, onUploadClip }) {
  const { state, level, lastResult, start, stop, captureNow, error, sensitivity, setSensitivity, analyzing } = audio;
  const on = state !== 'off';
  const pct = level ? Math.max(0, Math.min(100, ((level.db + 70) / 70) * 100)) : 0;
  const thr = level ? Math.max(0, Math.min(100, ((level.threshold + 70) / 70) * 100)) : 0;
  return (
    <Sheet title="Hands-free listening" onClose={onClose}>
      <p className="muted small">
        Your phone or earbud mic listens for loud events (shouting, sirens, breaking glass). Only a short clip around a loud
        spike is sent for AI analysis, then deleted. Nothing is posted until you confirm.
      </p>
      <div className={`listen-status ${state}`}>
        <span className="live-dot" />
        {state === 'off' && 'Paused'}
        {state === 'starting' && 'Asking for microphone…'}
        {state === 'listening' && (analyzing ? 'Analyzing a sound…' : 'Listening')}
        {state === 'capturing' && 'Loud sound, capturing a few seconds…'}
      </div>
      {on && (
        <div className="meter" aria-label="Sound level">
          <div className="meter-fill" style={{ width: `${pct}%` }} />
          <div className="meter-threshold" style={{ left: `${thr}%` }} title="Trigger threshold" />
        </div>
      )}
      <label className="slider-row small">
        Sensitivity
        <input type="range" min="0" max="1" step="0.05" value={sensitivity} onChange={(e) => setSensitivity(Number(e.target.value))} />
      </label>
      {error && <p className="warn small">{error}</p>}
      <div className="btn-row">
        {on ? (
          <>
            <button className="btn primary" onClick={captureNow} disabled={state !== 'listening' || analyzing}>Check this sound now</button>
            <button className="btn secondary" onClick={stop}>Stop</button>
          </>
        ) : (
          <button className="btn primary wide big" onClick={start}><IconMic /> Start listening</button>
        )}
      </div>
      <label className="small muted upload-clip">
        Demo: analyze an audio file instead
        <input type="file" accept="audio/*" onChange={(e) => e.target.files?.[0] && onUploadClip(e.target.files[0])} />
      </label>
      {lastResult && (
        <p className="small muted">
          Last check: {lastResult.category === 'none' ? 'nothing to report' : categoryInfo(lastResult.category).label} ({Math.round(lastResult.confidence * 100)}%)
          {lastResult.heard?.length ? ` · heard ${lastResult.heard.join(', ')}` : ''}
        </p>
      )}
      <p className="tiny muted">Phones stop the mic when the screen locks. Keep the app open; the screen stays awake while listening.</p>
    </Sheet>
  );
}

/* ---------------- Draft review (shared) ---------------- */

export function DraftReview({ draft, onPost, onDiscard, voiceConfirm }) {
  const [form, setForm] = useState(() => ({
    category: draft.category,
    severity: draft.severity ?? 2,
    title: draft.title || categoryInfo(draft.category).label,
    description: draft.description || '',
  }));
  const [edited, setEdited] = useState(false);
  const [titleTouched, setTitleTouched] = useState(Boolean(draft.title));
  const low = draft.aiGenerated && (draft.confidence ?? 1) < LOW_CONFIDENCE;
  const update = (k, v) => {
    setForm((f) => {
      const next = { ...f, [k]: v };
      // Keep the default title in step with the category until the user types one.
      if (k === 'category' && !titleTouched) next.title = categoryInfo(v).label;
      return next;
    });
    if (k === 'title') setTitleTouched(true);
    setEdited(true);
  };
  const post = () => onPost({ ...draft, ...form, aiEdited: draft.aiGenerated && edited });

  useEffect(() => {
    if (!voiceConfirm) return undefined;
    return voiceConfirm({ onYes: post, onNo: onDiscard });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Sheet title={draft.source === 'audio' ? 'Heard something. Report it?' : draft.source === 'photo' ? 'Review AI draft' : 'New report'} tall>
      {draft.photo && <img className="detail-photo" src={draft.photo} alt="Your photo" />}
      {draft.aiGenerated && (
        <p>
          <AiLabel confidence={draft.confidence} model={draft.model} />
          {draft.heard?.length ? <span className="small muted"> · heard {draft.heard.join(', ')}</span> : null}
        </p>
      )}
      {draft.noHazard && <p className="warn small">The AI didn't see a hazard in this photo. Edit the details if it missed something, or discard.</p>}
      {low && !draft.noHazard && <p className="warn small">The AI isn't sure about this one. Please check the category before posting.</p>}

      <label className="field-label">What is it?</label>
      <div className="cat-grid">
        {MANUAL_CATEGORIES.map((c) => (
          <button key={c} className={`cat ${form.category === c ? 'on' : ''}`} onClick={() => update('category', c)} type="button">
            <span>{categoryInfo(c).icon}</span>
            {categoryInfo(c).label}
          </button>
        ))}
      </div>
      <label className="field-label">How serious?</label>
      <div className="seg">
        {[1, 2, 3].map((s) => (
          <button key={s} className={form.severity === s ? 'on' : ''} onClick={() => update('severity', s)} type="button">
            {['Minor', 'Notable', 'Serious'][s - 1]}
          </button>
        ))}
      </div>
      <label className="field-label" htmlFor="draft-title">Title</label>
      <input id="draft-title" className="field" value={form.title} onChange={(e) => update('title', e.target.value)} maxLength={60} />
      <label className="field-label" htmlFor="draft-desc">Details</label>
      <textarea id="draft-desc" className="field" rows={3} value={form.description} onChange={(e) => update('description', e.target.value)} maxLength={400} />
      {voiceConfirm && <p className="small muted">Say “yes” to post or “no” to discard. Anything else leaves it unposted.</p>}
      <div className="btn-row sticky">
        <button className="btn primary" onClick={post}>Post report</button>
        <button className="btn secondary" onClick={onDiscard}>Discard</button>
      </div>
    </Sheet>
  );
}
