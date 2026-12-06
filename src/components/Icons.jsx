// Stroke icons matching the Adaptive Map icon sheet (24 × 24, 1.8 stroke).
import { GROUP_ICON_SVG } from '../data/groupIcons.js';
const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };

export const IconClipboard = (p) => (
  <svg {...base} {...p}><rect x="5" y="4" width="14" height="17" rx="2.5" /><path d="M9 4.5V3h6v1.5M9 10h6M9 14h6M9 18h3" /></svg>
);
export const IconGear = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
);
export const IconMic = (p) => (
  <svg {...base} {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
);
export const IconLocate = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="2" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
);
export const IconRoute = (p) => (
  <svg {...base} {...p}><circle cx="17" cy="5" r="2" /><circle cx="7" cy="19" r="2" /><path d="M15 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H9" /></svg>
);
export const IconAlert = (p) => (
  <svg {...base} {...p}><path d="M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg>
);
export const IconPin = (p) => (
  <svg {...base} {...p}><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
);
export const IconMap = (p) => (
  <svg {...base} {...p}><path d="M9 4 3 6.5v13.5L9 17.5l6 2.5 6-2.5V4l-6 2.5L9 4zM9 4v13.5M15 6.5V20" /></svg>
);
export const IconReport = (p) => (
  <svg {...base} {...p}><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M12 8v8M8 12h8" /></svg>
);
export const IconActivity = (p) => (
  <svg {...base} {...p}><rect x="4" y="4" width="16" height="6.5" rx="3.25" /><rect x="4" y="13.5" width="16" height="6.5" rx="3.25" /><path d="M8 7.25h.01M8 16.75h.01" /></svg>
);
export const IconCamera = (p) => (
  <svg {...base} {...p}><path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" /></svg>
);
export const IconEdit = (p) => (
  <svg {...base} {...p}><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>
);
export const IconClose = (p) => (
  <svg {...base} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconSpark = (p) => (
  <svg {...base} width={14} height={14} {...p}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /></svg>
);
export const IconProfile = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="10" r="3" /><path d="M6.5 18.5a6.5 6.5 0 0 1 11 0" /></svg>
);
export const IconMain = (p) => (
  <svg {...base} {...p}><circle cx="11" cy="11" r="7" /><path d="M16 16l5 5M11 7.6l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z" /></svg>
);
export const IconWarnSolid = (p) => (
  <svg width={14} height={14} viewBox="0 0 24 24" aria-hidden {...p}><path d="M12 3 2 20h20L12 3z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" /><path d="M12 10v4.5M12 17.2v.3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
);
export function IconTurn({ turn = 'straight', size = 34 }) {
  const paths = {
    right: 'M7 26V14a4 4 0 0 1 4-4h12M18 5l5 5-5 5',
    left: 'M27 26V14a4 4 0 0 0-4-4H11M16 5l-5 5 5 5',
    straight: 'M17 28V6M11 12l6-6 6 6',
    arrive: 'M17 30s-8-7-8-13a8 8 0 0 1 16 0c0 6-8 13-8 13zM17 14v.01',
  };
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={paths[turn] || paths.straight} />
    </svg>
  );
}

// Icon for an alert group (categories.js GROUPS).
export function GroupIcon({ group, size = 22, strokeWidth = 1.8 }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden
      dangerouslySetInnerHTML={{ __html: GROUP_ICON_SVG[group] || GROUP_ICON_SVG.other }}
    />
  );
}
export const IconExternal = (p) => (
  <svg {...base} width={18} height={18} {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
);
export const IconDraw = (p) => (
  <svg {...base} {...p}><path d="M4 18c2.5-4 5-5 7-3s4.5 1 6-2 2-6 3-7" /><circle cx="4" cy="18" r="1.6" /><circle cx="20" cy="6" r="1.6" /></svg>
);
export const IconUndo = (p) => (
  <svg {...base} {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
);
export const IconBrief = (p) => (
  <svg {...base} {...p}><rect x="4" y="3.5" width="16" height="17" rx="3" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>
);
export const IconTrain = (p) => (
  <svg {...base} {...p}><rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 11h14M9 21l1.5-4M15 21l-1.5-4" /><circle cx="9" cy="14" r=".6" /><circle cx="15" cy="14" r=".6" /></svg>
);
export const IconBus = (p) => (
  <svg {...base} {...p}><rect x="4" y="3.5" width="16" height="14" rx="2.5" /><path d="M4 10h16M7 17.5V20M17 17.5V20" /><circle cx="8" cy="14" r=".6" /><circle cx="16" cy="14" r=".6" /></svg>
);
export const IconScooter = (p) => (
  <svg {...base} {...p}><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8.5 18h7M15 5h2l1.5 10.5M13 5h4" /></svg>
);
export const IconBack = (p) => (
  <svg {...base} {...p}><path d="M15 18 9 12l6-6" /></svg>
);
export const IconChevron = (p) => (
  <svg {...base} {...p}><path d="m9 18 6-6-6-6" /></svg>
);
export const IconClock = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
);
export const IconSearch = (p) => (
  <svg {...base} {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
);
export const IconWalk = (p) => (
  <svg {...base} {...p}><circle cx="13" cy="4.5" r="1.8" /><path d="M10.5 21l2-6-2.5-2.5 1-5 4 3.5 3 1M10 7.5 6.5 10 6 13.5M12.5 15l2.5 6" /></svg>
);
export const IconHome = (p) => (
  <svg {...base} {...p}><path d="M4 11 12 4l8 7v8.5a1 1 0 0 1-1 1h-4.5V15h-5v5.5H5a1 1 0 0 1-1-1z" /></svg>
);
export const IconSun = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg>
);
export const IconCube = (p) => (
  <svg {...base} {...p}><path d="M12 3 4 7.5v9L12 21l8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" /></svg>
);
export const IconList = (p) => (
  <svg {...base} {...p}><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></svg>
);
export const IconSpeaker = (p) => (
  <svg {...base} {...p}><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></svg>
);
export const IconTrash = (p) => (
  <svg {...base} {...p}><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" /></svg>
);
export const IconDollar = (p) => (
  <svg {...base} {...p}><path d="M12 3v18M16 7.5c-.8-1.2-2.2-1.8-4-1.8-2.3 0-3.8 1.1-3.8 2.8 0 4 8 2 8 6.2 0 1.8-1.7 3-4.2 3-1.9 0-3.4-.7-4.2-2" /></svg>
);
export const IconWarnCircle = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 8v4.5M12 15.8v.2" /></svg>
);
