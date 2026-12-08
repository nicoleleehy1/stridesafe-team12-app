// Trigger words for live sound detection. While listening is on, the browser's
// speech recognizer (Web Speech API) watches for phrases that mean the walker
// is scared, in danger, or wants a different way. Transcripts are matched on
// the device and thrown away; nothing is stored or sent from here.
import { useEffect, useRef } from 'react';

const DANGER = [
  /\bhelp( me)?\b/, /\bi('?m| am) (scared|afraid|in danger|being followed|not safe)\b/, /\b(scared|afraid|terrified)\b/,
  /\bsomeone('?s| is) (following|chasing|behind) me\b/, /\b(following|chasing) me\b/, /\bleave me alone\b/,
  /\bget away from me\b/, /\bdon'?t touch me\b/, /\bstop it\b/, /\bcall (911|the police|nine one one)\b/, /\bemergency\b/,
  /\bunsafe\b/, /\bi feel (unsafe|threatened)\b/, /\bback off\b/,
];
const REROUTE = [
  /\bre-?route( me)?\b/, /\b(find|take|go) (me )?(an?other|a different|a safer) (way|route|path)\b/,
  /\b(safer|different|another) (way|route|path)\b/, /\bchange (my|the) (route|path)\b/, /\bavoid this (street|block|area)\b/,
  /\bdon'?t (want to )?go (this way|down here)\b/,
];

// 'danger' wins over 'reroute' when both appear.
export function classifyPhrase(text) {
  const t = String(text || '').toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (DANGER.some((r) => r.test(t))) return 'danger';
  if (REROUTE.some((r) => r.test(t))) return 'reroute';
  return null;
}

export function speechSupported() {
  return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

// Runs continuous recognition while `active`, restarting when the browser ends
// a session. Fires onHeard({ kind, heard }) at most once per 8 seconds.
export function useTriggerWords({ active, onHeard }) {
  const cb = useRef(onHeard);
  cb.current = onHeard;
  useEffect(() => {
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!active || !SR) return undefined;
    let stopped = false;
    let rec;
    let lastFire = 0;
    const spin = () => {
      if (stopped) return;
      rec = new SR();
      rec.lang = 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i += 1) {
          const heard = e.results[i][0].transcript;
          const kind = classifyPhrase(heard);
          if (kind && Date.now() - lastFire > 8000) {
            lastFire = Date.now();
            cb.current({ kind, heard: heard.trim() });
          }
        }
      };
      rec.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') stopped = true; };
      rec.onend = () => { if (!stopped) setTimeout(spin, 400); };
      try { rec.start(); } catch { /* already started */ }
    };
    spin();
    return () => {
      stopped = true;
      try { rec.abort(); } catch { /* not started */ }
    };
  }, [active]);
}
