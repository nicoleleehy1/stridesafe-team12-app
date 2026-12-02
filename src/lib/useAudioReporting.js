// Feature 02: AI-powered environmental audio detection.
// Wraps the on-device AudioMonitor; when it cuts a clip, sends it to the
// audio analyzer and turns the result into a draft report the user confirms.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioMonitor, fileToWavBase64 } from './audioMonitor.js';
import { callApi } from './api.js';
import { speak } from './media.js';
import { logFailure, settingsStore } from './store.js';

export function useAudioReporting({ getCoord, onDraft, onNotice }) {
  const [state, setState] = useState('off');
  const [level, setLevel] = useState(null);
  const [error, setError] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [sensitivity, setSens] = useState(() => settingsStore.get().sensitivity);
  const monitorRef = useRef(null);
  const cbRef = useRef({ getCoord, onDraft, onNotice });
  cbRef.current = { getCoord, onDraft, onNotice };
  const lastLevelAt = useRef(0);

  const analyze = useCallback(async (wavBase64, reason) => {
    const coord = cbRef.current.getCoord();
    setAnalyzing(true);
    try {
      const data = await callApi(
        'analyze-audio',
        { audio: wavBase64, format: 'wav', lat: coord[1], lng: coord[0], time: new Date().toISOString() },
        { timeoutMs: 30000, onFailHandled: 'Clip discarded; listening continues; user can file a manual report.' },
      );
      const r = data.result;
      setLastResult(r);
      if (r.category === 'none') {
        if (reason === 'manual') cbRef.current.onNotice('Checked that sound: nothing to report.');
        return;
      }
      const lowConf = r.confidence < 0.6;
      cbRef.current.onDraft({
        source: 'audio',
        category: r.category,
        severity: r.severity,
        title: r.summary ? r.summary.split(/[.,;]/)[0].slice(0, 60) : undefined,
        description: r.summary,
        confidence: r.confidence,
        heard: r.heard,
        aiGenerated: true,
        model: data.meta?.model,
        coord,
      });
      speak(lowConf ? 'I heard something but I am not sure what it was. Report it? Say yes or no.' : `Heard: ${r.summary} Report this? Say yes or no.`);
    } catch (err) {
      cbRef.current.onNotice(`Couldn't analyze that sound (${err.message}). You can report it manually.`);
    } finally {
      setAnalyzing(false);
    }
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser has no microphone access. Use HTTPS (or localhost) on a recent browser.');
      return false;
    }
    const m = new AudioMonitor({
      sensitivity,
      onState: setState,
      onLevel: (l) => {
        const now = performance.now();
        if (now - lastLevelAt.current > 120) {
          lastLevelAt.current = now;
          setLevel(l);
        }
      },
      onTrigger: ({ wavBase64, reason }) => analyze(wavBase64, reason),
    });
    monitorRef.current = m;
    try {
      await m.start();
      return true;
    } catch (err) {
      setError(err.name === 'NotAllowedError' ? 'Microphone permission was denied. Your walk and photo reports still work.' : err.message);
      logFailure({ callType: 'Audio capture', whatWasWrong: `Mic unavailable: ${err.message}`, howUiHandled: 'Showed "Sound detection is off"; photo and manual reporting stay available.' });
      return false;
    }
  }, [analyze, sensitivity]);

  const stop = useCallback(() => {
    monitorRef.current?.stop();
    monitorRef.current = null;
    setLevel(null);
  }, []);

  useEffect(() => () => monitorRef.current?.stop(), []);

  const setSensitivity = useCallback((s) => {
    setSens(s);
    settingsStore.set((st) => ({ ...st, sensitivity: s }));
    monitorRef.current?.setSensitivity(s);
  }, []);

  const uploadClip = useCallback(async (file) => {
    try {
      await analyze(await fileToWavBase64(file), 'manual');
    } catch (err) {
      setError(`Couldn't read that audio file: ${err.message}`);
    }
  }, [analyze]);

  const captureNow = useCallback(() => monitorRef.current?.captureNow(), []);

  return { state, level, error, analyzing, lastResult, sensitivity, setSensitivity, start, stop, captureNow, uploadClip };
}

// Optional spoken yes/no confirmation (Web Speech API). An ambiguous reply
// does nothing, so the draft stays unposted until the user taps.
export function makeVoiceConfirm() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  return ({ onYes, onNo }) => {
    const rec = new SR();
    rec.lang = 'en-US';
    rec.maxAlternatives = 3;
    let done = false;
    rec.onresult = (e) => {
      const said = [...e.results[0]].map((a) => a.transcript.toLowerCase().trim());
      if (said.some((t) => /^(yes|yeah|yep|post|report it)\b/.test(t))) {
        done = true;
        onYes();
      } else if (said.some((t) => /^(no|nope|discard|cancel)\b/.test(t))) {
        done = true;
        onNo();
      }
    };
    const t = setTimeout(() => {
      try {
        rec.start();
      } catch {
        /* mic busy */
      }
    }, 2500);
    return () => {
      clearTimeout(t);
      if (!done) {
        try {
          rec.abort();
        } catch {
          /* not started */
        }
      }
    };
  };
}
