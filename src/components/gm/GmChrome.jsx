// Floating map chrome in the Google Maps layout: search pill with mic, Ask and
// profile; quick chips (Home, Office, BART, Bus, Scooters...); the layers /
// locate / directions buttons; and the Explore / You / Contribute tab bar.
import { useEffect, useRef, useState } from 'react';
import { AskIcon, GI, PinLogo } from './GmIcons.jsx';
import { IconGear, IconLocate, IconMic } from '../Icons.jsx';

export function Avatar({ name, size = 40 }) {
  const initial = (name || '').trim()[0]?.toUpperCase();
  return (
    <span className="gm-avatar" style={{ width: size, height: size, fontSize: size * 0.46 }} aria-hidden>
      {initial || <GI n="walk" size={size * 0.6} />}
    </span>
  );
}

export function GmSearchPill({ onSearch, onMic, onAsk, onProfile, name, placeholder = 'Search here' }) {
  return (
    <div className="gm-pill" role="search">
      <button className="gm-pill-main" onClick={onSearch} aria-label="Search">
        <PinLogo size={32} />
        <span className="gm-pill-q">{placeholder}</span>
      </button>
      <button className="gm-pill-mic" onClick={onMic} aria-label="Search by voice"><GI n="mic" size={26} /></button>
      <button className="gm-pill-ask" onClick={onAsk} aria-label="Ask Maps"><AskIcon size={22} /><b>Ask</b></button>
      <button className="gm-pill-avatar" onClick={onProfile} aria-label="Your profile"><Avatar name={name} /></button>
    </div>
  );
}

export function GmChips({ chips, active, onPick }) {
  return (
    <div className="gm-chips" role="toolbar" aria-label="Quick places">
      {chips.map((c) => (
        <button key={c.id} className={`gm-chip ${active === c.id ? 'on' : ''}`} onClick={() => onPick(c.id)} aria-pressed={active === c.id}>
          <GI n={c.icon} size={22} />
          <span>{c.label}</span>
        </button>
      ))}
    </div>
  );
}

// The map buttons start as one stacked button (settings on top). Tapping it
// unfolds the stack into alerts, layers, locate and settings; an X at the top,
// tapping outside, or choosing layers, locate or settings folds it back.
// While a route is active (`route`), the layers button is left out, the mic
// shows when sound detection is on, and the stack rides above the trip card.
export function MapFabs({ onLayers, onLocate, onSettings, located, onAlerts, alertsOn = true, route = false, onListen, listening }) {
  const [open, setOpen] = useState(false);
  const [dockH, setDockH] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  // Keep the stack above the docked trip card, whatever its height.
  useEffect(() => {
    if (!route) return undefined;
    const read = () => {
      const card = ref.current?.closest('.app')?.querySelector('.sheet-layer.dock .sheet');
      setDockH(card ? Math.round(card.getBoundingClientRect().height) : 0);
    };
    read();
    const t = setInterval(read, 250);
    return () => clearInterval(t);
  }, [route]);
  const fold = (fn) => () => { setOpen(false); fn?.(); };
  const items = [
    open && { key: 'close', label: 'Close map buttons', click: () => setOpen(false), icon: <GI n="close" size={24} /> },
    onAlerts && { key: 'alerts', label: alertsOn ? 'Hide alerts on the map' : 'Show alerts on the map', on: alertsOn, pressed: alertsOn, click: onAlerts, icon: <GI n="warn" size={26} /> },
    !route && onLayers && { key: 'layers', label: 'Map layers', click: fold(onLayers), icon: <GI n="layers" size={26} /> },
    route && listening && { key: 'mic', label: 'Listening for loud sounds', cls: 'live', click: fold(onListen), icon: <IconMic width={26} height={26} /> },
    { key: 'locate', label: 'Recenter map', on: located, click: fold(onLocate), icon: <IconLocate width={28} height={28} strokeWidth={2.2} /> },
    onSettings && { key: 'settings', label: open ? 'Settings' : 'Map buttons', click: () => (open ? fold(onSettings)() : setOpen(true)), icon: <IconGear width={26} height={26} strokeWidth={2} /> },
  ].filter(Boolean);
  const style = route ? { bottom: `calc(${dockH}px + var(--nav-h, 0px) + var(--safe-bottom, 0px) + 18px)` } : undefined;
  return (
    <div className={`gm-fabs ${open ? 'open' : 'stacked'} ${route ? 'route' : ''}`} ref={ref} style={style}>
      {items.map((it, idx) => {
        const d = items.length - 1 - idx;
        return (
          <button
            key={it.key}
            className={`gm-fab ${it.cls || ''}`}
            style={{ '--d': d }}
            onClick={it.click}
            aria-label={it.label}
            aria-expanded={it.key === 'settings' ? open : undefined}
            aria-pressed={it.pressed}
            data-on={it.on === undefined ? undefined : it.on ? '1' : '0'}
            data-hide={!open && it.key !== 'settings' && d >= 3 ? '1' : undefined}
            tabIndex={!open && it.key !== 'settings' ? -1 : undefined}
          >
            {it.icon}
            {it.key === 'mic' && <span className="live-dot" />}
          </button>
        );
      })}
    </div>
  );
}

export function GmNav({ tab, onTab }) {
  const items = [
    { id: 'map', label: 'Explore', icon: 'pin' },
    { id: 'profile', label: 'You', icon: 'bookmark', off: 'bookmarkO' },
    { id: 'report', label: 'Contribute', icon: 'addCircle', off: 'addCircleO' },
  ];
  return (
    <nav className="gm-nav" aria-label="Main">
      {items.map((it) => (
        <button key={it.id} className={`gm-nav-item ${tab === it.id ? 'on' : ''}`} onClick={() => onTab(it.id)} aria-current={tab === it.id ? 'page' : undefined}>
          <span className="gm-nav-pill"><GI n={tab === it.id ? it.icon : it.off || it.icon} size={26} /></span>
          <span className="gm-nav-label">{it.label}</span>
        </button>
      ))}
    </nav>
  );
}

// Map type and details, from the layers button.
export function LayersCard({ basemap, onBasemap, mode, onMode, showReports, onShowReports, onClose }) {
  const Opt = ({ id, label, art }) => (
    <button className={`gm-layer-opt ${basemap === id ? 'on' : ''}`} onClick={() => onBasemap(id)} aria-pressed={basemap === id}>
      <span className={`gm-layer-art ${art}`} /><span>{label}</span>
    </button>
  );
  const Tog = ({ on, label, icon, onClick }) => (
    <button className={`gm-layer-opt ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={on}>
      <span className="gm-layer-art tog"><GI n={icon} size={28} /></span><span>{label}</span>
    </button>
  );
  return (
    <div className="gm-layers" role="dialog" aria-label="Map details">
      <div className="gm-layers-head"><b>Map type</b><button onClick={onClose} aria-label="Close"><GI n="close" size={22} /></button></div>
      <div className="gm-layers-row">
        <Opt id="standard" label="Default" art="std" />
        <Opt id="satellite" label="Satellite" art="sat" />
      </div>
      <div className="gm-layers-head"><b>Map details</b></div>
      <div className="gm-layers-row">
        <Tog on={mode !== '2d'} label="3D buildings" icon="layers" onClick={() => onMode(mode === '2d' ? '3d' : '2d')} />
        <Tog on={showReports} label="Safety reports" icon="warn" onClick={() => onShowReports(!showReports)} />
      </div>
    </div>
  );
}
