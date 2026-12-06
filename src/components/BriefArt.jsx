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
        strokeWidth={th * (0.5 + r() * 0.7)}
        strokeLinecap="round"
        opacity={op * 0.5 * (0.5 + r() * 0.7)}
      />,
    );
  }
  return out;
}

// Big soft colour clouds: they melt the layers together like wet-on-wet paint.
function blobs(r, { x, y, w, h }, colors, n, { size = 60, op = 0.4 } = {}) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    out.push(
      <ellipse
        key={`bl${x}-${y}-${i}`}
        cx={x + r() * w}
        cy={y + r() * h}
        rx={size * (0.6 + r() * 0.9)}
        ry={size * (0.25 + r() * 0.4)}
        fill={colors[Math.floor(r() * colors.length)]}
        opacity={op * (0.6 + r() * 0.6)}
      />,
    );
  }
  return out;
}

// Atmospheric perspective: the further a layer, the softer it is.
function Layer({ b = 0, children }) {
  return <g filter={b ? `url(#soft-${b})` : undefined}>{children}</g>;
}

function Defs({ id }) {
  return (
    <defs>
      {[2, 5, 10, 18].map((b) => (
        <filter key={b} id={`soft-${b}`} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation={b / 2} /></filter>
      ))}
      <filter id="canvas" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9 0.7" numOctaves="3" seed="2" result="t" />
        <feDiffuseLighting in="t" surfaceScale="1.6" diffuseConstant="1.05" lightingColor="#fff7e8" result="l">
          <feDistantLight azimuth="235" elevation="58" />
        </feDiffuseLighting>
        <feColorMatrix in="l" type="saturate" values="0" />
      </filter>
      <radialGradient id="vig" cx="50%" cy="50%" r="75%"><stop offset="62%" stopColor="#2a1f14" stopOpacity="0" /><stop offset="100%" stopColor="#2a1f14" stopOpacity="0.28" /></radialGradient>
      <filter id={`${id}-paint`} x="-4%" y="-4%" width="108%" height="108%">
        <feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves="3" seed="4" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="12" xChannelSelector="R" yChannelSelector="G" />
        <feGaussianBlur stdDeviation="0.9" />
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
      <rect width="600" height="440" filter={`url(#${id}-grain)`} opacity="0.32" style={{ mixBlendMode: 'multiply' }} />
      <rect width="600" height="440" filter="url(#canvas)" opacity="0.34" style={{ mixBlendMode: 'multiply' }} />
      <rect width="600" height="440" fill="url(#vig)" />
    </svg>
  );
}

/* Morning: the Golden Gate in fog, sun low behind it. */
function Morning() {
  const P = useMemo(() => {
    const r = rng(21);
    return {
      skyBlobs: blobs(r, { x: -40, y: -20, w: 680, h: 260 }, ['#f6c9a0', '#cdd6e2', '#f9e1c2', '#e8b7a6', '#b8c6d9', '#fbd7b0'], 26, { size: 120, op: 0.55 }),
      skyStrokes: strokes(r, { x: -10, y: -10, w: 620, h: 260 }, ['#f9dcc0', '#c8d4e2', '#f6c9a8', '#ffffff'], 420, { len: 70, th: 7, ang: -3, op: 0.5 }),
      hills: strokes(r, { x: 0, y: 236, w: 600, h: 70 }, ['#8a8db0', '#a39cb9', '#74809e', '#b7aec4'], 200, { len: 50, th: 5, ang: -7, op: 0.55 }),
      waterBlobs: blobs(r, { x: -20, y: 296, w: 640, h: 150 }, ['#6f9aa8', '#8db6bf', '#5b8896', '#d8c2b0', '#a9c6cb'], 24, { size: 110, op: 0.5 }),
      water: strokes(r, { x: 0, y: 300, w: 600, h: 150 }, ['#7fa9b6', '#a8c8cd', '#e5eeea', '#4f7e8c', '#f1d3b4'], 560, { len: 54, th: 4, ang: 0.5, op: 0.55 }),
      glint: strokes(r, { x: 370, y: 305, w: 120, h: 120 }, ['#fff0cf', '#ffd9a6'], 90, { len: 34, th: 3, ang: 0, op: 0.8 }),
      land: strokes(r, { x: 0, y: 300, w: 240, h: 150 }, ['#4a6646', '#3b5439', '#6b7f4e', '#2f4631', '#7d8a55'], 380, { len: 34, th: 5, ang: -28, op: 0.6 }),
      fog: blobs(r, { x: -60, y: 244, w: 720, h: 70 }, ['#ffffff', '#f6ece6', '#fbefe3'], 14, { size: 120, op: 0.3 }),
    };
  }, []);
  return (
    <Frame id="bp-morning">
      <Layer b={10}>
        <rect width="600" height="440" fill="#f2d3b6" />
        <rect width="600" height="300" fill="#d3d9e3" opacity="0.7" />
        <circle cx="430" cy="236" r="90" fill="#ffefc8" opacity="0.65" />
        {P.skyBlobs}
      </Layer>
      <Layer b={2}>{P.skyStrokes}</Layer>
      <Layer b={5}>
        <circle cx="430" cy="236" r="36" fill="#fffaf0" opacity="0.95" />
        <path d="M0 262 Q90 238 190 252 T380 246 T600 258 L600 320 L0 320Z" fill="#8f91b3" opacity="0.8" />
      </Layer>
      <Layer b={2}>{P.hills}</Layer>
      <Layer b={5}><rect y="300" width="600" height="150" fill="#6c97a6" />{P.waterBlobs}</Layer>
      <Layer b={2}>{P.water}{P.glint}</Layer>
      <Layer b={2}>
        <g stroke="#c4402a" strokeLinecap="round" fill="none">
          <path d="M168 150 V312 M182 150 V312" strokeWidth="6" />
          <path d="M410 150 V312 M424 150 V312" strokeWidth="6" />
          {[178, 208, 240, 272].map((y) => <path key={y} d={`M168 ${y} H182 M410 ${y} H424`} strokeWidth="4" />)}
          <path d="M0 292 H600" stroke="#a9362a" strokeWidth="7" opacity="0.9" />
          <path d="M0 262 Q90 258 175 152 Q296 296 417 152 Q500 250 600 258" strokeWidth="3.2" />
          {Array.from({ length: 34 }, (_, i) => {
            const x = 20 + i * 17;
            if ((x > 160 && x < 190) || (x > 402 && x < 432)) return null;
            return <path key={i} d={`M${x} 292 V${(x < 175 ? 262 - (x / 175) * 100 : x < 417 ? 150 + Math.abs(x - 296) * 0.9 : 258 - ((600 - x) / 183) * 80) + 20}`} strokeWidth="0.9" opacity="0.55" />;
          })}
        </g>
      </Layer>
      <Layer b={5}>
        <path d="M-20 296 Q70 286 150 304 Q235 322 290 380 Q300 420 270 450 L-20 450Z" fill="#40593f" />
        {P.land}
      </Layer>
      <Layer b={10}>
        {P.fog}
        <ellipse cx="300" cy="292" rx="330" ry="14" fill="#fff" opacity="0.18" />
      </Layer>
    </Frame>
  );
}

/* Afternoon: the Bay from a poppy hillside, Alcatraz and sailboats beyond. */
function Afternoon() {
  const P = useMemo(() => {
    const r = rng(31);
    const poppies = Array.from({ length: 90 }, (_, i) => {
      const x = r() * 600;
      const y = 306 + r() * 134;
      const c = ['#ea7a2c', '#f2a23c', '#8a78b8', '#f4e2a0', '#fffaf0'][Math.floor(r() * 5)];
      const sc = 0.5 + (y - 300) / 140;
      return <ellipse key={i} cx={x} cy={y} rx={(1.6 + r() * 2.6) * sc} ry={(1.2 + r() * 1.8) * sc} fill={c} opacity={0.8} />;
    });
    return {
      skyBlobs: blobs(r, { x: -40, y: -20, w: 680, h: 230 }, ['#a7c9e6', '#c3dbee', '#8fb7da', '#e6f0f4', '#b6d3ea'], 24, { size: 130, op: 0.55 }),
      cloudBlobs: blobs(r, { x: 20, y: 30, w: 560, h: 110 }, ['#ffffff', '#fbf3e4', '#f4eadf'], 22, { size: 70, op: 0.65 }),
      sky: strokes(r, { x: -10, y: -10, w: 620, h: 220 }, ['#b8d4ea', '#9cc1e0', '#e3eef3', '#ffffff'], 380, { len: 70, th: 7, ang: -3, op: 0.5 }),
      far: strokes(r, { x: 0, y: 188, w: 600, h: 54 }, ['#98a6bd', '#a9a0b9', '#8793ab', '#b3bccb'], 200, { len: 50, th: 5, ang: -6, op: 0.55 }),
      bayBlobs: blobs(r, { x: -20, y: 228, w: 640, h: 100 }, ['#7fa9c6', '#5f8fb2', '#a8c9de', '#d4e6ef', '#6f9bb8'], 22, { size: 100, op: 0.5 }),
      bay: strokes(r, { x: 0, y: 232, w: 600, h: 100 }, ['#86b0cc', '#5f8fb2', '#b6d2e4', '#e4f0f5'], 520, { len: 46, th: 4, ang: 0, op: 0.55 }),
      hillBlobs: blobs(r, { x: -40, y: 300, w: 680, h: 150 }, ['#b99b63', '#8e7a48', '#d2b67c', '#7e8f4e', '#a78a52', '#c9ab6e'], 26, { size: 90, op: 0.55 }),
      hill: strokes(r, { x: 0, y: 292, w: 600, h: 160 }, ['#b99b63', '#8e7a48', '#d9be83', '#7e8f4e', '#a78a52', '#6f7f44'], 700, { len: 36, th: 5, ang: -16, op: 0.6 }),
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
      <Layer b={10}>
        <rect width="600" height="440" fill="#bcd6ea" />
        {P.skyBlobs}
        {P.cloudBlobs}
      </Layer>
      <Layer b={2}>{P.sky}</Layer>
      <Layer b={5}><path d="M0 214 Q100 184 210 206 T430 198 T600 210 V250 H0Z" fill="#9aa8be" opacity="0.9" /></Layer>
      <Layer b={2}>{P.far}</Layer>
      <Layer b={5}><rect y="226" width="600" height="96" fill="#79a5c4" />{P.bayBlobs}</Layer>
      <Layer b={2}>
        {P.bay}
        <path d="M300 238 Q318 214 346 222 Q372 226 380 240Z" fill="#8c8d86" />
        <path d="M312 232 h46 v-8 h-46z" fill="#b8b6ac" opacity="0.8" />
        {[[110, 262, 1.1], [220, 280, 0.8], [470, 270, 1.2], [520, 296, 0.9], [60, 296, 0.8]].map(([x, y, s]) => boat(x, y, s))}
      </Layer>
      <Layer b={5}><path d="M0 330 Q120 290 280 306 T600 296 V440 H0Z" fill="#b8985c" />{P.hillBlobs}</Layer>
      <Layer b={2}>{P.hill}</Layer>
      <Layer b={2}>{P.poppies}</Layer>
    </Frame>
  );
}

/* Evening: skyline and Bay Bridge lit up at dusk. */
function Evening() {
  const P = useMemo(() => {
    const r = rng(41);
    const towers = [];
    let x = 14;
    while (x < 330) {
      const w = 16 + r() * 22;
      const h = 50 + r() * 100;
      towers.push({ x, w, h });
      x += w + 3 + r() * 4;
    }
    const lights = [];
    towers.forEach((t, ti) => {
      const n = Math.floor((t.w * t.h) / 150);
      for (let i = 0; i < n; i += 1) {
        lights.push(<rect key={`${ti}-${i}`} x={t.x + 3 + r() * (t.w - 8)} y={288 - t.h + 5 + r() * (t.h - 10)} width="2.4" height="3" fill="#ffd37a" opacity={0.45 + r() * 0.5} />);
      }
    });
    return {
      skyBlobs: blobs(r, { x: -40, y: -20, w: 680, h: 300 }, ['#3d4172', '#7a5a96', '#c9708a', '#f0a35e', '#5b4f8c', '#e58f7a'], 30, { size: 130, op: 0.55 }),
      sky: strokes(r, { x: -10, y: -10, w: 620, h: 290 }, ['#4a4a82', '#8a6aa0', '#d98a78', '#f2aa62'], 420, { len: 80, th: 7, ang: -3, op: 0.5 }),
      waterBlobs: blobs(r, { x: -20, y: 290, w: 640, h: 150 }, ['#2b3760', '#3a4a78', '#c9708a', '#f0a35e', '#6a5a8c'], 24, { size: 110, op: 0.5 }),
      water: strokes(r, { x: 0, y: 292, w: 600, h: 150 }, ['#2b3760', '#3a4a78', '#c9708a', '#f0a35e', '#ffd37a'], 560, { len: 50, th: 4, ang: 0, op: 0.55 }),
      fog: blobs(r, { x: -60, y: 262, w: 720, h: 40 }, ['#f3c3c0', '#e9a9b6', '#f6d3c2'], 12, { size: 110, op: 0.26 }),
      towers,
      lights,
    };
  }, []);
  return (
    <Frame id="bp-evening">
      <Layer b={10}>
        <rect width="600" height="440" fill="#4a4a82" />
        <rect y="170" width="600" height="130" fill="#d98a78" opacity="0.7" />
        <rect y="230" width="600" height="70" fill="#f2aa62" opacity="0.55" />
        {P.skyBlobs}
      </Layer>
      <Layer b={2}>{P.sky}{Array.from({ length: 18 }, (_, i) => <circle key={i} cx={(i * 97) % 600} cy={10 + ((i * 53) % 110)} r="1.3" fill="#fff6dc" opacity="0.8" />)}</Layer>
      <Layer b={5}><rect y="288" width="600" height="160" fill="#2d3a62" />{P.waterBlobs}</Layer>
      <Layer b={2}>{P.water}</Layer>
      <Layer b={2}>
        {P.towers.map((t, i) => <rect key={i} x={t.x} y={288 - t.h} width={t.w} height={t.h + 4} fill="#262747" />)}
        <path d="M232 288 L252 150 L272 288Z" fill="#2b2a4e" />
        <rect x="296" y="168" width="24" height="124" rx="10" fill="#2b2a4e" />
        {P.lights}
        <g stroke="#ffd9a0" strokeLinecap="round" fill="none">
          <path d="M330 262 H600" strokeWidth="4" opacity="0.9" />
          <path d="M400 262 V200 M480 262 V200 M560 262 V210" strokeWidth="5" opacity="0.85" />
          <path d="M330 262 Q370 232 400 200 Q440 258 480 200 Q520 258 560 210 Q585 240 600 250" strokeWidth="2" opacity="0.8" />
        </g>
        {Array.from({ length: 22 }, (_, i) => <circle key={i} cx={338 + i * 12} cy="259" r="1.8" fill="#fff0c0" />)}
      </Layer>
      <Layer b={10}>{P.fog}</Layer>
      <Layer b={5}>{Array.from({ length: 14 }, (_, i) => <rect key={i} x={30 + i * 22} y={300 + (i % 4) * 14} width="10" height="2.6" rx="1.3" fill="#ffd37a" opacity="0.5" />)}</Layer>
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
