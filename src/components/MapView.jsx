import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
// MapLibre 6 finds its worker relative to its own file, which breaks once
// Vite bundles it, so point it at the emitted worker asset explicitly.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { categoryInfo, groupOf } from '../data/categories.js';
import { groupIconMarkup } from '../data/groupIcons.js';
import { bboxOf, circlePolygon, pointAlong, lineLength } from '../lib/geo.js';
import { fmtDistance } from '../lib/format.js';

maplibregl.setWorkerUrl(workerUrl);

// OpenFreeMap: free OSM vector tiles, no API key. Restyled after load to the
// Figma "Frame 3" map: grey ground, light streets, pale extruded blocks,
// amber safer route, grey usual route.
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

const LIGHT = {
  ground: '#d4d4d4', // between merged/map #cecece and raised
  park: '#c9c9c9',
  water: '#bdbdbd',
  road: '#f0f0f0', // road
  roadCasing: '#c4c4c4',
  building: '#e9e9e9', // raised / white blocks
  flat: '#e6e6e6',
  flatEdge: '#bdbdbd',
  label: '#5b5b5b',
  halo: '#e9e9e9',
  zone: '#3d3a35',
  usual: '#9b9b9b',
};
// Night map from the Frame 3 dark screen: navy ground, slate blocks.
const DARK = {
  ground: '#0a0e13',
  park: '#0e141b',
  water: '#06090d',
  road: '#1a2230',
  roadCasing: '#0a0e13',
  building: '#263040',
  flat: '#161d28',
  flatEdge: '#263040',
  label: '#6b7686',
  halo: '#0a0e13',
  zone: '#ffb21a',
  usual: '#4a5566',
};
const ROUTE = {
  route: '#ffb21a', // merged/accent: a detour (safer route)
  routeEdge: '#b97c06',
  routeNormal: '#ffedc2', // accent-soft: the normal route, no detour
  routeNormalEdge: '#d9a43a',
  drawPrefer: '#1a1814',
  drawPreferDark: '#f3eee4',
  drawAvoid: '#d9473b',
};

const empty = { type: 'FeatureCollection', features: [] };
const line = (coords) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} });

// One-time changes to the base style: hide POIs and flat buildings, add our
// own 3D and 2D building layers.
function prepare(map) {
  for (const layer of map.getStyle().layers) {
    const sl = layer['source-layer'];
    try {
      if (sl === 'building') map.setLayoutProperty(layer.id, 'visibility', 'none');
      else if (layer.type === 'symbol' && (sl === 'poi' || sl === 'aerodrome_label' || /shield/.test(layer.id))) map.setLayoutProperty(layer.id, 'visibility', 'none');
    } catch {
      /* skip */
    }
  }
  const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  map.addLayer(
    {
      id: 'am-buildings-3d',
      type: 'fill-extrusion',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 14,
      paint: {
        'fill-extrusion-color': LIGHT.building,
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 10],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.92,
        'fill-extrusion-vertical-gradient': true,
      },
    },
    firstSymbol,
  );
  // 2D mode: flat building footprints instead of extrusions.
  map.addLayer(
    {
      id: 'am-buildings-flat',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 14,
      layout: { visibility: 'none' },
      paint: { 'fill-color': LIGHT.flat, 'fill-outline-color': LIGHT.flatEdge },
    },
    firstSymbol,
  );
}

// Colours for light or dark; safe to call again when the theme changes.
function paint(map, theme) {
  const P = theme === 'dark' ? DARK : LIGHT;
  for (const layer of map.getStyle().layers) {
    const sl = layer['source-layer'];
    try {
      if (layer.type === 'background') map.setPaintProperty(layer.id, 'background-color', P.ground);
      else if (sl === 'water' && layer.type === 'fill') map.setPaintProperty(layer.id, 'fill-color', P.water);
      else if (['park', 'landcover', 'landuse'].includes(sl) && layer.type === 'fill') map.setPaintProperty(layer.id, 'fill-color', P.park);
      else if ((sl === 'transportation' || sl === 'aeroway') && layer.type === 'line') {
        map.setPaintProperty(layer.id, 'line-color', /casing/.test(layer.id) ? P.roadCasing : P.road);
      } else if ((sl === 'transportation' || sl === 'aeroway') && layer.type === 'fill') {
        map.setPaintProperty(layer.id, 'fill-color', P.road); // piers and airport aprons
      } else if (sl === 'waterway' && layer.type === 'line') {
        map.setPaintProperty(layer.id, 'line-color', P.water);
      } else if (layer.type === 'symbol' && !layer.id.startsWith('am-')) {
        map.setPaintProperty(layer.id, 'text-color', P.label);
        map.setPaintProperty(layer.id, 'text-halo-color', P.halo);
      }
    } catch {
      /* some layers use expressions we don't override */
    }
  }
  map.setPaintProperty('am-buildings-3d', 'fill-extrusion-color', P.building);
  map.setPaintProperty('am-buildings-flat', 'fill-color', P.flat);
  map.setPaintProperty('am-buildings-flat', 'fill-outline-color', P.flatEdge);
  if (map.getLayer('usual-line')) {
    map.setPaintProperty('usual-line', 'line-color', P.usual);
    map.setPaintProperty('zones-fill', 'fill-color', P.zone);
    map.setPaintProperty('drawn-line', 'line-color', ['match', ['get', 'kind'], 'avoid', ROUTE.drawAvoid, theme === 'dark' ? ROUTE.drawPreferDark : ROUTE.drawPrefer]);
  }
}

function applyMode(map, mode) {
  const flat = mode === '2d';
  map.setLayoutProperty('am-buildings-3d', 'visibility', flat ? 'none' : 'visible');
  map.setLayoutProperty('am-buildings-flat', 'visibility', flat ? 'visible' : 'none');
}

function addRouteLayers(map) {
  map.addSource('zones', { type: 'geojson', data: empty });
  map.addSource('usual', { type: 'geojson', data: empty });
  map.addSource('active', { type: 'geojson', data: empty });
  map.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', paint: { 'fill-color': LIGHT.zone, 'fill-opacity': 0.1 } });
  map.addLayer({
    id: 'usual-line', type: 'line', source: 'usual',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': LIGHT.usual, 'line-width': 5 },
  });
  map.addLayer({
    id: 'active-edge', type: 'line', source: 'active',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ROUTE.routeEdge, 'line-width': 8 },
  });
  map.addLayer({
    id: 'active-line', type: 'line', source: 'active',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ROUTE.route, 'line-width': 6 },
  });
  // Lines the walker traces in draw mode: dark for "go this way", red for "blocked".
  map.addSource('drawn', { type: 'geojson', data: empty });
  map.addLayer({
    id: 'drawn-line', type: 'line', source: 'drawn',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['match', ['get', 'kind'], 'avoid', ROUTE.drawAvoid, ROUTE.drawPrefer],
      'line-width': 5,
      'line-dasharray': [1.5, 1.2],
      // Faded while the line is being matched to streets.
      'line-opacity': ['case', ['get', 'snapping'], 0.35, 0.9],
    },
  });
}

function setRouteTone(map, tone) {
  const normal = tone === 'normal';
  map.setPaintProperty('active-line', 'line-color', normal ? ROUTE.routeNormal : ROUTE.route);
  map.setPaintProperty('active-edge', 'line-color', normal ? ROUTE.routeNormalEdge : ROUTE.routeEdge);
}

const strokesData = (strokes) => ({
  type: 'FeatureCollection',
  features: strokes.filter((st) => st.points.length > 1).map((st) => ({
    type: 'Feature', properties: { kind: st.kind, snapping: Boolean(st.snapping) }, geometry: { type: 'LineString', coordinates: st.points },
  })),
});

function el(className, html) {
  const d = document.createElement('div');
  d.className = className;
  if (html) d.innerHTML = html;
  return d;
}

// Small glyphs for scooter and e-bike pins (same strokes as Icons.jsx).
const RIDE_SVG = {
  scooter: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 18h7M15 5h2l1.5 10.5M13 5h4"/></svg>',
  ebike: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5 9 9h7l2.5 7.5M9 9 12 16.5h3M14 6h3"/></svg>',
};
const escapeHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function rideLabel(v) {
  const what = v.kind === 'scooter' ? 'scooter' : 'e-bike';
  const range = v.rangeM != null ? `<span class="ride-range">${Math.round(v.rangeM / 1609.34)} mi of charge left</span>` : '';
  return `<span class="pin-label ride-label"><span>${escapeHtml(v.operatorName)} ${what}, ${fmtDistance(v.distanceM)} away</span>${range}`
    + `<a href="${escapeHtml(v.unlock)}" target="_blank" rel="noreferrer">Unlock in ${escapeHtml(v.operatorName)}</a></span>`;
}

function travelBearing(a, b) {
  const toR = (d) => (d * Math.PI) / 180;
  const y = Math.sin(toR(b[0] - a[0])) * Math.cos(toR(b[1]));
  const x = Math.cos(toR(a[1])) * Math.sin(toR(b[1])) - Math.sin(toR(a[1])) * Math.cos(toR(b[1])) * Math.cos(toR(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}


export default function MapView({
  start, end, activeCoords, usualCoords, routeLabel, zones, reports, labelIds, user, selectedId, onSelectReport, recenterKey, follow, onMapPick, padBottom = 430, mode = '3d',
  routeTone = 'detour', drawing = null, theme = 'light', vehicles = null,
}) {
  const pitch = mode === '2d' ? 0 : 55;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const readyRef = useRef(false);
  const markersRef = useRef({ reports: new Map(), rides: new Map(), fixed: [], user: null, routeLabel: null });
  const rideOpenRef = useRef(null);
  const onSelectRef = useRef(onSelectReport);
  onSelectRef.current = onSelectReport;
  const onPickRef = useRef(onMapPick);
  onPickRef.current = onMapPick;
  const drawRef = useRef(drawing);
  drawRef.current = drawing;

  // Create the map once.
  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [(start.coord[0] + end.coord[0]) / 2, (start.coord[1] + end.coord[1]) / 2],
      zoom: 15.4,
      pitch: modeRef.current === '2d' ? 0 : 55,
      bearing: travelBearing(start.coord, end.coord),
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.on('click', (e) => onPickRef.current?.([e.lngLat.lng, e.lngLat.lat]));
    map.on('load', () => {
      prepare(map);
      applyMode(map, modeRef.current);
      addRouteLayers(map);
      paint(map, themeRef.current);
      readyRef.current = true;
      map.fire('am-ready');
    });

    markersRef.current.fixed = [
      new maplibregl.Marker({ element: el('pin-start', '<span class="head"></span><span class="stick"></span>'), anchor: 'bottom' })
        .setLngLat(start.coord).addTo(map),
      new maplibregl.Marker({ element: el('pin-end') }).setLngLat(end.coord).addTo(map),
    ];
    if (import.meta.env.DEV) window.__amMap = map;
    return () => {
      readyRef.current = false;
      markersRef.current.reports.clear();
      markersRef.current.rides.clear();
      markersRef.current.user = null;
      markersRef.current.routeLabel = null;
      map.remove();
    };
    // Created once; start/end changes move the pins below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start / destination pins follow a new destination.
  useEffect(() => {
    const [startPin, endPin] = markersRef.current.fixed;
    startPin?.setLngLat(start.coord);
    if (endPin) {
      endPin.setLngLat(end.coord);
      endPin.getElement().style.visibility = end.hidden ? 'hidden' : 'visible';
    }
  }, [start, end]);

  // Normal route in light yellow; a detour (safer route) in amber.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const go = () => setRouteTone(map, routeTone);
    if (readyRef.current) go();
    else map.once('am-ready', go);
  }, [routeTone]);

  // Draw mode: one finger (or the mouse) traces a line instead of panning.
  const drawingOn = Boolean(drawing);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    containerRef.current?.classList.toggle('drawing', drawingOn);
    if (!drawingOn) {
      map.dragPan.enable();
      map.touchZoomRotate.enable();
      map.getSource('drawn')?.setData(empty);
      return undefined;
    }
    map.dragPan.disable();
    map.touchZoomRotate.disable();
    let current = null;
    const show = () => {
      const d = drawRef.current;
      if (!d) return;
      map.getSource('drawn')?.setData(strokesData(current ? [...d.strokes, current] : d.strokes));
    };
    const begin = (e) => {
      if (e.points && e.points.length > 1) return;
      e.preventDefault();
      current = { kind: drawRef.current?.kind || 'prefer', points: [[e.lngLat.lng, e.lngLat.lat]] };
      show();
    };
    const move = (e) => {
      if (!current) return;
      const p = [e.lngLat.lng, e.lngLat.lat];
      const last = current.points.at(-1);
      // Skip points closer than ~4 m to keep strokes light.
      if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 0.00004) return;
      current.points.push(p);
      show();
    };
    const end = () => {
      if (!current) return;
      const done = current;
      current = null;
      if (done.points.length > 1) drawRef.current?.onStroke(done);
      else show();
    };
    map.on('mousedown', begin);
    map.on('touchstart', begin);
    map.on('mousemove', move);
    map.on('touchmove', move);
    map.on('mouseup', end);
    map.on('touchend', end);
    return () => {
      map.off('mousedown', begin);
      map.off('touchstart', begin);
      map.off('mousemove', move);
      map.off('touchmove', move);
      map.off('mouseup', end);
      map.off('touchend', end);
    };
  }, [drawingOn]);

  // Redraw finished strokes when they change (undo, clear, new stroke).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !drawing) return;
    const go = () => map.getSource('drawn')?.setData(strokesData(drawing.strokes));
    if (readyRef.current) go();
    else map.once('am-ready', go);
  }, [drawing]);

  // Crosshair while choosing a destination on the map.
  useEffect(() => {
    containerRef.current?.classList.toggle('picking', Boolean(onMapPick));
  }, [onMapPick]);

  // Route + zone layers and the "Safer route" label.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      map.getSource('active')?.setData(activeCoords?.length ? line(activeCoords) : empty);
      map.getSource('usual')?.setData(usualCoords?.length ? line(usualCoords) : empty);
      map.getSource('zones')?.setData({
        type: 'FeatureCollection',
        features: (zones || []).filter((z) => z.avoided).map((z) => ({
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: [circlePolygon([z.center.lng, z.center.lat], z.radiusM, 32)] },
          properties: {},
        })),
      });
      markersRef.current.routeLabel?.remove();
      markersRef.current.routeLabel = null;
      if (routeLabel && activeCoords?.length > 1) {
        const at = pointAlong(activeCoords, lineLength(activeCoords) * 0.55);
        markersRef.current.routeLabel = new maplibregl.Marker({ element: el('route-label', routeLabel), anchor: 'right', offset: [-10, 0] })
          .setLngLat(at).addTo(map);
      }
    };
    if (readyRef.current) apply();
    else map.once('am-ready', apply);
  }, [activeCoords, usualCoords, zones, routeLabel]);

  // Report markers ("Reported danger" style).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const existing = markersRef.current.reports;
    const ids = new Set(reports.map((r) => r.id));
    for (const [id, m] of existing) {
      if (!ids.has(id)) {
        m.remove();
        existing.delete(id);
      }
    }
    for (const r of reports) {
      const info = categoryInfo(r.category);
      let m = existing.get(r.id);
      if (!m) {
        const node = el('report-pin');
        node.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectRef.current?.(r.id);
        });
        m = new maplibregl.Marker({ element: node }).setLngLat(r.coord).addTo(map);
        existing.set(r.id, m);
      }
      const node = m.getElement();
      const showLabel = labelIds?.has(r.id) || r.id === selectedId;
      node.innerHTML = `${showLabel ? `<span class="pin-label">${r.id === selectedId ? info.label : 'Reported danger'}</span>` : ''}<span class="report-dot">${groupIconMarkup(groupOf(r.category))}</span>`;
      node.classList.toggle('selected', r.id === selectedId);
      node.classList.toggle('urgent', r.severity >= 3);
      node.classList.toggle('official', Boolean(r.official));
      node.classList.toggle('far', r.distanceM != null && r.distanceM > 150);
      node.setAttribute('aria-label', `${info.label} ${r.official ? 'city data' : 'report'}`);
      node.setAttribute('role', 'button');
    }
  }, [reports, selectedId, labelIds]);

  // Shared scooters and e-bikes near the walker. Tap a pin for its operator,
  // distance and charge, and a link to unlock it in the operator's app.
  const showingRides = Boolean(vehicles);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const existing = markersRef.current.rides;
    const list = vehicles || [];
    const ids = new Set(list.map((v) => v.id));
    for (const [id, m] of existing) {
      if (!ids.has(id)) {
        m.remove();
        existing.delete(id);
      }
    }
    for (const v of list) {
      let m = existing.get(v.id);
      if (!m) {
        const node = el('ride-pin');
        node.setAttribute('role', 'button');
        node.addEventListener('click', (e) => {
          e.stopPropagation();
          if (e.target.closest('a')) return; // the unlock link opens on its own
          const open = rideOpenRef.current === v.id ? null : v.id;
          rideOpenRef.current = open;
          for (const [id, other] of markersRef.current.rides) {
            const n = other.getElement();
            n.classList.toggle('selected', id === open);
            n.querySelector('.ride-label')?.toggleAttribute('hidden', id !== open);
          }
        });
        m = new maplibregl.Marker({ element: node }).setLngLat(v.coord).addTo(map);
        existing.set(v.id, m);
      } else {
        m.setLngLat(v.coord);
      }
      const node = m.getElement();
      const open = rideOpenRef.current === v.id;
      node.innerHTML = `${rideLabel(v)}<span class="ride-dot">${RIDE_SVG[v.kind] || RIDE_SVG.ebike}</span>`;
      node.querySelector('.ride-label').toggleAttribute('hidden', !open);
      node.classList.toggle('selected', open);
      node.setAttribute('aria-label', `${v.operatorName} ${v.kind === 'scooter' ? 'scooter' : 'e-bike'}, ${fmtDistance(v.distanceM)} away`);
    }
  }, [vehicles]);

  // When the pins first appear, frame the walker and the nearest few.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !showingRides) {
      rideOpenRef.current = null;
      return;
    }
    const near = (vehicles || []).slice(0, 8).map((v) => v.coord);
    if (!near.length) return;
    const here = user || start.coord;
    const go = () => {
      const cam = map.cameraForBounds(bboxOf([here, ...near]), { padding: { top: 140, bottom: 200, left: 70, right: 70 }, bearing: map.getBearing() });
      if (cam) map.easeTo({ ...cam, zoom: Math.min(17.5, cam.zoom), pitch: Math.min(pitch, 40), duration: 700 });
    };
    if (readyRef.current) go();
    else map.once('am-ready', go);
    // Only when the pins are turned on or the first ones arrive, not on every refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showingRides, Boolean(vehicles?.length)]);

  // User dot, followed by the camera while walking.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!user) {
      markersRef.current.user?.remove();
      markersRef.current.user = null;
      return;
    }
    if (!markersRef.current.user) markersRef.current.user = new maplibregl.Marker({ element: el('user-dot') }).setLngLat(user).addTo(map);
    else markersRef.current.user.setLngLat(user);
    if (follow && readyRef.current) map.easeTo({ center: user, duration: 900, padding: { top: 120, bottom: 260, left: 0, right: 0 } });
  }, [user, follow]);

  // Frame the walk / recenter.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const fit = () => {
      if (user && (recenterKey > 0 || follow)) {
        map.easeTo({ center: user, zoom: 17, pitch, bearing: travelBearing(start.coord, end.coord), duration: 700, padding: { top: 120, bottom: 260, left: 0, right: 0 } });
        return;
      }
      // Turn the map so the walk runs bottom -> top (direction of travel),
      // which fits a tall phone screen much better than north-up.
      const bearing = travelBearing(start.coord, end.coord);
      const pts = [...(activeCoords || []), ...(usualCoords || []), start.coord, end.coord];
      const cam = map.cameraForBounds(bboxOf(pts), { padding: { top: 90, bottom: padBottom, left: 90, right: 80 }, bearing });
      if (cam) map.easeTo({ ...cam, zoom: Math.min(17, cam.zoom + (pitch ? 0.9 : 0.3)), pitch, bearing, duration: 700 });
    };
    if (readyRef.current) fit();
    else map.once('am-ready', fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterKey, follow, mode, activeCoords && activeCoords.length, usualCoords && usualCoords.length, start, end, padBottom]);

  // Light or dark map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (readyRef.current) paint(map, theme);
  }, [theme]);

  // Switch between the 3D and 2D map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const go = () => {
      applyMode(map, mode);
      map.setMaxPitch(mode === '2d' ? 0 : 70);
    };
    if (readyRef.current) go();
    else map.once('am-ready', go);
  }, [mode]);

  return <div ref={containerRef} className="map" aria-label="Map" />;
}
