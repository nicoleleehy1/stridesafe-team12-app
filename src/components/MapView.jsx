import { useEffect, useRef, useState } from 'react';
import { OPERATOR_LOGOS } from './OperatorLogo.jsx';
import * as maplibregl from 'maplibre-gl';
// MapLibre 6 finds its worker relative to its own file, which breaks once
// Vite bundles it, so point it at the emitted worker asset explicitly.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { categoryInfo, groupOf } from '../data/categories.js';
import { groupIconMarkup } from '../data/groupIcons.js';
import { bboxOf, circlePolygon, pointAlong, lineLength } from '../lib/geo.js';
import { fmtDistance } from '../lib/format.js';

maplibregl.setWorkerUrl(workerUrl);
const SF_CENTER = [-122.4394, 37.7649];

// Base maps. Standard uses OpenFreeMap (free OSM vector tiles, no key) in its
// "liberty" style, which is close to Google Maps; night uses its "dark" style.
// If VITE_MAPTILER_KEY is set, MapTiler's Streets / Hybrid styles are used
// instead (nicer labels and real satellite imagery with place names).
// Satellite without a key falls back to Esri World Imagery tiles.
const MT_KEY = import.meta.env.VITE_MAPTILER_KEY;
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const SATELLITE_FALLBACK = {
  version: 8,
  sources: {
    imagery: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`], attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
    roads: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: [`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`] },
    labels: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: [`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`] },
  },
  layers: [
    { id: 'imagery', type: 'raster', source: 'imagery' },
    { id: 'roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.8 } },
    { id: 'labels', type: 'raster', source: 'labels' },
  ],
};
export function styleFor(basemap, theme) {
  if (basemap === 'satellite') return MT_KEY ? `https://api.maptiler.com/maps/hybrid/style.json?key=${MT_KEY}` : SATELLITE_FALLBACK;
  if (MT_KEY) return `https://api.maptiler.com/maps/${theme === 'dark' ? 'streets-v2-dark' : 'streets-v2'}/style.json?key=${MT_KEY}`;
  return `https://tiles.openfreemap.org/styles/${theme === 'dark' ? 'dark' : 'liberty'}`;
}

const ROUTE = {
  route: '#ffb21a', // a detour (safer route): sodium amber
  routeEdge: '#ffffff',
  routeNormal: '#6b7a8c', // the normal route: slate
  routeNormalEdge: '#ffffff',
  drawPrefer: '#1a1814',
  drawPreferDark: '#f3eee4',
  drawAvoid: '#d9473b',
};

const empty = { type: 'FeatureCollection', features: [] };
const line = (coords) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} });

// The base style is used as it comes (it already has places, transit and 3D
// buildings). Only our own route layers are coloured here.
function paint(map, theme) {
  const dark = theme === 'dark';
  if (!map.getLayer('usual-line')) return;
  map.setPaintProperty('usual-line', 'line-color', dark ? '#8a94a3' : '#8e9aa6');
  map.setPaintProperty('zones-fill', 'fill-color', dark ? '#ffb21a' : '#3d3a35');
  map.setPaintProperty('drawn-line', 'line-color', ['match', ['get', 'kind'], 'avoid', ROUTE.drawAvoid, dark ? ROUTE.drawPreferDark : ROUTE.drawPrefer]);
}

// 2D flattens the base map's 3D buildings.
function applyMode(map, mode) {
  const flat = mode === '2d';
  for (const l of map.getStyle().layers || []) {
    if (l.type === 'fill-extrusion') map.setLayoutProperty(l.id, 'visibility', flat ? 'none' : 'visible');
  }
}

function addRouteLayers(map) {
  map.addSource('zones', { type: 'geojson', data: empty });
  map.addSource('usual', { type: 'geojson', data: empty });
  map.addSource('active', { type: 'geojson', data: empty });
  map.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', paint: { 'fill-color': '#3d3a35', 'fill-opacity': 0.1 } });
  map.addLayer({
    id: 'usual-line', type: 'line', source: 'usual',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#8e9aa6', 'line-width': 6 },
  });
  map.addLayer({
    id: 'active-edge', type: 'line', source: 'active',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ROUTE.routeEdge, 'line-width': 10 },
  });
  map.addLayer({
    id: 'active-line', type: 'line', source: 'active',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ROUTE.route, 'line-width': 7 },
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
  start, end, activeCoords, usualCoords, routeLabel, zones, reports, labelIds, user, selectedId, onSelectReport, recenterKey, follow, hold = false, onMapPick, padBottom = 430, mode = '3d',
  routeTone = 'detour', drawing = null, theme = 'light', vehicles = null,
  basemap = 'standard', explore = false, view = null, onView = null, pois = null, onPoi = null, pin = null,
}) {
  const [styleKey, setStyleKey] = useState(0);
  const onViewRef = useRef(onView);
  onViewRef.current = onView;
  const onPoiRef = useRef(onPoi);
  onPoiRef.current = onPoi;
  const styleId = `${basemap}|${theme}`;
  const styleIdRef = useRef(styleId);
  const exploreRef = useRef(explore);
  exploreRef.current = explore;
  const pitch = mode === '2d' ? 0 : 55;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const readyRef = useRef(false);
  const markersRef = useRef({ reports: new Map(), rides: new Map(), pois: new Map(), pin: null, fixed: [], user: null, routeLabel: null });
  const rideOpenRef = useRef(null);
  const onSelectRef = useRef(onSelectReport);
  onSelectRef.current = onSelectReport;
  const onPickRef = useRef(onMapPick);
  onPickRef.current = onMapPick;
  const drawRef = useRef(drawing);
  drawRef.current = drawing;
  // `hold`: leave the camera where the walker put it (drawing, and looking at what they drew).
  const holdRef = useRef(hold);
  holdRef.current = hold;
  const recenterRef = useRef(recenterKey);

  // Create the map once.
  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: styleFor(basemap, themeRef.current),
      center: exploreRef.current ? (view?.center || SF_CENTER) : [(start.coord[0] + end.coord[0]) / 2, (start.coord[1] + end.coord[1]) / 2],
      zoom: exploreRef.current ? (view?.zoom || 11.6) : 15.4,
      pitch: exploreRef.current || modeRef.current === '2d' ? 0 : 55,
      bearing: exploreRef.current ? 0 : travelBearing(start.coord, end.coord),
      attributionControl: { compact: true },
      canvasContextAttributes: { antialias: true },
    });
    mapRef.current = map;
    map.on('click', (e) => onPickRef.current?.([e.lngLat.lng, e.lngLat.lat]));
    // Fires for the first style and again whenever the base map is swapped.
    map.on('style.load', () => {
      applyMode(map, modeRef.current);
      addRouteLayers(map);
      paint(map, themeRef.current);
      readyRef.current = true;
      map.fire('am-ready');
      setStyleKey((k) => k + 1);
    });
    map.on('moveend', () => {
      if (!exploreRef.current) return; // only the explore map reports its view (walk framing re-renders would loop)
      const c = map.getCenter();
      onViewRef.current?.({ center: [c.lng, c.lat], zoom: map.getZoom(), bounds: map.getBounds().toArray() });
    });

    markersRef.current.fixed = [
      new maplibregl.Marker({ element: el('pin-start', '<span class="head"></span><span class="stick"></span>'), anchor: 'bottom' })
        .setLngLat(start.coord).addTo(map),
      new maplibregl.Marker({ element: el('pin-end', '<svg viewBox="0 0 24 34" width="30" height="42"><path d="M12 1C5.9 1 1 5.9 1 11.9 1 20 12 33 12 33s11-13 11-21.1C23 5.9 18.1 1 12 1z" fill="#f3ae3d" stroke="#19212c" stroke-width="2"/><circle cx="12" cy="11.8" r="4.3" fill="#19212c"/></svg>'), anchor: 'bottom' }).setLngLat(end.coord).addTo(map),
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
    // No static start marker: the live user dot shows where the walker is.
    if (startPin) startPin.getElement().style.display = 'none';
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
  }, [drawing, styleKey]);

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
  }, [activeCoords, usualCoords, zones, routeLabel, styleKey]);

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
      const logo = OPERATOR_LOGOS[v.operator];
      node.innerHTML = `${rideLabel(v)}` + (logo
        ? `<span class="ride-dot logo"><img src="${logo}" alt="" height="14" /></span>`
        : `<span class="ride-dot">${RIDE_SVG[v.kind] || RIDE_SVG.ebike}</span>`);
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
    if (follow && readyRef.current && !holdRef.current) map.easeTo({ center: user, duration: 900, padding: { top: 120, bottom: 260, left: 0, right: 0 } });
  }, [user, follow]);

  // Frame the walk / recenter.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // A recenter tap counts once. It used to stay "on", so every later change zoomed back to the walker.
    const asked = recenterKey !== recenterRef.current;
    recenterRef.current = recenterKey;
    const fit = () => {
      if (exploreRef.current) {
        // Explore is free-roaming: the camera only moves when asked (locate, or `view` below).
        if (user && asked) map.easeTo({ center: user, zoom: 15.6, pitch: 0, bearing: 0, duration: 700 });
        return;
      }
      if (holdRef.current && !asked) return;
      if (user && (asked || follow)) {
        map.easeTo({ center: user, zoom: 17, pitch, bearing: travelBearing(start.coord, end.coord), duration: 700, padding: { top: 120, bottom: 260, left: 0, right: 0 } });
        return;
      }
      // Turn the map so the walk runs bottom -> top (direction of travel),
      // which fits a tall phone screen much better than north-up.
      const bearing = travelBearing(start.coord, end.coord);
      const pts = [...(activeCoords || []), ...(usualCoords || []), start.coord, end.coord];
      const opts = { padding: { top: 90, bottom: padBottom, left: 90, right: 80 }, bearing };
      const bb = bboxOf(pts);
      let cam = map.cameraForBounds(bb, opts);
      let bump = pitch ? 0.9 : 0.3;
      if (!cam || cam.zoom < 14) {
        // A long route (a scooter ride, a transit leg): on a tilted, turned map cameraForBounds over-pads and zooms far out,
        // so work the zoom out ourselves from the route's size once it is turned to the bearing.
        const [[w, s0], [e, n]] = bb;
        const R = 6378137, rad = Math.PI / 180;
        const pt = (lng, lat) => [R * lng * rad, R * Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2))];
        const th = bearing * rad;
        const xs = [], ys = [];
        for (const [lng, lat] of [[w, s0], [w, n], [e, s0], [e, n]]) {
          const [x, y] = pt(lng, lat);
          xs.push(x * Math.cos(th) - y * Math.sin(th));
          ys.push(x * Math.sin(th) + y * Math.cos(th));
        }
        const spanM = Math.max(1, Math.max(...xs) - Math.min(...xs));
        const spanH = Math.max(1, Math.max(...ys) - Math.min(...ys));
        const box = map.getContainer();
        const availW = Math.max(60, box.clientWidth - opts.padding.left - opts.padding.right);
        const availH = Math.max(60, box.clientHeight - opts.padding.top - opts.padding.bottom);
        const mPerPx = Math.max(spanM / availW, spanH / availH);
        const lat = (s0 + n) / 2;
        const z = Math.log2((2 * Math.PI * R * Math.cos(lat * rad)) / (512 * mPerPx));
        cam = { center: [(w + e) / 2, lat], zoom: z, padding: opts.padding };
        bump = 0;
      }
      map.easeTo({ ...cam, zoom: Math.min(17, cam.zoom + bump), pitch, bearing, duration: 700, padding: opts.padding });
    };
    if (readyRef.current) fit();
    else map.once('am-ready', fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterKey, follow, mode, explore, activeCoords && activeCoords.length, usualCoords && usualCoords.length, String(start?.coord), String(end?.coord), padBottom, hold]);

  // Swap the base map (standard / satellite / night). Our layers are re-added on style.load.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleIdRef.current === styleId) return;
    styleIdRef.current = styleId;
    readyRef.current = false;
    map.setStyle(styleFor(basemap, theme));
  }, [styleId]);

  // Imperative moves: fly to a place or a box (search result, "See all trending", Ask Maps).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !view?.key) return;
    const go = () => {
      const pad = { top: 150, bottom: view.padBottom ?? 300, left: 40, right: 40 };
      if (view.bounds) map.fitBounds(view.bounds, { padding: pad, duration: 800, maxZoom: view.zoom || 16, pitch: 0, bearing: 0 });
      else map.flyTo({ center: view.center, zoom: view.zoom || 15, pitch: 0, bearing: 0, duration: 900, padding: { ...pad, top: 0, bottom: view.padBottom ?? 0 } });
    };
    if (readyRef.current) go();
    else map.once('am-ready', go);
  }, [view?.key]);

  // Place pins: transit stops, trending places with their rating, a chosen search result.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const existing = markersRef.current.pois;
    const list = pois || [];
    const ids = new Set(list.map((p) => p.id));
    for (const [id, m] of existing) if (!ids.has(id)) { m.remove(); existing.delete(id); }
    for (const p of list) {
      let m = existing.get(p.id);
      if (!m) {
        const node = el('poi-pin');
        node.setAttribute('role', 'button');
        node.addEventListener('click', (e) => { e.stopPropagation(); onPoiRef.current?.(p.id); });
        // Labels are absolutely positioned, so the 34px badge alone is the marker:
        // stops sit centered on their real coordinate, rated places point from the bottom.
        m = new maplibregl.Marker({ element: node, anchor: p.rating != null ? 'bottom' : 'center' }).setLngLat(p.coord).addTo(map);
        existing.set(p.id, m);
      } else m.setLngLat(p.coord);
      const node = m.getElement();
      node.className = `poi-pin ${p.tone || ''} ${p.rating != null ? 'rated' : ''}`;
      node.innerHTML = `<span class="poi-badge">${p.icon || ''}</span>${p.rating != null ? `<span class="poi-rating">${p.rating.toFixed(1)}</span>` : ''}${p.label ? `<span class="poi-label">${p.label}</span>` : ''}`;
      node.setAttribute('aria-label', p.name || 'Place');
    }
  }, [pois]);

  // The red pin for the place that was searched for.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!pin) {
      markersRef.current.pin?.remove();
      markersRef.current.pin = null;
      return;
    }
    if (!markersRef.current.pin) markersRef.current.pin = new maplibregl.Marker({ element: el('search-pin', '<svg viewBox="0 0 24 34" width="30" height="42"><path d="M12 0C5.4 0 0 5.2 0 11.7 0 20.4 12 34 12 34s12-13.6 12-22.3C24 5.2 18.6 0 12 0z" fill="#d93025"/><circle cx="12" cy="11.5" r="4.6" fill="#a50e0e"/></svg>'), anchor: 'bottom' }).setLngLat(pin.coord).addTo(map);
    else markersRef.current.pin.setLngLat(pin.coord);
  }, [pin]);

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
  }, [mode, styleKey]);

  return <div ref={containerRef} className="map" aria-label="Map" />;
}
