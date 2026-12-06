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

const SCENES = {
  morning: { Art: Morning, credit: 'Golden Gate in morning fog, oil on canvas', line: 'Fog on the bridge. Take it slow and watch the curb.' },
  afternoon: { Art: Afternoon, credit: 'Poppies above the Bay, oil on canvas', line: 'Bright out on the water. A good time to walk.' },
  evening: { Art: Evening, credit: 'Dusk over the Bay Bridge, oil on canvas', line: 'Dusk over the Bay. Streets quiet down, keep your eyes up.' },
};

export function sceneFor(part) {
  return SCENES[part] || SCENES.evening;
}

export function BriefScene({ part }) {
  const { Art } = sceneFor(part);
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
