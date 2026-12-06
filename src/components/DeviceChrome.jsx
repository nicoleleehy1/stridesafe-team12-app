// The fake iPhone hardware (Dynamic Island, status bar, home indicator). It only
// shows in a desktop browser, where the app sits inside a phone frame. On a real
// phone it is hidden and the real status bar and safe areas are used.
import { useEffect, useState } from 'react';

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  const h = now.getHours() % 12 || 12;
  return `${h}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function DeviceChrome() {
  const time = useClock();
  return (
    <div className="device-chrome" aria-hidden>
      <div className="status-bar">
        <span className="status-time">{time}</span>
        <span className="status-icons">
          <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor">
            <rect x="0" y="8" width="3" height="4" rx="1" />
            <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
            <rect x="10" y="3" width="3" height="9" rx="1" />
            <rect x="15" y="0" width="3" height="12" rx="1" />
          </svg>
          <svg width="17" height="12" viewBox="0 0 17 12" fill="currentColor">
            <path d="M8.5 2.4c2.3 0 4.4.9 6 2.4l1-1.1A10.4 10.4 0 0 0 8.5.9C5.8.9 3.3 1.9 1.5 3.7l1 1.1a8.6 8.6 0 0 1 6-2.4Z" />
            <path d="M8.5 6c1.3 0 2.5.5 3.4 1.3l1-1.1A7.1 7.1 0 0 0 8.5 4.5c-1.8 0-3.5.7-4.8 1.8l1 1.1c.9-.8 2.1-1.4 3.8-1.4Z" />
            <path d="M8.5 9.1c.6 0 1.1.2 1.5.6L8.5 11.4 7 9.7c.4-.4.9-.6 1.5-.6Z" />
          </svg>
          <svg width="27" height="13" viewBox="0 0 27 13" fill="none">
            <rect x=".5" y=".5" width="22" height="12" rx="3.6" stroke="currentColor" opacity=".4" />
            <rect x="2" y="2" width="19" height="9" rx="2.2" fill="currentColor" />
            <path d="M24 4.4v4.2c.8-.3 1.5-1.1 1.5-2.1s-.7-1.8-1.5-2.1Z" fill="currentColor" opacity=".45" />
          </svg>
        </span>
      </div>
      <div className="dynamic-island"><i /></div>
      <div className="home-indicator" />
    </div>
  );
}
