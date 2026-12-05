// Bottom sheets, one per screen in Figma "Walking safety · Frame 3 style".
// Numbers in comments match the frame names (01 Your usual walk, 04 Detour
// suggestion, 06 Sound report, ...).
import { useEffect, useState } from 'react';
import { categoryInfo, DATA_SOURCES, groupOf, MANUAL_CATEGORIES } from '../data/categories.js';
import { etaClock, fmtDistance } from '../lib/format.js';
import { timeAgo, timeUntil } from '../lib/media.js';
import { AiLabel, Btn, Sheet } from './Chrome.jsx';
import { GroupIcon, IconEdit, IconExternal } from './Icons.jsx';

export const LOW_CONFIDENCE = 0.6;
const IMPACT = { 1: 'Minor impact on walking', 2: 'Moderate impact on walking', 3: 'Serious impact on walking' };

/* 01 · Your usual walk */
export function UsualWalkSheet({ commute, usual = true, route, status, onStart, onEdit, onDraw }) {
  return (
    <Sheet label={usual ? 'Your usual walk' : 'Your walk'}>
      <h2>{usual ? 'Your usual walk' : 'Your walk'}</h2>
      <p className="body">{commute.start.label}</p>
      <div className="gap-s" />
      <p className="body">{commute.end.label}</p>
      <p className="big-stat">
        {route ? `${route.durationMin} min, ${fmtDistance(route.distanceM)}` : 'Finding a route…'}
      </p>
      <p className="cap">
        {status === 'evaluating' ? 'Checking reports along your route…' : 'Arrive ' + (route ? etaClock(route.durationMin) : '—') + ' if you leave now' + (usual ? ' (demo commute)' : '')}
      </p>
      <div className="actions">
        <Btn onClick={onStart} disabled={!route}>Start walk</Btn>
        {onDraw && <Btn kind="secondary" onClick={onDraw}>Draw a different route</Btn>}
        <Btn kind="link" onClick={onEdit}>Edit route &amp; schedule</Btn>
      </div>
    </Sheet>
  );
}

/* 02 · Sound permission */
export function ListenPermissionSheet({ onAllow, onNotNow }) {
  return (
    <Sheet label="Listen for loud sounds?">
      <h2>Listen for loud sounds?</h2>
      <p className="sub">Optional. Photo and manual reports work without it.</p>
      <div className="gap-m" />
      <p className="body">Only loud sounds trigger an 8-second AI check. No continuous recording. Clips are deleted.</p>
      <div className="gap-m" />
      <p className="cap">Reports describe events, not people. No faces or voices are stored.</p>
      <div className="gap-s" />
      <p className="cap">You review every report before posting.</p>
      <div className="actions">
        <Btn onClick={onAllow}>Allow while walking</Btn>
        <Btn kind="secondary" onClick={onNotNow}>Not now</Btn>
      </div>
    </Sheet>
  );
}

/* 15 · Microphone is off */
export function MicOffSheet({ message, onRetry, onContinue }) {
  return (
    <Sheet label="Sound detection is off">
      <h2>Sound detection is off</h2>
      <p className="sub">{message || 'Microphone access is disabled. Your walk and photo reports still work.'}</p>
      <div className="gap-s" />
      <p className="cap">No clips are being recorded. To turn it on, allow the microphone for this site in your browser settings.</p>
      <div className="actions">
        <Btn onClick={onRetry}>Try again</Btn>
        <Btn kind="secondary" onClick={onContinue}>Continue without sound</Btn>
      </div>
    </Sheet>
  );
}

/* 03 / 05 · Walking and updated directions */
export function WalkingCard({ walk, route, commute, onReport, onEnd }) {
  const mins = walk.minutesLeft ?? route?.durationMin;
  const rerouted = route.using === 'alt';
  const via = rerouted ? route.alt?.streets.find((s) => !route.usual.streets.includes(s)) : null;
  return (
    <Sheet label="Walk progress">
      <h2>{mins} min, arrive {etaClock(mins)}</h2>
      <p className="sub">
        {rerouted && via ? `Safer route via ${via}` : `${commute.end.label}, ${fmtDistance(walk.remainingM)} left`}
      </p>
      <div className="actions row">
        <Btn kind="secondary" onClick={onReport}>Report</Btn>
        <Btn kind="link" onClick={onEnd}>End walk</Btn>
      </div>
    </Sheet>
  );
}

/* 04 · Detour suggestion */
export function DetourSheet({ route, placeOf, onAccept, onDecline }) {
  const { decision, usual, alt } = route;
  if (!decision || !usual) return null;
  const lead = decision.evidence[0];
  const info = lead ? categoryInfo(lead.category) : null;
  const n = decision.evidence.reduce((s, r) => s + 1 + r.confirmations, 0);
  const latest = decision.evidence.length ? Math.max(...decision.evidence.map((r) => r.createdAt)) : null;
  const clears = decision.evidence.length ? Math.max(...decision.evidence.map((r) => r.expiresAt)) : null;
  const extra = alt ? alt.durationMin - usual.durationMin : 0;
  const via = alt ? alt.streets.find((s) => !usual.streets.includes(s)) || alt.streets[0] : null;
  const isReroute = decision.outcome === 'reroute';
  return (
    <Sheet label="Detour suggestion">
      <h2>{info ? info.label : 'Reported on your route'}</h2>
      {lead && <p className="body">{placeOf(lead.coord)}</p>}
      <div className="gap-s" />
      <p className="cap">{n} report{n === 1 ? '' : 's'}{latest ? `, latest ${timeAgo(latest)}` : ''}</p>
      <div className="gap-s" />
      {isReroute && <p className="body">Via {via || 'another street'}, {extra > 0 ? `adds ${extra} min` : 'same time'}</p>}
      {decision.outcome === 'too_long' && <p className="body">The detour adds {extra} min, more than your limit.</p>}
      {decision.outcome === 'warn' && <p className="body">No reasonable detour. Stay alert on this stretch.</p>}
      {clears && <p className="cap" style={{ marginTop: 6 }}>Clears in {timeUntil(clears)} unless reconfirmed</p>}
      <p className="cap" style={{ marginTop: 10 }}>{decision.explanation}</p>
      <AiLabel source={decision.source} model={decision.meta?.model} />
      <div className="actions">
        {isReroute ? (
          <>
            <Btn onClick={onAccept}>Take detour ({alt.durationMin} min)</Btn>
            <Btn kind="secondary" onClick={onDecline}>Keep current route</Btn>
          </>
        ) : (
          <Btn kind="secondary" onClick={onDecline}>Got it</Btn>
        )}
      </div>
    </Sheet>
  );
}

/* Report chooser (Report tab / walking "Report" button) */
export function ReportChooser({ onPhoto, onManual, onListen, listening, onClose }) {
  return (
    <Sheet label="Report" onClose={onClose}>
      <h2>Report a condition</h2>
      <p className="sub">Reports describe conditions, never people. They expire on their own.</p>
      <div className="actions">
        <Btn onClick={onPhoto}>Take a photo</Btn>
        <Btn kind="secondary" onClick={onManual}>Choose what you noticed</Btn>
        <Btn kind="link" onClick={onListen}>{listening ? 'Sound detection is on' : 'Turn on sound detection'}</Btn>
      </div>
    </Sheet>
  );
}

/* Photo is being analyzed */
export function AnalyzingSheet({ photo, failed, message, onManual, onRetry, onCancel }) {
  return (
    <Sheet label="Photo report">
      <h2>{failed ? 'Couldn’t read the photo' : 'Reading your photo…'}</h2>
      {photo && <img className="photo" src={photo} alt="Your photo" />}
      {failed ? (
        <p className="sub">The AI didn’t answer ({message}). Your photo is kept. You can describe it yourself.</p>
      ) : (
        <p className="sub"><span className="spinner" />Drafting a report. This usually takes 3 to 8 seconds.</p>
      )}
      <div className="actions">
        {failed ? (
          <>
            <Btn onClick={onManual}>Describe it myself</Btn>
            <Btn kind="secondary" onClick={onRetry}>Try again</Btn>
          </>
        ) : (
          <Btn kind="secondary" onClick={onManual}>Skip AI, describe it myself</Btn>
        )}
        <Btn kind="link" onClick={onCancel}>Cancel</Btn>
      </div>
    </Sheet>
  );
}

/* 06 · Sound report */
export function SoundReportSheet({ draft, place, onPost, onNotNow, onEdit, voiceConfirm }) {
  useEffect(() => {
    if (!voiceConfirm) return undefined;
    return voiceConfirm({ onYes: () => onPost(draft), onNo: onNotNow });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const info = categoryInfo(draft.category);
  const short = (draft.heard?.[0] || info.label).toLowerCase();
  return (
    <Sheet label="Report a loud sound?">
      <h2>Report a loud sound?</h2>
      <p className="cap">{place}, just now</p>
      <div className="gap-m" />
      <p className="body">{draft.description || `Possible ${short}.`} Confirm what you heard.</p>
      <AiLabel confidence={draft.confidence} model={draft.model} />
      <div className="gap-m" />
      <p className="cap">Visible for {timeUntil(Date.now() + info.expiresMin * 60000)}. The audio clip is deleted.</p>
      <div className="gap-s" />
      <p className="cap">Nothing posts unless you confirm{voiceConfirm ? '. You can also say “yes” or “no”' : ''}.</p>
      <div className="actions">
        <Btn onClick={() => onPost(draft)}>Report {short}</Btn>
        <div className="row-between">
          <Btn kind="link" onClick={onEdit}>Edit details</Btn>
          <Btn kind="link" onClick={onNotNow}>Not now</Btn>
        </div>
      </div>
    </Sheet>
  );
}

/* 08 · What did you notice? (manual report, or when the AI is unsure) */
export function NoticeSheet({ reason, photo, initial, onContinue, onCancel }) {
  const [category, setCategory] = useState(initial || null);
  return (
    <Sheet label="What did you notice?">
      <h2>What did you notice?</h2>
      {photo && <img className="photo" src={photo} alt="Your photo" />}
      <p className="sub">{reason || 'Choose a type to continue.'}</p>
      <div className="gap-m" />
      <div className="chips">
        {MANUAL_CATEGORIES.map((c) => (
          <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>{categoryInfo(c).label}</button>
        ))}
      </div>
      <div className="gap-m" />
      <p className="cap">You can edit the details before posting.</p>
      <div className="actions">
        <Btn onClick={() => onContinue(category)} disabled={!category}>Continue</Btn>
        <Btn kind="link" onClick={onCancel}>Cancel</Btn>
      </div>
    </Sheet>
  );
}

/* 07 · Review report */
export function ReviewSheet({ draft, place, onPost, onCancel, onRetake }) {
  const [form, setForm] = useState({
    category: draft.category,
    severity: draft.severity ?? 2,
    title: draft.title || categoryInfo(draft.category).label,
    description: draft.description || '',
  });
  const [editing, setEditing] = useState(!draft.aiGenerated);
  const [edited, setEdited] = useState(false);
  const [titleTouched, setTitleTouched] = useState(Boolean(draft.title) && draft.aiGenerated);
  const low = draft.aiGenerated && (draft.confidence ?? 1) < LOW_CONFIDENCE;
  const set = (k, v) => {
    setForm((f) => {
      const next = { ...f, [k]: v };
      if (k === 'category' && !titleTouched) next.title = categoryInfo(v).label;
      return next;
    });
    if (k === 'title') setTitleTouched(true);
    setEdited(true);
  };
  const post = () => onPost({ ...draft, ...form, aiEdited: draft.aiGenerated && edited });

  return (
    <Sheet label="Review report">
      <h2>Review report</h2>
      <p className="cap">
        {draft.photo ? 'Photo attached' : draft.source === 'audio' ? 'From sound detection' : 'Manual report'}
        {draft.photo && onRetake ? <>. <button className="btn link" style={{ height: 'auto', padding: 0, fontSize: 12 }} onClick={onRetake}>Retake</button></> : null}
      </p>
      {draft.photo && <img className="photo" src={draft.photo} alt="Your photo" />}
      <div className="gap-s" />
      {!editing ? (
        <>
          <div className="edit-row">
            <div>
              <p className="body">{form.title}</p>
              <p className="cap">{place}</p>
            </div>
            <button className="icon-btn" onClick={() => setEditing(true)} aria-label="Edit report"><IconEdit /></button>
          </div>
          <hr className="divider" />
          <p className="body">{form.description || 'No description.'}</p>
          <div className="gap-s" />
          <p className="cap">{IMPACT[form.severity]}</p>
        </>
      ) : (
        <div className="stack">
          <div className="chips">
            {MANUAL_CATEGORIES.map((c) => (
              <button key={c} className={`chip sm ${form.category === c ? 'on' : ''}`} onClick={() => set('category', c)}>{categoryInfo(c).label}</button>
            ))}
          </div>
          <input className="field" aria-label="Title" value={form.title} maxLength={60} onChange={(e) => set('title', e.target.value)} />
          <textarea className="field" aria-label="Details" rows={3} placeholder="What and where, e.g. north sidewalk dark for half a block" value={form.description} maxLength={400} onChange={(e) => set('description', e.target.value)} />
          <div className="seg">
            {[1, 2, 3].map((s) => (
              <button key={s} className={`chip sm ${form.severity === s ? 'on' : ''}`} onClick={() => set('severity', s)}>{['Minor', 'Moderate', 'Serious'][s - 1]}</button>
            ))}
          </div>
          <p className="cap">{place}</p>
        </div>
      )}
      {draft.aiGenerated && <AiLabel confidence={draft.confidence} model={draft.model} />}
      {edited && draft.aiGenerated && <span className="cap"> (edited by you)</span>}
      {draft.noHazard && <p className="warn">The AI didn’t see a hazard in this photo. Check the details or cancel.</p>}
      {low && !draft.noHazard && <p className="warn">The AI isn’t sure about this one. Please check the type before posting.</p>}
      <div className="actions">
        <Btn onClick={post} disabled={!form.title.trim()}>Post report</Btn>
        <Btn kind="link" onClick={onCancel}>Cancel</Btn>
      </div>
    </Sheet>
  );
}

/* 19 · Report posted */
export function PostedSheet({ report, place, walking, onBack, onUndo }) {
  return (
    <Sheet label="Report posted">
      <h2>Report posted</h2>
      <p className="body">{report.title}</p>
      <div className="gap-s" />
      <p className="cap">{place}. Visible nearby for {timeUntil(report.expiresAt)}</p>
      <div className="actions">
        <Btn onClick={onBack}>{walking ? 'Back to walk' : 'Back to map'}</Btn>
        <Btn kind="link" onClick={onUndo}>Undo report</Btn>
      </div>
    </Sheet>
  );
}

/* 09 · Still there? (also used when tapping a report pin) */
// Where an alert's data comes from, with a link out of the app for city data.
function ReportSource({ report }) {
  const src = report.official ? DATA_SOURCES[report.dataset] : null;
  if (src) {
    return (
      <a className="source-row" href={src.url} target="_blank" rel="noopener noreferrer" aria-label={`Open the source on DataSF: ${src.label}`}>
        <GroupIcon group={groupOf(report.category)} size={18} />
        <span className="grow">Source: DataSF<span className="muted">{src.label}</span></span>
        <IconExternal />
      </a>
    );
  }
  return (
    <div className="source-row">
      <GroupIcon group={groupOf(report.category)} size={18} />
      <span className="grow">
        Source: {report.seeded ? 'demo data' : 'walkers using Adaptive Map'}
        <span className="muted">{report.mine ? 'You posted this report.' : 'Reported in the app, not by the city.'}</span>
      </span>
    </div>
  );
}

export function ConfirmSheet({ report, place, prompt, onStill, onFixed, onSkip }) {
  const info = categoryInfo(report.category);
  const question = {
    broken_light: 'Is the light still out?',
    poor_lighting: 'Is it still dark here?',
    blocked_sidewalk: 'Is the sidewalk still blocked?',
    construction: 'Is the construction still there?',
    debris: 'Is the debris still there?',
  }[report.category] || `Is the ${info.label.toLowerCase()} still happening?`;
  const people = 1 + report.confirmations;
  return (
    <Sheet label={question} onClose={prompt ? undefined : onSkip}>
      <h2>{prompt ? question : report.title}</h2>
      <p className="body">{place}</p>
      <div className="gap-s" />
      <p className="cap">
        {report.official
          ? `${info.label}, ${timeAgo(report.createdAt)}${report.confirmations ? `, confirmed by ${report.confirmations}` : ''}`
          : `${info.label}, reported ${timeAgo(report.createdAt)} by ${people} ${people === 1 ? 'person' : 'people'}${report.seeded ? ' (demo data)' : ''}`}
      </p>
      {report.photo && <img className="photo" src={report.photo} alt="Reported condition" />}
      {!prompt && report.description && <p className="body" style={{ marginTop: 10 }}>{report.description}</p>}
      {report.aiGenerated && <AiLabel confidence={report.confidence} model={report.model} />}
      <ReportSource report={report} />
      <div className="gap-m" />
      <p className="cap">{report.mine ? 'You posted this. Your identity is never shown.' : 'Your update keeps this report useful.'}</p>
      {!report.mine && (
        <div className="actions">
          <div className="actions row" style={{ marginTop: 0 }}>
            <Btn onClick={onStill} disabled={report.confirmedByMe}>{report.confirmedByMe ? 'Thanks' : 'Still there'}</Btn>
            <Btn kind="secondary" onClick={onFixed} disabled={report.dismissedByMe}>It’s fixed</Btn>
          </div>
          <Btn kind="link" onClick={onSkip}>Skip</Btn>
        </div>
      )}
    </Sheet>
  );
}

/* Arrival */
export function ArrivedSheet({ commute, onDone, onActivity }) {
  return (
    <Sheet label="You’ve arrived">
      <h2>You’ve arrived</h2>
      <p className="sub">{commute.end.label}. Listening and live tracking have stopped.</p>
      <div className="actions">
        <Btn onClick={onDone}>Back to map</Btn>
        <Btn kind="link" onClick={onActivity}>See walk activity</Btn>
      </div>
    </Sheet>
  );
}

/* Sound detection controls (mic round button) */
export function ListeningSheet({ audio, onClose, onUploadClip }) {
  const { state, level, lastResult, stop, start, captureNow, sensitivity, setSensitivity, analyzing, error } = audio;
  const on = state !== 'off';
  const pct = level ? Math.max(0, Math.min(100, ((level.db + 70) / 70) * 100)) : 0;
  const thr = level ? Math.max(0, Math.min(100, ((level.threshold + 70) / 70) * 100)) : 0;
  return (
    <Sheet label="Sound detection" onClose={onClose}>
      <h2>Sound detection</h2>
      <p className="body">
        <span className={`status-dot ${on ? 'on' : ''}`} />
        {state === 'off' && 'Off'}
        {state === 'starting' && 'Asking for the microphone…'}
        {state === 'listening' && (analyzing ? 'Checking a sound…' : 'Listening for loud sounds')}
        {state === 'capturing' && 'Loud sound. Capturing a few seconds…'}
      </p>
      {on && (
        <div className="meter" aria-label="Sound level">
          <div className="meter-fill" style={{ width: `${pct}%` }} />
          <div className="meter-threshold" style={{ left: `${thr}%` }} />
        </div>
      )}
      <p className="cap">Only sounds past the amber line trigger an AI check. Clips are deleted right after.</p>
      <div className="gap-m" />
      <label className="cap">Sensitivity</label>
      <input className="range" type="range" min="0" max="1" step="0.05" value={sensitivity} onChange={(e) => setSensitivity(Number(e.target.value))} />
      {error && <p className="warn">{error}</p>}
      {lastResult && (
        <p className="cap" style={{ marginTop: 8 }}>
          Last check: {lastResult.category === 'none' ? 'nothing to report' : categoryInfo(lastResult.category).label}
          {lastResult.heard?.length ? `, heard ${lastResult.heard.join(', ')}` : ''}
        </p>
      )}
      <div className="actions">
        {on ? (
          <>
            <Btn onClick={captureNow} disabled={state !== 'listening' || analyzing}>Check this sound now</Btn>
            <Btn kind="secondary" onClick={stop}>Turn off</Btn>
          </>
        ) : (
          <Btn onClick={start}>Turn on</Btn>
        )}
      </div>
      <label className="cap" style={{ display: 'block', marginTop: 14 }}>
        Demo: analyze an audio file instead{' '}
        <input type="file" accept="audio/*" onChange={(e) => e.target.files?.[0] && onUploadClip(e.target.files[0])} />
      </label>
    </Sheet>
  );
}
