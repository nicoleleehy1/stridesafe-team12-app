// Shared UI: floating map chrome from Figma "Walking safety · Frame 3 style"
// (search bar / turn card, Main-Alerts-Brief rail, round buttons, the
// Map / Report / Profile tab bar) and the building blocks every screen uses:
// a draggable bottom sheet, buttons, segmented controls and list rows.
import { useEffect, useRef, useState } from 'react';
import { fmtDistance } from '../lib/format.js';
import {
  IconAlert, IconBack, IconBrief, IconChevron, IconClose, IconGear, IconLocate, IconMain, IconMap, IconMic, IconPin, IconProfile, IconReport, IconTurn,
} from './Icons.jsx';

export function SearchPill({ destination, usual = true, onClick }) {
  return (
    <button className="float search-bar" onClick={onClick} aria-label={destination ? `Destination: ${destination}. Change destination` : 'Where to?'}>
      <IconPin className="pin" width={22} height={22} />
      <span className={`q ${destination ? '' : 'placeholder'}`}>{destination || 'Where to?'}</span>
      {destination && <span className="tag">{usual ? 'Usual walk' : 'Change'}</span>}
    </button>
  );
}

export function TurnCard({ maneuver }) {
  if (!maneuver) return null;
  const verb = { right: 'Right', left: 'Left', straight: 'Continue', arrive: 'Arrive' }[maneuver.turn];
  return (
    <div className="float turn-card" role="status" aria-live="polite">
      <span className="turn-icon"><IconTurn turn={maneuver.turn} size={32} /></span>
      <div>
        <div className="turn-street">{maneuver.turn === 'arrive' ? 'Destination' : maneuver.street || 'Continue'}</div>
        <div className="turn-sub">{verb} in {fmtDistance(maneuver.inM)}</div>
      </div>
    </div>
  );
}

export function SideRail({ panel, onPanel, alertCount, low }) {
  const items = [
    { id: 'main', label: 'Main', Icon: IconMain },
    { id: 'alerts', label: 'Alerts', Icon: IconAlert, badge: alertCount },
    { id: 'nearby', label: 'Brief', Icon: IconBrief },
  ];
  return (
    <nav className={`float side-rail ${low ? 'low' : ''}`} aria-label="Map views">
      {items.map(({ id, label, Icon, badge }) => (
        <button key={id} className={`rail-item ${panel === id ? 'active' : ''}`} onClick={() => onPanel(id)} aria-pressed={panel === id}>
          <Icon width={22} height={22} />
          <span>{label}</span>
          {badge ? <span className="badge">{badge}</span> : null}
        </button>
      ))}
    </nav>
  );
}

// Reference: two round buttons (settings, locate). Sound detection shows as a
// third only while it is on, so the walker can see the mic is live.
export function RoundButtons({ onSettings, onListen, listening, onRecenter, low }) {
  return (
    <div className={`right-stack ${low ? 'low' : ''}`}>
      <button className="round-btn" onClick={onSettings} aria-label="Settings"><IconGear /></button>
      <button className="round-btn" onClick={onRecenter} aria-label="Recenter map"><IconLocate /></button>
      {listening && (
        <button className="round-btn on" onClick={onListen} aria-label="Listening for loud sounds">
          <IconMic />
          <span className="live-dot" />
        </button>
      )}
    </div>
  );
}

export function BottomNav({ tab, onTab }) {
  const items = [
    { id: 'map', label: 'Map', Icon: IconMap },
    { id: 'report', label: 'Report', Icon: IconReport },
    { id: 'profile', label: 'You', Icon: IconProfile },
  ];
  return (
    <nav className="float bottom-nav" aria-label="Main">
      {items.map(({ id, label, Icon }) => (
        <button key={id} className={`nav-item ${tab === id ? 'active' : ''}`} onClick={() => onTab(id)} aria-label={label} aria-current={tab === id ? 'page' : undefined}>
          <Icon width={22} height={22} />
        </button>
      ))}
    </nav>
  );
}

/* ---------- bottom sheet ----------
   variant "modal": drag the grabber down (or tap the dimmed map) to close.
   variant "card" / "panel": drag down to shrink to the header, drag up or tap
   the header to open again. */
export function Sheet({
  label, title, subtitle, lead, trail, onClose, children, footer, variant = 'modal', collapsible = false, collapsed: collapsedProp,
  onCollapsedChange, className = '',
}) {
  const [own, setOwn] = useState(false);
  const collapsed = collapsible && (collapsedProp ?? own);
  const setCollapsed = (v) => (onCollapsedChange ? onCollapsedChange(v) : setOwn(v));
  const ref = useRef(null);
  const drag = useRef(null);
  const [dy, setDy] = useState(0);
  const [closing, setClosing] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => setDy(0), [collapsed]);

  function down(e) {
    if (e.button > 0 || e.target.closest('button, a, input, textarea, select, label')) return;
    drag.current = { y: e.clientY, t: performance.now(), moved: false, id: e.pointerId };
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function move(e) {
    const d = drag.current;
    if (!d) return;
    let v = e.clientY - d.y;
    if (Math.abs(v) > 4) d.moved = true;
    if (v < 0) v = collapsed ? Math.max(v, -120) / 2 : v / 5; // rubber band upward
    setDy(v);
  }
  function up(e) {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    const v = e.clientY - d.y;
    const speed = v / Math.max(1, performance.now() - d.t); // px per ms
    if (!d.moved) {
      if (collapsed) setCollapsed(false);
      setDy(0);
      return;
    }
    if (collapsible) {
      if (!collapsed && (v > 60 || speed > 0.5)) setCollapsed(true);
      else if (collapsed && (v < -30 || speed < -0.4)) setCollapsed(false);
      setDy(0);
    } else if (onClose && (v > 90 || speed > 0.6)) {
      setClosing(true);
      setDy(ref.current?.offsetHeight || 400);
      setTimeout(onClose, 220);
    } else setDy(0);
  }

  const handlers = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up };
  return (
    <section
      ref={ref}
      className={`sheet ${variant === 'card' ? 'card' : ''} ${collapsed ? 'collapsed' : ''} ${dragging ? 'dragging' : ''} ${className}`}
      role="dialog"
      aria-label={label || title}
      style={dy ? { transform: `translateY(${dy}px)`, ...(closing ? { opacity: 0, transition: 'transform .22s ease-in, opacity .22s' } : {}) } : undefined}
    >
      <div className="sheet-grab" {...handlers}>
        <div className="handle" aria-hidden />
        {(title || lead || trail || onClose) && (
          <header className="sheet-head">
            {lead && <span className="lead">{lead}</span>}
            <span className="text">
              {title && <span className="title">{title}</span>}
              {subtitle && <p className="sub">{subtitle}</p>}
            </span>
            {(trail || (onClose && variant === 'modal')) && (
              <span className="trail">
                {trail}
                {onClose && variant === 'modal' && <button className="close-btn" onClick={onClose} aria-label="Close"><IconClose width={16} height={16} strokeWidth={2.4} /></button>}
              </span>
            )}
          </header>
        )}
      </div>
      {children != null && children !== false && <div className="sheet-body">{children}</div>}
      {footer && <div className="sheet-foot">{footer}</div>}
    </section>
  );
}

export function Btn({ kind = 'primary', className = '', ...props }) {
  return <button className={`btn ${kind} ${className}`} {...props} />;
}

export function Segmented({ value, options, onChange, label }) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} className={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.icon}{o.label}
        </button>
      ))}
    </div>
  );
}

// One row of an iOS inset-grouped list.
export function Row({ icon, iconClass = '', title, sub, trail, chevron, onClick, href, className = '', ...rest }) {
  const inner = (
    <>
      {icon && <span className={`row-icon ${iconClass}`}>{icon}</span>}
      <span className="row-text">
        <span className="row-title">{title}</span>
        {sub && <span className="row-sub">{sub}</span>}
      </span>
      {(trail || chevron) && <span className="row-trail">{trail}{chevron && <IconChevron width={16} height={16} />}</span>}
    </>
  );
  if (href) return <a className={`list-row ${className}`} href={href} target="_blank" rel="noopener noreferrer" {...rest}>{inner}</a>;
  if (onClick) return <button className={`list-row ${className}`} onClick={onClick} {...rest}>{inner}</button>;
  return <div className={`list-row ${className}`} {...rest}>{inner}</div>;
}

export function PageTop({ title, onBack, backLabel = '' }) {
  return (
    <div className="page-top">
      <button className="back-btn" onClick={onBack} aria-label={backLabel || 'Back'}>
        <IconBack width={24} height={24} />{backLabel && <span>{backLabel}</span>}
      </button>
      {title && <span className="title">{title}</span>}
    </div>
  );
}

export function AiLabel({ confidence, model, source }) {
  return (
    <span className="ai-label" title={model ? `Generated by ${model}` : 'AI-generated'}>
      ✦ AI-generated{source === 'fallback' ? ' (fallback rules)' : ''}
      {confidence != null ? `, ${Math.round(confidence * 100)}% sure` : ''}
    </span>
  );
}
