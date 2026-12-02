// Walk tracking: real GPS (watchPosition) or a demo walk that moves along the
// active route, so the app can be demonstrated anywhere.
import { useCallback, useEffect, useRef, useState } from 'react';
import { lineLength, pointAlong, progressAlong } from './geo.js';

const WALK_M_PER_MIN = 80;
const DEMO_SPEEDUP = 10;

export function useWalk(routeCoords, { demo }) {
  const [active, setActive] = useState(false);
  const [pos, setPos] = useState(null);
  const [gpsError, setGpsError] = useState(null);
  const demoMetersRef = useRef(0);
  const routeRef = useRef(routeCoords);

  // When the route changes mid-walk (reroute accepted), continue from the
  // closest point on the new route.
  useEffect(() => {
    routeRef.current = routeCoords;
    if (active && pos && routeCoords?.length) demoMetersRef.current = progressAlong(routeCoords, pos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeCoords]);

  useEffect(() => {
    if (!active) return undefined;
    if (demo) {
      const id = setInterval(() => {
        const coords = routeRef.current;
        if (!coords?.length) return;
        demoMetersRef.current += (1.35 * DEMO_SPEEDUP);
        const total = lineLength(coords);
        if (demoMetersRef.current >= total) {
          demoMetersRef.current = total;
          setActive(false);
        }
        setPos(pointAlong(coords, demoMetersRef.current));
      }, 1000);
      return () => clearInterval(id);
    }
    if (!navigator.geolocation) {
      setGpsError('Location is not available in this browser.');
      return undefined;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => setPos([p.coords.longitude, p.coords.latitude]),
      (err) => setGpsError(err.message),
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active, demo]);

  const start = useCallback(() => {
    demoMetersRef.current = 0;
    setGpsError(null);
    if (routeRef.current?.length) setPos(routeRef.current[0]);
    setActive(true);
  }, []);
  const stop = useCallback(() => setActive(false), []);

  let progress = 0;
  let minutesLeft = null;
  let alongM = 0;
  let remainingM = 0;
  if (routeCoords?.length) {
    const total = lineLength(routeCoords);
    alongM = pos ? Math.min(total, progressAlong(routeCoords, pos)) : 0;
    remainingM = total - alongM;
    progress = total ? alongM / total : 0;
    minutesLeft = Math.max(0, Math.ceil(remainingM / WALK_M_PER_MIN));
  }
  const arrived = progress > 0.98;
  return { active, pos, start, stop, progress, minutesLeft, alongM, remainingM, arrived, gpsError };
}
