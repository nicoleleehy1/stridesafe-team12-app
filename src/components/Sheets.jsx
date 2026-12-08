// Bottom sheets, one per screen in Figma "Walking safety · Frame 3 style".
// Numbers in comments match the frame names (01 Your usual walk, 04 Detour
// suggestion, 06 Sound report, ...). Docked cards sit above the tab bar and
// shrink to their header; everything else is a modal sheet.
import { useEffect, useState } from 'react';
import { categoryInfo, DATA_SOURCES, groupOf, MANUAL_CATEGORIES } from '../data/categories.js';
import { etaClock, fmtDistance } from '../lib/format.js';
import { timeAgo, timeUntil } from '../lib/media.js';
import { AlertGallery } from './gm/Alerts.jsx';
import { AiLabel, Btn, Row, Segmented, Sheet } from './Chrome.jsx';
import { GroupIcon, IconCamera, IconDraw, IconEdit, IconExternal, IconList, IconMic, IconChevron } from './Icons.jsx';

export const LOW_CONFIDENCE = 0.6;
const IMPACT = { 1: 'Minor impact on walking', 2: 'Moderate impact on walking', 3: 'Serious impact on walking' };

function Tile({ group, className = '' }) {
  return <span className={`row-icon g-${group} ${className}`}><GroupIcon group={group} size={18} /></span>;
}

/* 01 · Your usual walk (docked card) */
export function UsualWalkSheet({ commute, usual = true, route, status, onStart, onEdit, onDraw, collapsed, onCollapsedChange }) {
  return (
    <Sheet
      variant="card"
      collapsible
      collapsed={collapsed}
      onCollapsedChange={onCollapsedChange}
      label={usual ? 'Your usual walk' : 'Your walk'}
      title={commute.end.label}
      subtitle={route ? `${route.durationMin} min, ${fmtDistance(route.distanceM)}, arrive ${etaClock(route.durationMin)}` : 'Finding a route…'}
      trail={<Btn className="pill" onClick={onStart} disabled={!route}>Start</Btn>}
    >
      <div className="route-line">
        <span className="route-stop"><i />{commute.start.label}</span>
      </div>
      {status === 'evaluating' && <p className="cap" style={{ marginTop: 10 }}>Checking your route…</p>}
      <div className="actions row" style={{ marginTop: 12, marginBottom: 12 }}>
        {onDraw && <Btn kind="secondary" className="small" onClick={onDraw}><IconDraw width={18} height={18} /> Draw a route</Btn>}
        <Btn kind="secondary" className="small" onClick={onEdit}>Route settings</Btn>
      </div>
    </Sheet>
  );
}

/* 02 · Sound permission */
export function ListenPermissionSheet({ onAllow, onNotNow }) {
  return (
    <Sheet
      title="Listen for loud sounds?"
      subtitle="Optional"
      footer={<><Btn onClick={onAllow}>Allow while walking</Btn><Btn kind="plain" onClick={onNotNow}>Not now</Btn></>}
    >
      <div className="list plain-rows">
        <Row icon={<IconMic width={18} height={18} />} title="Only loud sounds" sub="No continuous recording" />
        <Row icon={<IconList width={18} height={18} />} title="Events, not people" sub="Clips are deleted" />
        <Row icon={<IconEdit width={18} height={18} />} title="You decide" sub="You review every report" />
      </div>
    </Sheet>
  );
}

/* 15 · Microphone is off */
export function MicOffSheet({ message, onRetry, onContinue }) {
  return (
    <Sheet
      title="Sound detection is off"
      subtitle={message || 'Microphone access is blocked'}
      footer={<><Btn onClick={onRetry}>Try again</Btn><Btn kind="plain" onClick={onContinue}>Continue without sound</Btn></>}
    >
      <p className="cap">Allow the microphone in your browser settings to turn it on.</p>
    </Sheet>
  );
}

/* 03 / 05 · Walking and updated directions (docked card) */
export function WalkingCard({ walk, route, commute, onReport, onEnd, collapsed, onCollapsedChange }) {
  const mins = walk.minutesLeft ?? route?.durationMin;
  const rerouted = route.using === 'alt';
  const via = rerouted ? route.alt?.streets.find((s) => !route.usual.streets.includes(s)) : null;
  return (
    <Sheet
      variant="card"
      collapsible
      collapsed={collapsed}
      onCollapsedChange={onCollapsedChange}
      label="Walk progress"
      title={`${mins} min`}
      subtitle={rerouted && via ? `Safer route via ${via}` : `to ${commute.end.label}`}
      trail={<Btn kind="secondary" className="pill" onClick={onEnd} style={{ color: 'var(--danger)' }}>End</Btn>}
    >
      <div className="facts" style={{ marginBottom: 12 }}>
        <div className="fact"><b>{etaClock(mins)}</b><span>Arrival</span></div>
        <div className="fact"><b>{fmtDistance(walk.remainingM)}</b><span>Left</span></div>
        <button className="fact fact-action" onClick={onReport}>
          <IconCamera width={18} height={18} /> Report
        </button>
      </div>
    </Sheet>
  );
}

/* 04 · Detour suggestion (docked card) */
export function DetourSheet({ route, placeOf, onAccept, onDecline, collapsed, onCollapsedChange, collapsible = true }) {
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
    <Sheet
      variant="card"
      collapsible={collapsible}
      collapsed={collapsed}
      onCollapsedChange={onCollapsedChange}
      label="Detour suggestion"
      lead={lead && <Tile group={groupOf(lead.category)} />}
      title={info ? info.label : 'Reported on your route'}
      subtitle={[lead && placeOf(lead.coord), `${n} report${n === 1 ? '' : 's'}${latest ? `, latest ${timeAgo(latest)}` : ''}`].filter(Boolean).join(', ')}
      footer={isReroute ? (
        <div className="actions row">
          <Btn kind="secondary" onClick={onDecline}>Keep route</Btn>
          <Btn onClick={onAccept}>Take detour</Btn>
        </div>
      ) : <Btn kind="secondary" onClick={onDecline}>Got it</Btn>}
    >
      {isReroute && (
        <div className="facts" style={{ marginBottom: 10 }}>
          <div className="fact"><b>{alt.durationMin} min</b><span>{extra > 0 ? `+${extra} min` : 'Same time'}</span></div>
          <div className="fact" style={{ flex: 2 }}><b className="row-ellipsis">{via || 'Another street'}</b><span>Safer route via</span></div>
        </div>
      )}
      {decision.outcome === 'too_long' && <p className="body">The detour adds {extra} min, more than your limit.</p>}
      {decision.outcome === 'warn' && <p className="body">No reasonable detour. Stay alert.</p>}
      <p className="sub" style={{ marginTop: 6 }}>{decision.explanation}</p>
      <div className="row-between" style={{ marginTop: 10 }}>
        <AiLabel source={decision.source} model={decision.meta?.model} />
        {clears && <span className="cap">Clears in {timeUntil(clears)}</span>}
      </div>
    </Sheet>
  );
}

/* Report chooser (Report tab / walking "Report") */
export function ReportChooser({ onPhoto, onManual, onListen, listening, onClose }) {
  return (
    <Sheet title="Report a condition" subtitle="Conditions only, never people" onClose={onClose}>
      <div className="list" style={{ marginBottom: 16 }}>
        <Row icon={<IconCamera width={18} height={18} />} iconClass="accent" title="Take a photo" sub="AI drafts it, you check" chevron onClick={onPhoto} />
        <Row icon={<IconList width={18} height={18} />} title="Choose what you noticed" chevron onClick={onManual} />
        <Row icon={<IconMic width={18} height={18} />} title="Sound detection" trail={listening ? 'On' : 'Off'} chevron onClick={onListen} />
      </div>
    </Sheet>
  );
}

/* Photo is being analyzed */
export function AnalyzingSheet({ photo, failed, message, onManual, onRetry, onCancel }) {
  return (
    <Sheet
      title={failed ? 'Couldn’t read the photo' : 'Reading your photo…'}
      subtitle={failed ? `The AI didn’t answer (${message}). Your photo is kept.` : 'Drafting your report'}
      onClose={onCancel}
      footer={failed ? (
        <><Btn onClick={onManual}>Describe it myself</Btn><Btn kind="plain" onClick={onRetry}>Try again</Btn></>
      ) : <Btn kind="secondary" onClick={onManual}>Skip AI, describe it myself</Btn>}
    >
      {photo && <img className="photo" src={photo} alt="Your photo" />}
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
    <Sheet
      title="Report a loud sound?"
      subtitle={`${place}, just now`}
      lead={<Tile group={groupOf(draft.category)} />}
      footer={(
        <>
          <Btn onClick={() => onPost(draft)}>Report {short}</Btn>
          <div className="actions row">
            <Btn kind="plain" onClick={onEdit}>Edit details</Btn>
            <Btn kind="plain" onClick={onNotNow}>Not now</Btn>
          </div>
        </>
      )}
    >
      <p className="body">{draft.description || `Possible ${short}.`}</p>
      <div style={{ marginTop: 10 }}><AiLabel confidence={draft.confidence} model={draft.model} /></div>
      <p className="cap" style={{ marginTop: 12 }}>
        Nothing posts unless you confirm{voiceConfirm ? '. You can also say “yes” or “no”' : ''}.
      </p>
    </Sheet>
  );
}

/* 08 · What did you notice? (manual report, or when the AI is unsure) */
export function NoticeSheet({ reason, photo, initial, onContinue, onCancel }) {
  const [category, setCategory] = useState(initial || null);
  return (
    <Sheet
      title="What did you notice?"
      subtitle={reason || undefined}
      onClose={onCancel}
      footer={<Btn onClick={() => onContinue(category)} disabled={!category}>Continue</Btn>}
    >
      {photo && <img className="photo" src={photo} alt="Your photo" style={{ marginBottom: 12 }} />}
      <div className="chips">
        {MANUAL_CATEGORIES.map((c) => (
          <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>
            <GroupIcon group={groupOf(c)} size={15} />{categoryInfo(c).label}
          </button>
        ))}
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
  const source = draft.photo ? 'Photo report' : draft.source === 'audio' ? 'From sound detection' : 'Manual report';

  return (
    <Sheet
      title="Review report"
      subtitle={`${source}, ${place}`}
      onClose={onCancel}
      footer={<Btn onClick={post} disabled={!form.title.trim()}>Post report</Btn>}
    >
      {draft.photo && (
        <div style={{ position: 'relative', marginBottom: 12 }}>
          <img className="photo" src={draft.photo} alt="Your photo" />
          {onRetake && <Btn kind="secondary" className="small" onClick={onRetake} style={{ position: 'absolute', right: 8, bottom: 8, background: 'var(--glass)' }}>Retake</Btn>}
        </div>
      )}
      {!editing ? (
        <div className="list">
          <Row icon={<GroupIcon group={groupOf(form.category)} size={18} />} iconClass={`g-${groupOf(form.category)}`} title={form.title} sub={IMPACT[form.severity]} trail={<button className="icon-btn" onClick={() => setEditing(true)} aria-label="Edit report"><IconEdit width={18} height={18} /></button>} />
          <div className="list-row"><span className="body">{form.description || 'No description.'}</span></div>
        </div>
      ) : (
        <div className="stack">
          <div className="chips">
            {MANUAL_CATEGORIES.map((c) => (
              <button key={c} className={`chip sm ${form.category === c ? 'on' : ''}`} onClick={() => set('category', c)}>{categoryInfo(c).label}</button>
            ))}
          </div>
          <input className="field" aria-label="Title" autoComplete="off" enterKeyHint="next" value={form.title} maxLength={60} onChange={(e) => set('title', e.target.value)} />
          <textarea className="field" aria-label="Details" rows={3} placeholder="What and where, e.g. north sidewalk dark for half a block" value={form.description} maxLength={400} onChange={(e) => set('description', e.target.value)} />
          <Segmented
            label="Impact"
            value={form.severity}
            onChange={(v) => set('severity', v)}
            options={[{ id: 1, label: 'Minor' }, { id: 2, label: 'Moderate' }, { id: 3, label: 'Serious' }]}
          />
        </div>
      )}
      {(draft.aiGenerated || draft.noHazard || low) && (
        <div className="stack" style={{ marginTop: 12, gap: 8 }}>
          {draft.aiGenerated && <span><AiLabel confidence={draft.confidence} model={draft.model} />{edited && <span className="cap"> edited by you</span>}</span>}
          {draft.noHazard && <p className="warn">The AI didn’t see a hazard in this photo. Check the details or cancel.</p>}
          {low && !draft.noHazard && <p className="warn">The AI isn’t sure about this one. Please check the type before posting.</p>}
        </div>
      )}
    </Sheet>
  );
}

/* 19 · Report posted */
export function PostedSheet({ report, place, walking, onBack, onUndo }) {
  return (
    <Sheet
      title="Report posted"
      subtitle={`${place}, visible for ${timeUntil(report.expiresAt)}`}
      lead={<Tile group={groupOf(report.category)} />}
      footer={<><Btn onClick={onBack}>{walking ? 'Back to walk' : 'Done'}</Btn><Btn kind="danger" onClick={onUndo}>Undo report</Btn></>}
    >
      <p className="body">{report.title}</p>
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
        <span className="grow">Source: DataSF<span className="muted">{src.label}</span></span>
        <IconExternal />
      </a>
    );
  }
  return (
    <div className="source-row">
      <span className="grow">
        Source: {report.seeded ? 'demo data' : 'walkers using StrideSafe'}
        <span className="muted">{report.mine ? 'You posted this' : 'Reported in the app'}</span>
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
  const meta = report.official
    ? `${info.label}, ${timeAgo(report.createdAt)}${report.confirmations ? `, confirmed by ${report.confirmations}` : ''}`
    : `${info.label}, ${timeAgo(report.createdAt)}, ${people} ${people === 1 ? 'person' : 'people'}${report.seeded ? ' (demo)' : ''}`;
  return (
    <Sheet
      label={question}
      title={prompt ? question : report.title}
      subtitle={place}
      lead={<Tile group={groupOf(report.category)} />}
      onClose={prompt ? undefined : onSkip}
      footer={!report.mine && (
        <>
          {!prompt && <p className="cap" style={{ textAlign: 'center', marginBottom: 4 }}>{question}</p>}
          <div className="actions row">
            <Btn kind="secondary" onClick={onFixed} disabled={report.dismissedByMe}>It’s fixed</Btn>
            <Btn onClick={onStill} disabled={report.confirmedByMe}>{report.confirmedByMe ? 'Thanks' : 'Still there'}</Btn>
          </div>
          {prompt && <Btn kind="plain" onClick={onSkip}>Skip</Btn>}
        </>
      )}
    >
      <p className="cap">{meta}</p>
      {report.photo && <img className="photo" src={report.photo} alt="Reported condition" style={{ marginTop: 10 }} />}
      {!prompt && report.description && <p className="body" style={{ marginTop: 10 }}>{report.description}</p>}
      {report.aiGenerated && <div style={{ marginTop: 10 }}><AiLabel confidence={report.confidence} model={report.model} /></div>}
      <ReportSource report={report} />
      <div style={{ height: 8 }} />
    </Sheet>
  );
}

/* Alerts on the route (rail): swipeable cards, same style as Explore */
export function AlertsSheet({ items, placeOf, onSelect, onClose }) {
  return (
    <Sheet title="On your route" subtitle={items.length ? `${items.length} alert${items.length === 1 ? '' : 's'} near your walk` : 'Nothing reported'} onClose={onClose}>
      {items.length > 0 && (
        <div className="alerts-gallery">
          <AlertGallery items={items} placeOf={placeOf} onOpen={onSelect} wide />
        </div>
      )}
    </Sheet>
  );
}

/* Arrival (docked card) */
export function ArrivedSheet({ commute, onDone, onActivity }) {
  return (
    <Sheet
      variant="card"
      title="You’ve arrived"
      subtitle={commute.end.label}
      footer={<div className="actions row"><Btn kind="secondary" onClick={onActivity}>Walk activity</Btn><Btn onClick={onDone}>Done</Btn></div>}
    />
  );
}

/* Heard a trigger phrase: scared, in danger, or wants another way */
export function SafetySheet({ kind, heard, canReroute, rerouted, onReroute, onClose }) {
  const danger = kind === 'danger';
  return (
    <Sheet
      title={danger ? 'Are you okay?' : rerouted ? 'Rerouting you' : 'Looking for a safer way'}
      subtitle={heard ? `Heard: “${heard}”` : undefined}
      onClose={onClose}
      footer={(
        <div className="actions">
          {danger && <a className="btn primary" href="tel:911">Call 911</a>}
          {canReroute && !rerouted && <Btn kind={danger ? 'secondary' : 'primary'} onClick={onReroute}>Take the safer route</Btn>}
          <Btn kind={danger || canReroute ? 'plain' : 'primary'} onClick={onClose}>{danger ? 'I’m okay' : rerouted ? 'Done' : 'Keep my route'}</Btn>
        </div>
      )}
    >
      <p className="cap">
        {rerouted
          ? 'Your route now avoids the reports near you.'
          : canReroute
            ? 'There is a safer route that avoids nearby reports. It takes a little longer.'
            : danger
              ? 'I did not find a safer route right now. Stay in well-lit areas and call 911 if you need help.'
              : 'Your current route is already the safest one I found.'}
      </p>
    </Sheet>
  );
}

/* Sound detection controls */
export function ListeningSheet({ audio, onClose, onUploadClip, onSimulatePhrase }) {
  const { state, level, lastResult, stop, start, captureNow, sensitivity, setSensitivity, analyzing, error } = audio;
  const on = state !== 'off';
  const pct = level ? Math.max(0, Math.min(100, ((level.db + 70) / 70) * 100)) : 0;
  const thr = level ? Math.max(0, Math.min(100, ((level.threshold + 70) / 70) * 100)) : 0;
  const status = {
    off: 'Off',
    starting: 'Asking for the microphone…',
    listening: analyzing ? 'Checking a sound…' : 'Listening for loud sounds',
    capturing: 'Loud sound. Capturing a few seconds…',
  }[state];
  return (
    <Sheet
      title="Sound detection"
      subtitle={<><span className={`status-dot ${on ? 'on' : ''}`} />{status}</>}
      onClose={onClose}
      footer={on ? (
        <div className="actions row">
          <Btn kind="secondary" onClick={stop}>Turn off</Btn>
          <Btn onClick={captureNow} disabled={state !== 'listening' || analyzing}>Check now</Btn>
        </div>
      ) : <Btn onClick={start}>Turn on</Btn>}
    >
      {on && (
        <div className="meter" aria-label="Sound level">
          <div className="meter-fill" style={{ width: `${pct}%` }} />
          <div className="meter-threshold" style={{ left: `${thr}%` }} />
        </div>
      )}
      <p className="cap">Only sounds past the amber line are checked. Also listening for phrases like “help”, “I’m scared” and “reroute me”.</p>
      {on && onSimulatePhrase && (
        <div className="actions row" style={{ marginTop: 10 }}>
          <Btn kind="secondary" className="small" onClick={() => onSimulatePhrase('help me')}>Demo: say “help”</Btn>
          <Btn kind="secondary" className="small" onClick={() => onSimulatePhrase('reroute me')}>Demo: say “reroute me”</Btn>
        </div>
      )}
      <div className="list plain-rows" style={{ marginTop: 14 }}>
        <div className="list-row" style={{ display: 'block' }}>
          <div className="row-between"><span className="row-title">Sensitivity</span><span className="row-sub">{sensitivity < 0.35 ? 'Very loud only' : sensitivity > 0.7 ? 'Sensitive' : 'Balanced'}</span></div>
          <input className="range" type="range" min="0" max="1" step="0.05" style={{ '--fill-pct': `${sensitivity * 100}%` }} value={sensitivity} onChange={(e) => setSensitivity(Number(e.target.value))} aria-label="Sensitivity" />
        </div>
        <label className="list-row" style={{ cursor: 'pointer' }}>
          <span className="row-text"><span className="row-title">Demo: analyze an audio file</span></span>
          <IconChevron width={16} height={16} style={{ color: 'var(--ink-3)' }} />
          <input type="file" accept="audio/*" hidden onChange={(e) => e.target.files?.[0] && onUploadClip(e.target.files[0])} />
        </label>
      </div>
      {error && <p className="warn" style={{ marginTop: 10 }}>{error}</p>}
      {lastResult && (
        <p className="cap" style={{ marginTop: 10 }}>
          Last check: {lastResult.category === 'none' ? 'nothing to report' : categoryInfo(lastResult.category).label}
          {lastResult.heard?.length ? `, heard ${lastResult.heard.join(', ')}` : ''}
        </p>
      )}
    </Sheet>
  );
}
