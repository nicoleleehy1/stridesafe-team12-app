// The Google Maps bottom sheet: a white rounded panel that sits above the tab
// bar and snaps between a few heights. Drag the header (or the body while it
// isn't fully open) to move it; once fully open the body scrolls by itself.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export const NAV_H = 78; // tab bar height; the sheet sits above it (plus the home-indicator inset)
const SNAP_PX = { min: 74, peek: 196 };

export function GmSheet({ snaps = ['peek', 'full'], snap, onSnap, head, trail, children, className = '', label, bodyRef, tint }) {
  const ref = useRef(null);
  const body = useRef(null);
  const [avail, setAvail] = useState(window.innerHeight - NAV_H);
  const [own, setOwn] = useState(0);
  const idx = Math.min(snap ?? own, snaps.length - 1);
  const [live, setLive] = useState(null); // height while dragging
  const drag = useRef(null);

  // Space above the tab bar, from the app frame (the phone frame on desktop).
  useLayoutEffect(() => {
    const frame = ref.current?.offsetParent;
    if (!frame) return undefined;
    const measure = () => {
      const nav = frame.querySelector('.gm-nav');
      setAvail(frame.clientHeight - (nav?.offsetHeight || NAV_H));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);
    return () => ro.disconnect();
  }, []);

  const top = useRef(60);
  const full = Math.max(260, avail - top.current);
  const px = (s) => (s === 'full' ? full : s === 'half' ? Math.round(avail * 0.52) : Math.min(SNAP_PX[s] || 200, full));
  const heights = snaps.map(px);
  const h = live ?? heights[idx];
  const atFull = snaps[idx] === 'full' && live == null;

  const setIdx = useCallback((i) => (onSnap ? onSnap(i) : setOwn(i)), [onSnap]);

  // Tell the map buttons where the sheet's top edge is.
  useLayoutEffect(() => {
    const frame = ref.current?.offsetParent;
    frame?.style.setProperty('--sheet-h', `${Math.round(h)}px`);
    frame?.style.setProperty('--sheet-full', h >= full - 4 ? '1' : '0');
    if (frame) frame.dataset.sheetFull = h >= full - 4 ? '1' : '0';
  }, [h, full]);
  useEffect(() => () => {
    const frame = ref.current?.offsetParent;
    frame?.style.setProperty('--sheet-h', '0px');
    if (frame) frame.dataset.sheetFull = '0';
  }, []);

  function down(e) {
    if (e.button > 0 || e.target.closest('button, a, input, textarea, select, label, [data-nodrag]')) return;
    const inBody = body.current?.contains(e.target);
    if (inBody && atFull) return; // let the body scroll
    drag.current = { y: e.clientY, h: heights[idx], t: performance.now(), moved: false, last: e.clientY, lt: performance.now(), v: 0 };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
  function move(e) {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dy) < 6) return;
    d.moved = true;
    const now = performance.now();
    d.v = (e.clientY - d.last) / Math.max(1, now - d.lt);
    d.last = e.clientY;
    d.lt = now;
    const lo = heights[0];
    const hi = heights[heights.length - 1];
    let v = d.h - dy;
    if (v > hi) v = hi + (v - hi) / 6;
    if (v < lo) v = lo - (lo - v) / 6;
    setLive(v);
  }
  function up(e) {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      setLive(null);
      return;
    }
    const projected = d.h - (e.clientY - d.y) - d.v * 140;
    let best = 0;
    heights.forEach((x, i) => { if (Math.abs(x - projected) < Math.abs(heights[best] - projected)) best = i; });
    setLive(null);
    setIdx(best);
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; }, 0);
  }
  const suppressClick = useRef(false);

  function wheel(e) {
    if (Math.abs(e.deltaY) < 8) return;
    if (e.deltaY > 0 && idx < snaps.length - 1) setIdx(idx + 1);
    else if (e.deltaY < 0 && idx > 0 && (body.current?.scrollTop || 0) <= 0 && snaps[idx] === 'full') setIdx(idx - 1);
  }

  return (
    <section
      ref={ref}
      className={`gm-sheet ${atFull ? 'full' : ''} ${live != null ? 'dragging' : ''} ${tint ? `tint-${tint}` : ''} ${className}`}
      style={{ height: full, transform: `translateY(${full - h}px)` }}
      aria-label={label}
      onPointerDown={down}
      onWheel={wheel}
      onClickCapture={(e) => { if (suppressClick.current) { e.stopPropagation(); e.preventDefault(); } }}
    >
      <div className="gm-grab" onClick={() => { if (!drag.current && idx < snaps.length - 1 && !suppressClick.current) setIdx(idx + 1); }}>
        <span className="gm-handle" />
      </div>
      {(head || trail) && (
        <header className="gm-head">
          <div className="gm-head-text">{head}</div>
          {trail && <div className="gm-head-trail">{trail}</div>}
        </header>
      )}
      <div
        className={`gm-body ${atFull ? 'scroll' : ''}`}
        ref={(n) => { body.current = n; if (bodyRef) bodyRef.current = n; }}
        style={{ paddingBottom: 28 }}
      >
        {children}
      </div>
    </section>
  );
}
