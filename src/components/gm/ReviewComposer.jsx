// Review composer (Google Maps "Yogurt Park" screen): place name, who is
// posting, five stars, text and photos. Reviews stay on this device.
import { useRef, useState } from 'react';
import { resizeImage } from '../../lib/media.js';
import { Avatar } from './GmChrome.jsx';
import { GI } from './GmIcons.jsx';

export function ReviewComposer({ place, choices = [], name, onPlace, onPost, onClose }) {
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState([]);
  const [menu, setMenu] = useState(false);
  const file = useRef(null);

  async function addPhotos(list) {
    const imgs = await Promise.all([...list].slice(0, 4).map((f) => resizeImage(f, 640, 0.7).catch(() => null)));
    setPhotos((p) => [...p, ...imgs.filter(Boolean)].slice(0, 4));
  }
  return (
    <div className="gm-compose-screen" role="dialog" aria-label="Write a review">
      <header>
        <button className="gm-place-pick" onClick={() => choices.length > 1 && setMenu((m) => !m)} aria-expanded={menu}>
          <h1>{place.name}</h1>{choices.length > 1 && <GI n="caret" size={30} style={{ color: '#5f6368' }} />}
        </button>
        <button className="gm-circle" onClick={onClose} aria-label="Close"><GI n="close" size={24} /></button>
      </header>
      {menu && (
        <ul className="gm-menu">
          {choices.map((c) => <li key={c.id}><button onClick={() => { onPlace(c); setMenu(false); }}>{c.name}</button></li>)}
        </ul>
      )}
      <div className="gm-rev-who"><Avatar name={name} size={64} /><span><b>{name || 'You'}</b><small>Saved on this device only</small></span></div>
      <div className="gm-rev-stars" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setStars(n)}>
            <GI n={n <= stars ? 'star' : 'starO'} size={54} style={{ color: n <= stars ? '#fbbc04' : '#5f6368' }} />
          </button>
        ))}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} disabled={!stars} placeholder="Choose a rating first, then add a review." aria-label="Your review" maxLength={600} rows={4} />
      {photos.length > 0 && <div className="gm-rev-photos">{photos.map((p, i) => <img key={i} src={p} alt="" />)}</div>}
      <button className="gm-btn-tonal wide" onClick={() => file.current?.click()}><GI n="addPhoto" size={26} />Add photos</button>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
      <button className="gm-btn-primary post" disabled={!stars} onClick={() => onPost({ placeId: place.id, name: place.name, stars, text: text.trim(), photos })}>Post</button>
    </div>
  );
}
