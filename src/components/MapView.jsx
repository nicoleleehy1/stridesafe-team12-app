import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
// MapLibre 6 finds its worker relative to its own file, which breaks once
// Vite bundles it, so point it at the emitted worker asset explicitly.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { categoryInfo } from '../data/categories.js';
import { bboxOf, circlePolygon } from '../lib/geo.js';

maplibregl.setWorkerUrl(workerUrl);

// OpenFreeMap: free OSM vector tiles, no API key. Restyled to the Adaptive
// Map palette (sage buildings, light streets, lime route) after load.
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

const PALETTE = {
  bg: '#e6e9e3',
  park: '#d3ddd2',
  water: '#cbd6d4',
  road: '#fafcf4',
  roadCasing: '#d4dad2',
  building: '#c3cdc4',
  route: '#dafa63',
  dark: '#20352b',
};

const empty = { type: 'FeatureCollection', features: [] };
const line = (coords) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} });

function restyle(map) {
  for (const layer of map.getStyle().layers) {
    const sl = layer['source-layer'];
    try {
      if (layer.type === 'background') map.setPaintProperty(layer.id, 'background-color', PALETTE.bg);
      else if (sl === 'water' && layer.type === 'fill') map.setPaintProperty(layer.id, 'fill-color', PALETTE.water);
      else if ((sl === 'park' || sl === 'landcover' || sl === 'landuse') && layer.type === 'fill') map.setPaintProperty(layer.id, 'fill-color', PALETTE.park);
      else if (sl === 'transportation' && layer.type === 'line') {
        map.setPaintProperty(layer.id, 'line-color', /casing/.test(layer.id) ? PALETTE.roadCasing : PALETTE.road);
      } else if (sl === 'building') map.setLayoutProperty(layer.id, 'visibility', 'none');
    } catch {
      /* some layers use expressions we don't override */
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
        'fill-extrusion-color': PALETTE.building,
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 10],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.85,
      },
    },
    firstSymbol,
  );
}

function addRouteLayers(map) {
  map.addSource('zones', { type: 'geojson', data: empty });
  map.addSource('usual', { type: 'geojson', data: empty });
  map.addSource('active', { type: 'geojson', data: empty });
  map.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.18 } });
  map.addLayer({
    id: 'zones-line', type: 'line', source: 'zones',
    paint: { 'line-color': ['get', 'color'], 'line-width': 1.5, 'line-dasharray': [2, 2] },
  });
  map.addLayer({
    id: 'usual-line', type: 'line', source: 'usual',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': PALETTE.dark, 'line-width': 4, 'line-dasharray': [1.2, 1.4], 'line-opacity': 0.85 },
  });
  map.addLayer({
    id: 'active-casing', type: 'line', source: 'active',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': PALETTE.dark, 'line-width': 9 },
  });
  map.addLayer({
    id: 'active-line', type: 'line', source: 'active',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': PALETTE.route, 'line-width': 5.5 },
  });
}

function el(className, html) {
  const d = document.createElement('div');
  d.className = className;
  if (html) d.innerHTML = html;
  return d;
}

export default function MapView({ start, end, activeCoords, usualCoords, zones, reports, user, selectedId, onSelectReport, recenterKey }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const readyRef = useRef(false);
  const markersRef = useRef({ reports: new Map(), fixed: [] , user: null });
  const onSelectRef = useRef(onSelectReport);
  onSelectRef.current = onSelectReport;

  // Create the map once.
  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [(start.coord[0] + end.coord[0]) / 2, (start.coord[1] + end.coord[1]) / 2],
      zoom: 15.4,
      pitch: 52,
      bearing: -18,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.on('load', () => {
      restyle(map);
      addRouteLayers(map);
      readyRef.current = true;
      map.fire('am-ready');
    });

    const fixed = [
      new maplibregl.Marker({ element: el('pin pin-start', `<span class="pin-dot"></span><span class="pin-label">${start.label}</span>`), anchor: 'left', offset: [-11, 0] })
        .setLngLat(start.coord).addTo(map),
      new maplibregl.Marker({ element: el('pin pin-end', `<span class="pin-dot"><svg viewBox="0 0 24 24" width="14" height="14"><rect x="6" y="4" width="12" height="13" rx="3" fill="none" stroke="#dafa63" stroke-width="2"/><path d="M8 20l2-3M16 20l-2-3M6 11h12" stroke="#dafa63" stroke-width="2"/></svg></span><span class="pin-label">${end.label}</span>`), anchor: 'left', offset: [-13, 0] })
        .setLngLat(end.coord).addTo(map),
    ];
    markersRef.current.fixed = fixed;
    if (import.meta.env.DEV) window.__amMap = map;
    return () => {
      readyRef.current = false;
      markersRef.current.reports.clear();
      markersRef.current.user = null;
      map.remove();
    };
  }, [start, end]);

  // Keep data layers in sync.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      map.getSource('active')?.setData(activeCoords?.length ? line(activeCoords) : empty);
      map.getSource('usual')?.setData(usualCoords?.length ? line(usualCoords) : empty);
      map.getSource('zones')?.setData({
        type: 'FeatureCollection',
        features: (zones || []).map((z) => ({
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: [circlePolygon([z.center.lng, z.center.lat], z.radiusM, 32)] },
          properties: { color: z.avoided ? '#e0663d' : '#e8a23a' },
        })),
      });
    };
    if (readyRef.current) apply();
    else map.once('am-ready', apply);
  }, [activeCoords, usualCoords, zones]);

  // Report markers.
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
        m = new maplibregl.Marker({ element: node, anchor: 'bottom' }).setLngLat(r.coord).addTo(map);
        existing.set(r.id, m);
      }
      const node = m.getElement();
      node.innerHTML = `<span class="report-pin-body" style="--c:${info.color}"><span>${info.icon}</span></span>`;
      node.classList.toggle('selected', r.id === selectedId);
      node.classList.toggle('stale', r.distanceM != null && r.distanceM > 150);
      node.setAttribute('aria-label', `${info.label} report`);
      node.setAttribute('role', 'button');
    }
  }, [reports, selectedId]);

  // User dot.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!user) {
      markersRef.current.user?.remove();
      markersRef.current.user = null;
      return;
    }
    if (!markersRef.current.user) {
      markersRef.current.user = new maplibregl.Marker({ element: el('user-dot') }).setLngLat(user).addTo(map);
    } else markersRef.current.user.setLngLat(user);
  }, [user]);

  // Fit to route / recenter.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const fit = () => {
      if (user && recenterKey > 0) {
        map.easeTo({ center: user, zoom: 17, duration: 700 });
        return;
      }
      const pts = [...(activeCoords || []), ...(usualCoords || []), start.coord, end.coord];
      // Frame the whole walk, then tilt into the 3D view from the drafts.
      const cam = map.cameraForBounds(bboxOf(pts), { padding: { top: 150, bottom: 230, left: 40, right: 40 }, bearing: -12 });
      if (cam) map.easeTo({ ...cam, zoom: Math.min(16.5, cam.zoom + 0.35), pitch: 50, bearing: -12, duration: 700 });
    };
    if (readyRef.current) fit();
    else map.once('am-ready', fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterKey, activeCoords && activeCoords.length, usualCoords && usualCoords.length]);

  return <div ref={containerRef} className="map" aria-label="Map" />;
}
