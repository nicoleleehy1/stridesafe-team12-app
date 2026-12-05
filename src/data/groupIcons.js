// Stroke icons (24 × 24) for the alert groups in categories.js. Kept as SVG
// markup so the React components and the MapLibre pin elements share them.
export const GROUP_ICON_SVG = {
  // Siren
  emergency: '<path d="M7 17v-5a5 5 0 0 1 10 0v5"/><rect x="5" y="17" width="14" height="4" rx="1"/><path d="M12 2.5v2M4.5 6l1.4 1.4M19.5 6l-1.4 1.4"/>',
  // Megaphone
  disturbance: '<path d="M3.5 10v4a1 1 0 0 0 1 1H7l6 4V5L7 9H4.5a1 1 0 0 0-1 1z"/><path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
  // Light bulb
  lighting: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3z"/>',
  // Traffic cone
  streetwork: '<path d="M10.5 3h3l5 16h-13z"/><path d="M8.6 10h6.8M7.1 15h9.8M3 19.5h18"/>',
  // Warning triangle
  hazard: '<path d="M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  // Map pin
  other: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
};

export function groupIconMarkup(group, size = 14, strokeWidth = 2.2) {
  const inner = GROUP_ICON_SVG[group] || GROUP_ICON_SVG.other;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
