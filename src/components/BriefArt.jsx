// Painted San Francisco scenes for the Brief, drawn in SVG so they stay crisp and
// need no image files. Each scene is built from layered colour fields plus many
// short, semi-transparent "brush strokes" (seeded, so they never shimmer), then
// roughened with a displacement filter and a little paper grain.
import { useMemo } from 'react';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// n short strokes scattered over a rectangle, in the given colours.
function strokes(r, { x, y, w, h }, colors, n, { len = 26, th = 5, ang = -6, op = 0.5 } = {}) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const cx = x + r() * w;
    const cy = y + r() * h;
    const a = ((ang + (r() - 0.5) * 18) * Math.PI) / 180;
    const l = len * (0.5 + r());
    out.push(
      <line
        key={`${x}-${y}-${i}`}
        x1={cx - Math.cos(a) * l / 2}
        y1={cy - Math.sin(a) * l / 2}
        x2={cx + Math.cos(a) * l / 2}
        y2={cy + Math.sin(a) * l / 2}
        stroke={colors[Math.floor(r() * colors.length)]}
        strokeWidth={th * (0.6 + r() * 0.8)}
        strokeLinecap="round"
        opacity={op * (0.6 + r() * 0.6)}
      />,
    );
  }
  return out;
}

function Defs({ id }) {
  return (
    <defs>
      <filter id="water-soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3.2 0.9" /></filter>
      <filter id={`${id}-paint`} x="-4%" y="-4%" width="108%" height="108%">
        <feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves="3" seed="4" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G" />
        <feGaussianBlur stdDeviation="0.5" />
      </filter>
      <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="9" />
        <feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.2  0 0 0 0 0.15  0 0 0 0.55 -0.12" />
      </filter>
    </defs>
  );
}

function Frame({ id, children }) {
  return (
    <svg viewBox="0 0 600 440" preserveAspectRatio="xMidYMid slice" role="img" aria-hidden className="brief-art-svg">
      <Defs id={id} />
      <g filter={`url(#${id}-paint)`}>{children}</g>
      <rect width="600" height="440" filter={`url(#${id}-grain)`} opacity="0.5" style={{ mixBlendMode: 'multiply' }} />
    </svg>
  );
}

/* Morning: the Golden Gate in fog, sun low behind it. */
function Morning() {
  const parts = useMemo(() => {
    const rr = rng(21);
    return {
      sky: strokes(rr, { x: -10, y: -10, w: 620, h: 270 }, ['#f6cba2', '#cdd6e0', '#f9e3c4', '#e9b9a8', '#b9c7d8'], 260, { len: 46, th: 9, ang: -4, op: 0.55 }),
      hills: strokes(rr, { x: 0, y: 238, w: 600, h: 70 }, ['#8a8db0', '#a39cb9', '#74809e'], 120, { len: 34, th: 6, ang: -8, op: 0.55 }),
      water: strokes(rr, { x: 0, y: 300, w: 600, h: 150 }, ['#6f9aa8', '#8db6bf', '#cfe2e0', '#5b8896', '#f1d3b4'], 220, { len: 120, th: 5, ang: 0, op: 0.4 }),
      glint: strokes(rr, { x: 360, y: 305, w: 130, h: 120 }, ['#fff0cf', '#ffd9a6'], 40, { len: 70, th: 3, ang: 0, op: 0.6 }),
      land: strokes(rr, { x: 0, y: 300, w: 230, h: 150 }, ['#4a6646', '#3b5439', '#6b7f4e', '#2f4631'], 220, { len: 30, th: 7, ang: -24, op: 0.6 }),
      fog: strokes(rr, { x: 0, y: 250, w: 600, h: 70 }, ['#ffffff', '#f4ece6'], 110, { len: 70, th: 12, ang: -1, op: 0.28 }),
    };
  }, []);
  return (
    <Frame id="bp-morning">
      <rect width="600" height="440" fill="#f2d3b6" />
      <rect width="600" height="300" fill="#cfd7e1" opacity="0.7" />
      <circle cx="430" cy="236" r="78" fill="#fff0cc" opacity="0.7" />
      <circle cx="430" cy="236" r="34" fill="#fffaf0" opacity="0.9" />
      {parts.sky}
      <path d="M0 262 Q90 238 190 252 T380 246 T600 258 L600 320 L0 320Z" fill="#8f91b3" opacity="0.8" />
      {parts.hills}
      <rect y="300" width="600" height="150" fill="#6c97a6" />
      <g filter="url(#water-soft)">{parts.water}{parts.glint}</g>
      {/* bridge: towers, deck, cables, suspenders */}
      <g stroke="#c4402a" strokeLinecap="round" fill="none">
        <path d="M168 150 V312 M182 150 V312" strokeWidth="6" />
        <path d="M410 150 V312 M424 150 V312" strokeWidth="6" />
        {[178, 208, 240, 272].map((y) => <path key={y} d={`M168 ${y} H182`} strokeWidth="4" />)}
        {[178, 208, 240, 272].map((y) => <path key={`b${y}`} d={`M410 ${y} H424`} strokeWidth="4" />)}
        <path d="M0 292 H600" stroke="#a9362a" strokeWidth="7" opacity="0.9" />
        <path d="M0 262 Q90 258 175 152 Q296 296 417 152 Q500 250 600 258" strokeWidth="3.2" />
        {Array.from({ length: 34 }, (_, i) => {
          const x = 20 + i * 17;
          if (x > 160 && x < 190) return null;
          if (x > 402 && x < 432) return null;
          return <path key={i} d={`M${x} 292 V${(x < 175 ? 262 - (x / 175) * 100 : x < 417 ? 150 + Math.abs(x - 296) * 0.9 : 258 - ((600 - x) / 183) * 80) + 20}`} strokeWidth="0.9" opacity="0.55" />;
        })}
      </g>
      <path d="M0 300 Q70 292 150 306 Q210 318 240 340 L240 440 L0 440Z" fill="#40593f" />
      {parts.land}
      {parts.fog}
      <ellipse cx="300" cy="288" rx="320" ry="16" fill="#fff" opacity="0.32" />
    </Frame>
  );
}

/* Afternoon: the Bay from a poppy hillside, Alcatraz and sailboats beyond. */
function Afternoon() {
  const parts = useMemo(() => {
    const rr = rng(31);
    const poppies = Array.from({ length: 70 }, (_, i) => {
      const x = rr() * 600;
      const y = 300 + rr() * 140;
      const c = ['#ea7a2c', '#f2a23c', '#8a78b8', '#f4e2a0', '#ffffff'][Math.floor(rr() * 5)];
      return <ellipse key={i} cx={x} cy={y} rx={2 + rr() * 3.4} ry={1.6 + rr() * 2.4} fill={c} opacity={0.85} />;
    });
    return {
      sky: strokes(rr, { x: -10, y: -10, w: 620, h: 220 }, ['#a7c9e6', '#c3dbee', '#8fb7da', '#e6f0f4'], 240, { len: 44, th: 9, ang: -3, op: 0.55 }),
      cloud: strokes(rr, { x: 40, y: 30, w: 520, h: 120 }, ['#ffffff', '#fbf1e0', '#f0e6dc'], 190, { len: 34, th: 11, ang: -2, op: 0.55 }),
      far: strokes(rr, { x: 0, y: 190, w: 600, h: 50 }, ['#98a6bd', '#a9a0b9', '#8793ab'], 100, { len: 36, th: 6, ang: -6, op: 0.55 }),
      bay: strokes(rr, { x: 0, y: 232, w: 600, h: 100 }, ['#7fa9c6', '#5f8fb2', '#a8c9de', '#d4e6ef'], 280, { len: 34, th: 5, ang: 0, op: 0.55 }),
      hill: strokes(rr, { x: 0, y: 290, w: 600, h: 160 }, ['#b99b63', '#8e7a48', '#d2b67c', '#7e8f4e', '#a78a52'], 420, { len: 30, th: 7, ang: -14, op: 0.6 }),
      poppies,
    };
  }, []);
  const boat = (x, y, s = 1) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 L14 0 L7 -26Z" fill="#fffaf0" />
      <path d="M-2 2 H18 L14 7 H2Z" fill="#7a6a58" />
    </g>
  );
  return (
    <Frame id="bp-afternoon">
      <rect width="600" height="440" fill="#bcd6ea" />
      {parts.sky}
      {parts.cloud}
      <path d="M0 214 Q100 184 210 206 T430 198 T600 210 V250 H0Z" fill="#9aa8be" opacity="0.9" />
      {parts.far}
      <rect y="226" width="600" height="96" fill="#79a5c4" />
      {parts.bay}
      <path d="M300 238 Q318 214 346 222 Q372 226 380 240Z" fill="#8c8d86" />
      <path d="M312 232 h46 v-8 h-46z" fill="#b8b6ac" opacity="0.8" />
      {[[110, 262, 1.1], [220, 280, 0.8], [470, 270, 1.2], [520, 296, 0.9], [60, 296, 0.8]].map(([x, y, s]) => boat(x, y, s))}
      <path d="M0 330 Q120 290 280 306 T600 296 V440 H0Z" fill="#b8985c" />
      {parts.hill}
      {parts.poppies}
    </Frame>
  );
}

/* Evening: skyline and Bay Bridge lit up at dusk. */
function Evening() {
  const parts = useMemo(() => {
    const rr = rng(41);
    const towers = [];
    let x = 14;
    while (x < 330) {
      const w = 16 + rr() * 22;
      const h = 50 + rr() * 100;
      towers.push({ x, w, h });
      x += w + 3 + rr() * 4;
    }
    const lights = [];
    towers.forEach((t, ti) => {
      const n = Math.floor((t.w * t.h) / 160);
      for (let i = 0; i < n; i += 1) {
        lights.push(<rect key={`${ti}-${i}`} x={t.x + 3 + rr() * (t.w - 8)} y={288 - t.h + 5 + rr() * (t.h - 10)} width="2.4" height="3" fill="#ffd37a" opacity={0.45 + rr() * 0.5} />);
      }
    });
    return {
      sky: strokes(rr, { x: -10, y: -10, w: 620, h: 280 }, ['#3d4172', '#7a5a96', '#c9708a', '#f0a35e', '#5b4f8c'], 300, { len: 46, th: 10, ang: -3, op: 0.5 }),
      water: strokes(rr, { x: 0, y: 290, w: 600, h: 150 }, ['#2b3760', '#3a4a78', '#c9708a', '#f0a35e', '#ffd37a'], 240, { len: 120, th: 5, ang: 0, op: 0.4 }),
      fog: strokes(rr, { x: 0, y: 262, w: 600, h: 40 }, ['#f3c3c0', '#e9a9b6'], 80, { len: 70, th: 10, ang: -1, op: 0.3 }),
      towers,
      lights,
    };
  }, []);
  return (
    <Frame id="bp-evening">
      <rect width="600" height="440" fill="#4a4a82" />
      <rect y="170" width="600" height="130" fill="#d98a78" opacity="0.7" />
      <rect y="230" width="600" height="70" fill="#f2aa62" opacity="0.55" />
      {parts.sky}
      {Array.from({ length: 18 }, (_, i) => <circle key={i} cx={(i * 97) % 600} cy={10 + ((i * 53) % 110)} r="1.3" fill="#fff6dc" opacity="0.8" />)}
      <rect y="288" width="600" height="160" fill="#2d3a62" />
      <g filter="url(#water-soft)">{parts.water}</g>
      {parts.towers.map((t, i) => <rect key={i} x={t.x} y={288 - t.h} width={t.w} height={t.h + 4} fill="#262747" />)}
      <path d="M232 288 L252 150 L272 288Z" fill="#2b2a4e" />
      <rect x="296" y="168" width="24" height="124" rx="10" fill="#2b2a4e" />
      {parts.lights}
      {/* Bay Bridge */}
      <g stroke="#ffd9a0" strokeLinecap="round" fill="none">
        <path d="M330 262 H600" strokeWidth="4" opacity="0.9" />
        <path d="M400 262 V200 M480 262 V200 M560 262 V210" strokeWidth="5" opacity="0.85" />
        <path d="M330 262 Q370 232 400 200 Q440 258 480 200 Q520 258 560 210 Q585 240 600 250" strokeWidth="2" opacity="0.8" />
      </g>
      {Array.from({ length: 22 }, (_, i) => <circle key={i} cx={338 + i * 12} cy="259" r="1.8" fill="#fff0c0" />)}
      {parts.fog}
      {/* reflections */}
      <g filter="url(#water-soft)">{Array.from({ length: 14 }, (_, i) => <rect key={i} x={30 + i * 22} y={300 + (i % 4) * 14} width="22" height="3" rx="1.5" fill="#ffd37a" opacity="0.4" />)}</g>
    </Frame>
  );
}

/* Union Square: the Dewey column, palms and the city around it. */
function UnionSquare() {
  const parts = useMemo(() => {
    const rr = rng(71);
    const people = Array.from({ length: 34 }, (_, i) => {
      const x = 30 + rr() * 540;
      const y = 350 + rr() * 80;
      const c = ['#c9553b', '#e8a23c', '#3f6e9a', '#2f2f35', '#e8e2d4', '#b8486a'][Math.floor(rr() * 6)];
      const s = 0.7 + (y - 350) / 70;
      return <g key={i} transform={`translate(${x} ${y}) scale(${s})`}><ellipse cx="0" cy="0" rx="3.6" ry="6" fill={c} /><circle cx="0" cy="-7.5" r="2.8" fill="#3a2f2a" /><rect x="-2" y="5" width="1.8" height="7" fill="#3a3a40" /><rect x="0.4" y="5" width="1.8" height="7" fill="#3a3a40" /></g>;
    });
    return {
      sky: strokes(rr, { x: -10, y: -10, w: 620, h: 220 }, ['#a9cbe8', '#cfe0ef', '#f6e4c8', '#e9f0f4'], 220, { len: 44, th: 9, ang: -3, op: 0.55 }),
      plaza: strokes(rr, { x: 0, y: 336, w: 600, h: 110 }, ['#d9c8aa', '#c9b693', '#e8dcc4', '#b8a583'], 320, { len: 46, th: 7, ang: 0, op: 0.55 }),
      fronds: strokes(rr, { x: 0, y: 0, w: 1, h: 1 }, ['#4f7f3a'], 0),
      people,
    };
  }, []);
  const palm = (x, top, lean) => (
    <g key={x}>
      <path d={`M${x} 340 Q${x + lean * 0.4} ${(340 + top) / 2} ${x + lean} ${top}`} stroke="#7a5a3a" strokeWidth="7" fill="none" strokeLinecap="round" />
      {[-70, -40, -12, 14, 40, 70, 100, -100].map((a) => {
        const rad = (a * Math.PI) / 180;
        const ex = x + lean + Math.sin(rad) * 44;
        const ey = top + 8 - Math.cos(rad) * 26 + Math.abs(Math.sin(rad)) * 24;
        return <path key={a} d={`M${x + lean} ${top} Q${x + lean + Math.sin(rad) * 24} ${top - 22} ${ex} ${ey}`} stroke="#4f7f3a" strokeWidth="5" fill="none" strokeLinecap="round" />;
      })}
    </g>
  );
  const bld = (x, w, h, c, win) => (
    <g key={x}>
      <rect x={x} y={340 - h} width={w} height={h} fill={c} />
      {Array.from({ length: Math.floor(h / 22) }, (_, r) => Array.from({ length: Math.floor(w / 18) }, (_, k) => <rect key={`${r}-${k}`} x={x + 6 + k * 18} y={340 - h + 8 + r * 22} width="8" height="12" fill={win} opacity="0.7" />))}
    </g>
  );
  return (
    <Frame id="bp-union">
      <rect width="600" height="440" fill="#bcd6ea" />
      {parts.sky}
      <g>
        {bld(0, 96, 250, '#d8c9b0', '#6f89a8')}
        {bld(96, 70, 190, '#c9b79c', '#6f89a8')}
        {bld(434, 84, 210, '#d3c2a6', '#6f89a8')}
        {bld(518, 90, 270, '#c9b9a2', '#6f89a8')}
      </g>
      <rect y="336" width="600" height="120" fill="#d6c6a8" />
      {parts.plaza}
      {palm(122, 150, -10)}
      {palm(478, 140, 12)}
      {/* Dewey column */}
      <rect x="276" y="288" width="48" height="56" fill="#cdbfa6" />
      <rect x="266" y="334" width="68" height="12" fill="#b9ab92" />
      <polygon points="288,288 312,288 308,110 292,110" fill="#bfae90" />
      <polygon points="300,288 312,288 308,110 300,110" fill="#a8977a" opacity="0.5" />
      <rect x="286" y="108" width="28" height="7" fill="#b9ab92" />
      <ellipse cx="300" cy="100" rx="7" ry="9" fill="#8a7a5a" />
      <path d="M296 91 L300 74 L304 91Z" fill="#8a7a5a" />
      <path d="M300 74 l-14 -12 M300 74 l14 -12" stroke="#8a7a5a" strokeWidth="3" strokeLinecap="round" />
      {parts.people}
    </Frame>
  );
}

/* Painted Ladies on Alamo Square: dense downtown behind, topiary and lawn in front. */
function PaintedLadies() {
  const P = useMemo(() => {
    const r = rng(51);
    const bld = [];
    let x = -20;
    const tints = ['#c9a79a', '#e3d3c4', '#9a8f9c', '#b88a78', '#d9cfc2', '#8f7c78', '#e8dcc8', '#a6989a', '#cdb7a8', '#b9a6b0'];
    while (x < 620) {
      const w = 22 + r() * 24;
      const h = 60 + r() * 90;
      const c = tints[Math.floor(r() * tints.length)];
      bld.push({ x, w, h, c });
      x += w + r() * 3;
    }
    return {
      bld,
      sky: strokes(r, { x: -10, y: -10, w: 620, h: 200 }, ['#e9c4d6', '#d8c8e0', '#c9d2e8', '#f1d8de', '#bfc7e2'], 520, { len: 44, th: 6, ang: -3, op: 0.7 }),
      skylineMarks: strokes(r, { x: 0, y: 90, w: 600, h: 180 }, ['#f2e6d6', '#6a5a62', '#d99a6a', '#9fb0c4', '#fff4dc'], 520, { len: 4, th: 3, ang: 0, op: 0.5 }),
      roofs: strokes(r, { x: 0, y: 225, w: 600, h: 80 }, ['#3c3c4a', '#55556a', '#6a3a3c', '#2e2e3a'], 200, { len: 30, th: 5, ang: -18, op: 0.55 }),
      lawn: strokes(r, { x: 0, y: 386, w: 600, h: 60 }, ['#4f9a34', '#6cb441', '#3c8230', '#86c456'], 320, { len: 22, th: 4, ang: -20, op: 0.55 }),
      bush: strokes(r, { x: 0, y: 366, w: 600, h: 24 }, ['#2f6a2e', '#4a8a36', '#7aa844', '#d9b43a'], 120, { len: 14, th: 4, ang: -8, op: 0.55 }),
    };
  }, []);
  const base = 376;
  const house = (x, w, h, body, trim, roof, key) => {
    const top = base - h;
    const rs = rng(100 + key);
    return (
      <g key={x}>
        <polygon points={`${x - 8},${top + 10} ${x + w / 2},${top - w * 0.62} ${x + w + 8},${top + 10}`} fill={roof} />
        <rect x={x} y={top + 6} width={w} height={h - 6} fill={body} />
        <polygon points={`${x + 4},${top + 12} ${x + w / 2},${top - w * 0.46} ${x + w - 4},${top + 12}`} fill={trim} />
        <polygon points={`${x + w * 0.22},${top + 12} ${x + w / 2},${top - w * 0.25} ${x + w * 0.78},${top + 12}`} fill={body} opacity="0.85" />
        <rect x={x + w * 0.42} y={top + 4} width={w * 0.16} height={h * 0.15} fill="#e9eef2" stroke="#6a5a52" strokeWidth="1.4" />
        <rect x={x + 6} y={top + h * 0.34} width={w - 12} height={h * 0.05} fill={trim} />
        {[0.1, 0.4, 0.7].map((f) => (
          <g key={f}>
            <rect x={x + w * f + 2} y={top + h * 0.4} width={w * 0.2} height={h * 0.26} fill="#e9eef2" stroke="#6a5a52" strokeWidth="1.2" />
            <line x1={x + w * f + 2 + w * 0.1} y1={top + h * 0.4} x2={x + w * f + 2 + w * 0.1} y2={top + h * 0.66} stroke="#6a5a52" strokeWidth="1" />
          </g>
        ))}
        <rect x={x + 6} y={top + h * 0.7} width={w - 12} height={h * 0.05} fill={trim} />
        <rect x={x + w * 0.1} y={top + h * 0.76} width={w * 0.22} height={h * 0.2} fill="#e9eef2" stroke="#6a5a52" strokeWidth="1.2" />
        <rect x={x + w * 0.68} y={top + h * 0.76} width={w * 0.22} height={h * 0.2} fill="#c9783a" stroke="#6a5a52" strokeWidth="1.2" />
        <path d={`M${x + w * 0.4} ${base} v-${h * 0.18} q${w * 0.1} -${h * 0.1} ${w * 0.2} 0 v${h * 0.18}Z`} fill="#6a4a3a" />
        {strokes(rs, { x, y: top + 8, w, h: h - 8 }, [body, trim, '#ffffff', '#8a7a68'], 26, { len: 12, th: 3.2, ang: -15, op: 0.45 })}
      </g>
    );
  };
  const tree = (x, y, s, key) => (
    <g key={key}>
      <rect x={x - 2} y={y} width="4" height={22 * s} fill="#5a4a3a" />
      <ellipse cx={x} cy={y - 4 * s} rx={24 * s} ry={22 * s} fill="#4f7f32" />
      {strokes(rng(300 + key), { x: x - 24 * s, y: y - 26 * s, w: 48 * s, h: 44 * s }, ['#2f6a2e', '#7aa844', '#a3c25a', '#3c7a2e'], 40, { len: 10, th: 4, ang: -30, op: 0.7 })}
    </g>
  );
  return (
    <Frame id="bp-ladies">
      <rect width="600" height="440" fill="#d3c8e2" />
      <rect width="600" height="170" fill="#e9c6d6" opacity="0.8" />
      {P.sky}
      {/* downtown skyline */}
      <g>
        {P.bld.map((b, i) => <rect key={i} x={b.x} y={272 - b.h} width={b.w} height={b.h + 40} fill={b.c} />)}
        <polygon points="118,64 96,240 140,240" fill="#e6d6c8" />
        <rect x="330" y="84" width="40" height="170" fill="#9a6a58" />
        <rect x="330" y="84" width="40" height="170" fill="#d9894a" opacity="0.35" />
        <rect x="470" y="98" width="46" height="150" fill="#e9e0d2" />
        <rect x="530" y="150" width="70" height="100" fill="#8b8a8a" opacity="0.8" />
      </g>
      {P.skylineMarks}
      <rect y="232" width="600" height="70" fill="#d9cfe0" opacity="0.18" />
      {/* roofs, then houses */}
      {P.roofs}
      {house(-20, 92, 150, '#8fa690', '#d9e2d0', '#4a4a58', 1)}
      {house(76, 90, 156, '#a8b6a2', '#e4ead8', '#454552', 2)}
      {house(170, 92, 150, '#f0d27a', '#f6e8b8', '#6a3a3c', 3)}
      {house(266, 92, 156, '#d6e6f2', '#f3f8fb', '#6a3a3c', 4)}
      {house(362, 94, 150, '#8cc3e2', '#cfe6f3', '#454552', 5)}
      {house(460, 96, 156, '#e8d8b8', '#fbf4e4', '#3c3c4a', 6)}
      {tree(64, base - 28, 1, 1)}{tree(166, base - 30, 1.05, 2)}{tree(262, base - 26, 1, 3)}{tree(356, base - 30, 1.15, 4)}{tree(450, base - 28, 1.05, 5)}{tree(552, base - 30, 1, 6)}
      <rect y="384" width="600" height="60" fill="#5fa03a" />
      {P.bush}
      {P.lawn}
    </Frame>
  );
}

/* Palace of Fine Arts at golden hour, fountain and lagoon. */
function PalaceFineArts() {
  const P = useMemo(() => {
    const r = rng(61);
    return {
      sky: strokes(r, { x: -10, y: -10, w: 620, h: 260 }, ['#5f8dbd', '#7aa2c9', '#a9c3d8', '#8a9cc0', '#c9a8b0'], 620, { len: 50, th: 7, ang: -4, op: 0.7 }),
      glow: strokes(r, { x: -10, y: 190, w: 620, h: 90 }, ['#f2b57a', '#f0c9a0', '#e8a090'], 260, { len: 60, th: 7, ang: -2, op: 0.6 }),
      stone: strokes(r, { x: 150, y: 134, w: 300, h: 166 }, ['#e8943a', '#f2b24a', '#c9742e', '#ffc86a', '#b8662c'], 300, { len: 14, th: 4, ang: -20, op: 0.45 }),
      dome: strokes(r, { x: 232, y: 66, w: 136, h: 64 }, ['#cfd8e4', '#e8eef4', '#9aa8bc', '#ffffff'], 120, { len: 18, th: 4, ang: -25, op: 0.6 }),
      trees: [...strokes(r, { x: -20, y: 160, w: 190, h: 150 }, ['#1f3a2a', '#2f5a3a', '#3f6a3a', '#12281c', '#5a7a3a'], 200, { len: 20, th: 6, ang: -40, op: 0.55 }), ...strokes(r, { x: 440, y: 170, w: 180, h: 140 }, ['#1f3a2a', '#2f5a3a', '#3f6a3a', '#5a7a3a', '#7a9a4a'], 200, { len: 20, th: 6, ang: -40, op: 0.55 })],
      lake: strokes(r, { x: 0, y: 330, w: 600, h: 80 }, ['#7a8fa8', '#8db0c6', '#e8943a', '#f2b24a', '#c9d6dc', '#5a7090'], 520, { len: 70, th: 4, ang: 0, op: 0.7 }),
      reflect: strokes(r, { x: 170, y: 332, w: 260, h: 70 }, ['#e8943a', '#f2b24a', '#ffc86a', '#c9742e'], 200, { len: 26, th: 4, ang: 82, op: 0.6 }),
      lawn: strokes(r, { x: 0, y: 408, w: 600, h: 40 }, ['#4f9a34', '#6cb441', '#3c8230', '#86c456'], 260, { len: 24, th: 4, ang: -18, op: 0.55 }),
      bushes: strokes(r, { x: 0, y: 360, w: 600, h: 50 }, ['#2f6a2e', '#4a8a36', '#c9b43a', '#7aa844', '#9aa84a'], 240, { len: 14, th: 5, ang: -30, op: 0.6 }),
    };
  }, []);
  const palace = (
    <g>
      <rect x="150" y="238" width="300" height="64" fill="#d98a42" />
      <rect x="150" y="230" width="300" height="10" fill="#f0b25a" />
      {Array.from({ length: 6 }, (_, i) => <rect key={i} x={166 + i * 50} y="246" width="8" height="52" fill="#b8662c" opacity="0.85" />)}
      <rect x="236" y="146" width="128" height="92" fill="#e8943a" />
      {[0, 1, 2].map((i) => <path key={i} d={`M${248 + i * 40} 238 V190 Q${262 + i * 40} 164 ${276 + i * 40} 190 V238Z`} fill="#ffb03a" />)}
      {[0, 1, 2, 3].map((i) => <rect key={i} x={240 + i * 40} y="168" width="9" height="70" fill="#c9742e" />)}
      <rect x="228" y="130" width="144" height="18" fill="#f0b25a" />
      <rect x="236" y="134" width="128" height="9" fill="#d98a42" opacity="0.8" />
      <path d="M232 130 Q300 46 368 130Z" fill="#cfd8e4" stroke="#4a5a78" strokeWidth="3" />
      <path d="M310 60 Q360 86 368 130 L318 130 Q326 90 310 60Z" fill="#8a9ab4" opacity="0.7" />
      <path d="M246 122 Q272 70 300 62 Q268 84 258 122Z" fill="#ffffff" opacity="0.7" />
      <path d="M232 130 Q300 52 368 130" stroke="#8a97a8" strokeWidth="2" fill="none" />
      <rect x="150" y="214" width="60" height="26" fill="#e8943a" />
    </g>
  );
  return (
    <Frame id="bp-palace">
      <rect width="600" height="440" fill="#7da2c6" />
      <rect y="170" width="600" height="130" fill="#d9a98a" opacity="0.6" />
      {P.sky}
      {P.glow}
      <g transform="translate(0 28)">
        <ellipse cx="90" cy="250" rx="110" ry="80" fill="#2f5a3a" />
        <ellipse cx="520" cy="262" rx="110" ry="74" fill="#3f6a3a" />
        {P.trees}
        {palace}
        {P.stone}
      {/* conifer in front */}
        <polygon points="190,150 150,300 230,300" fill="#1f3a2a" />
        <polygon points="190,196 142,304 238,304" fill="#2a4a32" opacity="0.9" />
      </g>
      <rect y="330" width="600" height="82" fill="#6a8aa4" />
      <g filter="url(#water-soft)">
        <g transform="translate(0 660) scale(1 -1)" opacity="0.5"><g transform="translate(0 28)">{palace}</g></g>
        {P.lake}
        {P.reflect}
      </g>
      {/* fountain */}
      <polygon points="299,362 301,362 304,306 296,306" fill="#ffffff" opacity="0.85" />
      <ellipse cx="300" cy="304" rx="12" ry="7" fill="#ffffff" opacity="0.65" />
      <ellipse cx="300" cy="366" rx="22" ry="4" fill="#ffffff" opacity="0.45" />
      {P.bushes}
      <path d="M-10 392 Q200 374 610 400 V420 Q200 400 -10 416Z" fill="#9aa0a8" />
      <rect y="412" width="600" height="40" fill="#5fa03a" />
      {P.lawn}
    </Frame>
  );
}

/* Chinatown by day: a street of red lanterns, signs and facades. */
function Chinatown() {
  const P = useMemo(() => {
    const r = rng(81);
    const lanterns = [];
    // [x, y, size] near-to-far, roughly converging on the street's vanishing point
    const spots = [
      [262, 238, 1.5], [394, 222, 1.7], [168, 252, 1.2], [336, 274, 1.3], [468, 268, 1.45], [112, 296, 1.1], [236, 308, 1.0], [418, 318, 1.15],
      [300, 190, 0.95], [214, 206, 0.9], [360, 198, 0.9], [448, 180, 1.0], [276, 156, 0.7], [326, 166, 0.7], [236, 168, 0.65], [390, 160, 0.75],
      [302, 132, 0.5], [262, 140, 0.5], [346, 140, 0.5], [286, 116, 0.4], [320, 118, 0.4], [150, 200, 0.8], [88, 240, 1.0], [500, 220, 1.2],
      [516, 300, 1.0], [60, 330, 0.9], [196, 340, 0.9], [452, 346, 0.95], [356, 346, 0.85], [270, 352, 0.8],
    ];
    spots.forEach(([x, y, s], i) => {
      lanterns.push(
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <line y1="-60" y2="-18" stroke="#3a2a2a" strokeWidth="1" opacity="0.7" />
          <rect x="-7" y="-21" width="14" height="6" fill="#5a2a34" />
          <ellipse cy="0" rx="26" ry="19" fill="#c93048" />
          <path d="M-26 0 Q0 -26 26 0 Q0 26 -26 0" fill="#e0586c" opacity="0.55" />
          {[-16, -8, 0, 8, 16].map((dx) => <path key={dx} d={`M${dx} -17 Q${dx * 1.5} 0 ${dx} 17`} stroke="#8a1a30" strokeWidth="1.3" fill="none" opacity="0.7" />)}
          <ellipse cx="-10" cy="-6" rx="6" ry="4" fill="#ff9aa4" opacity="0.55" />
          <rect x="-7" y="17" width="14" height="5" fill="#5a2a34" />
          <line y1="22" y2="40" stroke="#e8b84a" strokeWidth="2.2" />
          <ellipse cy="42" rx="4" ry="6" fill="#e8b84a" />
        </g>,
      );
    });
    return {
      lanterns,
      skyMarks: strokes(r, { x: 170, y: 0, w: 260, h: 120 }, ['#8fb6d8', '#b9d0e4', '#9fc0dc'], 160, { len: 26, th: 6, ang: -4, op: 0.7 }),
      left: strokes(r, { x: 0, y: 0, w: 200, h: 440 }, ['#c9a878', '#b8884a', '#9a6a3a', '#d9c08a', '#7a5a3a'], 200, { len: 22, th: 6, ang: -12, op: 0.45 }),
      right: strokes(r, { x: 330, y: 0, w: 270, h: 440 }, ['#e2c06a', '#b8884a', '#c98a5a', '#d9d0b0', '#8a6a4a'], 220, { len: 22, th: 6, ang: -12, op: 0.45 }),
      street: strokes(r, { x: 0, y: 330, w: 600, h: 110 }, ['#6e6a70', '#8a868c', '#55525a', '#a09ca2'], 220, { len: 30, th: 6, ang: 8, op: 0.5 }),
      far: strokes(r, { x: 190, y: 60, w: 150, h: 110 }, ['#c9b7a6', '#8a8a90', '#a89a92', '#d9c9b8'], 70, { len: 16, th: 5, ang: 80, op: 0.5 }),
    };
  }, []);
  const sign = (x, y, w, h, c, i) => (
    <g key={i}>
      <rect x={x} y={y} width={w} height={h} fill={c} />
      {[0.22, 0.5, 0.78].map((f) => <rect key={f} x={x + w * 0.3} y={y + h * f - 3} width={w * 0.4} height="5" fill="#fff4d8" opacity="0.8" />)}
    </g>
  );
  return (
    <Frame id="bp-chinatown">
      <rect width="600" height="440" fill="#a9c6e0" />
      {P.skyMarks}
      {/* far end of the street */}
      <rect x="196" y="76" width="142" height="116" fill="#c9baa8" />
      <polygon points="214,96 236,60 258,96" fill="#8a6a5a" />
      <rect x="276" y="104" width="46" height="90" fill="#9a8a88" />
      {P.far}
      {/* facades */}
      <polygon points="-20,-20 196,92 196,330 -20,440" fill="#d3b47c" />
      <polygon points="620,-20 338,88 338,330 620,440" fill="#dcc27a" />
      {P.left}
      {P.right}
      {[0, 1, 2, 3].map((i) => sign(380 + i * 52, 40 + i * 3, 36, 130 + i * 6, ['#c2302a', '#e8742a', '#2e6a4a', '#2c5aa0'][i], i))}
      {sign(440, 200, 34, 80, '#ffffff', 9)}
      <polygon points="196,92 196,330 120,340 120,60" fill="#c98a5a" opacity="0.55" />
      <polygon points="338,88 338,330 400,340 400,60" fill="#b8884a" opacity="0.4" />
      {/* street */}
      <polygon points="196,330 338,330 620,440 -20,440" fill="#6e6a70" />
      {P.street}
      <line x1="267" y1="330" x2="300" y2="440" stroke="#e8c84a" strokeWidth="3" opacity="0.7" />
      {/* car */}
      <rect x="150" y="350" width="104" height="66" rx="10" fill="#e4e4e8" />
      <rect x="164" y="356" width="76" height="24" rx="6" fill="#8aa0b4" />
      <rect x="156" y="396" width="14" height="8" fill="#d92b25" /><rect x="234" y="396" width="14" height="8" fill="#d92b25" />
      {/* cones */}
      {[[372, 404], [388, 420], [352, 394]].map(([x, y]) => <polygon key={x} points={`${x},${y - 20} ${x - 8},${y} ${x + 8},${y}`} fill="#ee7a2a" />)}
      {/* teal pole and red lamp */}
      <rect x="22" y="46" width="22" height="400" fill="#2e8a86" />
      <rect x="-6" y="-4" width="70" height="140" rx="10" fill="#c0344a" />
      <rect x="6" y="14" width="46" height="96" rx="6" fill="#efe6d2" />
      <path d="M-10 -4 Q28 -24 66 -4" fill="#a8283c" />
      {P.lanterns}
    </Frame>
  );
}

const SCENES = {
  gate: { Art: Morning, credit: 'Golden Gate in morning fog, oil on canvas', line: 'Fog on the bridge. Take it slow and watch the curb.' },
  poppies: { Art: Afternoon, credit: 'Poppies above the Bay, oil on canvas', line: 'Bright out on the water. A good time to walk.' },
  bridge: { Art: Evening, credit: 'Dusk over the Bay Bridge, oil on canvas', line: 'Dusk over the Bay. Streets quiet down, keep your eyes up.' },
  ladies: { Art: PaintedLadies, credit: 'The Painted Ladies, Alamo Square, oil on canvas', line: 'Sunny on the hill. Good light for a longer way round.' },
  palace: { Art: PalaceFineArts, credit: 'Palace of Fine Arts, oil on canvas', line: 'Golden light on the lagoon. A calm walk.' },
  union: { Art: UnionSquare, credit: 'Union Square, oil on canvas', line: 'Busy around the square. Keep to the lit crossings.' },
  chinatown: { Art: Chinatown, credit: 'Lanterns on Grant Avenue, oil on canvas', line: 'Lanterns up on Grant Ave. Watch for crowds.' },
};

// Which pictures suit which part of the day; tap the picture to see the next one.
const POOLS = {
  morning: ['gate', 'palace', 'ladies'],
  afternoon: ['poppies', 'ladies', 'union'],
  evening: ['bridge', 'chinatown', 'union'],
};

export function sceneFor(part, shift = 0) {
  const pool = POOLS[part] || POOLS.evening;
  return SCENES[pool[shift % pool.length]];
}

export function BriefScene({ part, shift = 0 }) {
  const { Art } = sceneFor(part, shift);
  return <Art />;
}

/* Scalloped sticker, like a price-tag seal. */
export function Sticker({ children, className = '', onClick, label }) {
  const pts = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const rad = i % 2 ? 44 : 50;
    return `${(50 + Math.cos(a) * rad).toFixed(1)},${(50 + Math.sin(a) * rad).toFixed(1)}`;
  }).join(' ');
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag className={`sticker ${className}`} onClick={onClick} aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden><polygon points={pts} /></svg>
      <span className="sticker-text">{children}</span>
    </Tag>
  );
}

/* Blurred walkers crossing a street, feathered into the page. */
export function WalkersArt() {
  const bits = useMemo(() => {
    const rr = rng(77);
    const shirts = ['#c9553b', '#e8a23c', '#3f6e9a', '#2f2f35', '#e8e2d4', '#6f8f5a', '#b8486a'];
    const people = Array.from({ length: 30 }, (_, i) => {
      const x = 20 + rr() * 560;
      const y = 30 + rr() * 200;
      const c = shirts[Math.floor(rr() * shirts.length)];
      const dir = rr() > 0.5 ? 1 : -1;
      return (
        <g key={i} transform={`translate(${x} ${y})`} opacity="0.92">
          <ellipse cx={dir * -6} cy="6" rx="14" ry="5" fill={c} opacity="0.28" />
          <ellipse cx="0" cy="0" rx="6" ry="9" fill={c} />
          <circle cx="0" cy="-10" r="4.4" fill="#3a2f2a" />
          <rect x="-3.4" y="8" width="2.6" height="10" rx="1.3" fill="#3a3a40" />
          <rect x="1" y="8" width="2.6" height="10" rx="1.3" fill="#3a3a40" />
        </g>
      );
    });
    const stripes = Array.from({ length: 11 }, (_, i) => (
      <polygon key={i} points={`${40 + i * 52},240 ${76 + i * 52},240 ${66 + i * 52},282 ${24 + i * 52},282`} fill="#f4efe6" opacity="0.9" />
    ));
    const side = Array.from({ length: 6 }, (_, i) => (
      <polygon key={`s${i}`} points={`${i * 40},${20 + i * 14} ${i * 40 + 70},${i * 14} ${i * 40 + 70},${i * 14 + 12} ${i * 40},${32 + i * 14}`} fill="#f4efe6" opacity="0.85" />
    ));
    return { people, stripes, side };
  }, []);
  return (
    <svg viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice" aria-hidden className="brief-art-svg">
      <defs>
        <filter id="bw-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5 2" /></filter>
        <filter id="bw-feather" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22" /></filter>
        <mask id="bw-mask"><rect x="40" y="30" width="520" height="240" rx="60" fill="#fff" filter="url(#bw-feather)" /></mask>
      </defs>
      <g mask="url(#bw-mask)">
        <rect width="600" height="300" fill="#b8b2a8" />
        {bits.stripes}
        <g filter="url(#bw-blur)">{bits.people}</g>
      </g>
    </svg>
  );
}
