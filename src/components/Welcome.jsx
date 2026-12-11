// Figma "San Francisco · Evening welcome" / "Morning welcome": the first
// screen of a session. Night shows the Golden Gate under a street light,
// day shows it under the sun. Typing a place goes straight into search.
import { useState } from 'react';
import bridgeDay from '../assets/welcome/bridge-day.svg';
import bridgeNight from '../assets/welcome/bridge-night.svg';
import wordmark from '../assets/stridesafe-wordmark.png';
import wordmarkNavy from '../assets/stridesafe-wordmark-navy.png';
import lamp from '../assets/welcome/lamp.svg';
import sun from '../assets/welcome/sun.svg';
import { Btn } from './Chrome.jsx';
import { IconPin } from './Icons.jsx';

function greeting(d) {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'Good morning.';
  if (h >= 12 && h < 17) return 'Good afternoon.';
  return 'Good evening.';
}

export function Welcome({ dark, onFind, onSkip }) {
  const [q, setQ] = useState('');
  const now = new Date();
  const clock = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }).replace(' ', '');
  return (
    <section className="welcome" aria-label="Welcome">
      <div className="welcome-art" aria-hidden>
        {dark ? (
          <>
            <img className="welcome-bridge" src={bridgeNight} alt="" />
            <img className="welcome-lamp" src={lamp} alt="" />
          </>
        ) : (
          <>
            <img className="welcome-sun" src={sun} alt="" />
            <img className="welcome-bridge" src={bridgeDay} alt="" />
          </>
        )}
      </div>
      <form className="welcome-inner" onSubmit={(e) => { e.preventDefault(); onFind(q.trim()); }}>
        <img className="welcome-logo" src={dark ? wordmark : wordmarkNavy} alt="StrideSafe" />
        <p className="welcome-city">{clock} PST, San Francisco</p>
        <p className="welcome-greet">{greeting(now)}</p>
        <h1>{dark ? 'Where would you like to go?' : 'Where are we off to today?'}</h1>
        <label className="welcome-field">
          <IconPin width={22} height={22} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Enter a destination" aria-label="Destination" enterKeyHint="go" inputMode="search" autoComplete="off" autoCorrect="off" autoCapitalize="words" />
        </label>
        <Btn type="submit">Find my route</Btn>
        <button type="button" className="welcome-skip" onClick={onSkip}>Skip for now.</button>
      </form>
    </section>
  );
}
