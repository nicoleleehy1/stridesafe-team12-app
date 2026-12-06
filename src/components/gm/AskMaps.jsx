// Ask Maps: "Hi, Nicole. How can I help you?" with suggestion cards and a
// question box. Route answers come with a card that shows the walk on the map.
import { useEffect, useRef, useState } from 'react';
import { askMaps } from '../../lib/gm/ask.js';
import { AskIcon, GI } from './GmIcons.jsx';

const SUGGESTIONS = [
  { e: '🔦', t: 'Plan a safer route for my walk back home from work' },
  { e: '🚇', t: 'Is it okay to walk to BART right now?' },
  { e: '🌙', t: 'What is open late near me?' },
  { e: '🛴', t: 'Find a scooter near me' },
  { e: '📣', t: 'I want to report something I saw' },
];

function speech() {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  return R ? new R() : null;
}

export function AskMaps({ name, ctx, initial, onClose, onRoute, onNearby, onReport, onNeed }) {
  const [turns, setTurns] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scroller = useRef(null);
  const input = useRef(null);
  const started = useRef(false);

  async function send(q) {
    const msg = (q ?? text).trim();
    if (!msg || busy) return;
    setText('');
    const history = turns.map((t) => ({ role: t.role, text: t.text || t.reply }));
    setTurns((t) => [...t, { role: 'user', text: msg }]);
    setBusy(true);
    try {
      const r = await askMaps(msg, ctx, history);
      setTurns((t) => [...t, { role: 'assistant', ...r }]);
    } catch (err) {
      setTurns((t) => [...t, { role: 'assistant', kind: 'chat', reply: 'I couldn’t plan that just now. Check your connection and try again.' }]);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (initial && !started.current) {
      started.current = true;
      send(initial);
    } else input.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' }); }, [turns, busy]);

  function dictate() {
    const r = speech();
    if (!r) return;
    r.lang = 'en-US';
    r.onresult = (e) => setText(e.results[0][0].transcript);
    r.start();
  }

  const empty = turns.length === 0;
  return (
    <section className="gm-ask" aria-label="Ask Maps">
      <div className="gm-grab"><span className="gm-handle" /></div>
      <header className="gm-head">
        <div className="gm-head-text"><span className="gm-ask-title"><AskIcon size={30} color="#e09400" />Ask Maps</span></div>
        <div className="gm-head-trail">
          <button className="gm-circle" onClick={() => setTurns([])} aria-label="New chat"><GI n="edit" size={24} /></button>
          <button className="gm-circle" onClick={onClose} aria-label="Close"><GI n="close" size={24} /></button>
        </div>
      </header>

      <div className="gm-ask-body" ref={scroller}>
        {empty ? (
          <div className="gm-ask-hello">
            <h1>Hi{name ? `, ${name}` : ''}</h1>
            <p>How can I help you?</p>
          </div>
        ) : (
          <div className="gm-chat">
            {turns.map((t, i) => (t.role === 'user' ? (
              <p key={i} className="gm-bubble user">{t.text}</p>
            ) : (
              <div key={i} className="gm-reply">
                <p>{t.reply}</p>
                {t.kind === 'route' && (
                  <div className="gm-routecard">
                    <div className="gm-routecard-top">
                      <span className="gm-routecard-ico"><GI n="walk" size={26} /></span>
                      <span><b>{t.minutes} min walk</b><small>{t.from.name} to {t.to.name}</small></span>
                    </div>
                    <ul>{t.lines.map((l, k) => <li key={k}>{l}</li>)}</ul>
                    <div className="gm-routecard-btns">
                      <button className="gm-btn-primary" onClick={() => onRoute(t)}><GI n="directions" size={22} />Show on map</button>
                    </div>
                  </div>
                )}
                {t.kind === 'nearby' && <button className="gm-btn-tonal" onClick={() => onNearby(t.chip)}>Show on map</button>}
                {t.kind === 'report' && <button className="gm-btn-tonal" onClick={onReport}><GI n="addPhoto" size={22} />Report something</button>}
                {t.kind === 'need' && t.need && <button className="gm-btn-tonal" onClick={() => onNeed(t.need)}><GI n={t.need} size={22} />Set {t.need}</button>}
              </div>
            )))}
            {busy && <p className="gm-thinking"><AskIcon size={20} color="#e09400" />Planning</p>}
          </div>
        )}
      </div>

      {empty && (
        <div className="gm-suggest" role="list">
          {SUGGESTIONS.map((s) => (
            <button key={s.t} className="gm-suggest-card" role="listitem" onClick={() => send(s.t)}><i>{s.e}</i><span>{s.t}</span></button>
          ))}
        </div>
      )}

      <form className="gm-compose" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask a question" aria-label="Ask a question" maxLength={400} enterKeyHint="send" />
        <div className="gm-compose-row">
          <button type="button" className="gm-plain" onClick={onReport} aria-label="Add a photo to report"><GI n="plus" size={30} /></button>
          {text.trim() ? (
            <button type="submit" className="gm-send" aria-label="Send" disabled={busy}><GI n="send" size={26} style={{ transform: 'rotate(-90deg)' }} /></button>
          ) : (
            <button type="button" className="gm-plain" onClick={dictate} aria-label="Speak"><GI n="mic" size={28} /></button>
          )}
        </div>
      </form>
    </section>
  );
}
