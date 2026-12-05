// Shares walker reports through Supabase so everyone sees the same map.
// The local report store stays the source the UI reads: this module copies
// shared reports into it, sends new reports and votes up, and listens for
// live changes. Without Supabase settings (or offline) the app keeps working
// on this device only, exactly as before.
import { createClient } from '@supabase/supabase-js';
import { categoryInfo } from '../data/categories.js';
import { logFailure, reportStore } from './store.js';

const URL = import.meta.env?.NEXT_PUBLIC_SUPABASE_URL || import.meta.env?.VITE_SUPABASE_URL;
const KEY = import.meta.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY || import.meta.env?.VITE_SUPABASE_ANON_KEY;
const MAX_PHOTO_CHARS = 400000;

export const sharingEnabled = Boolean(URL && KEY);
const db = sharingEnabled ? createClient(URL, KEY, { auth: { persistSession: false } }) : null;

function deviceId() {
  try {
    let id = localStorage.getItem('am_device_v1');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('am_device_v1', id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/* ---------- row <-> report ---------- */

export function toRow(r, device) {
  const photo = r.photo && r.photo.length <= MAX_PHOTO_CHARS ? r.photo : null;
  return {
    id: r.id,
    category: r.category,
    severity: r.severity,
    source: r.source,
    lat: r.coord[1],
    lng: r.coord[0],
    title: r.title.slice(0, 120),
    description: (r.description || '').slice(0, 600),
    ai_generated: r.aiGenerated,
    ai_edited: r.aiEdited,
    confidence: r.confidence,
    model: r.model,
    photo,
    lifetime_min: categoryInfo(r.category).expiresMin,
    device_id: device,
  };
}

export function fromRow(row, device) {
  return {
    id: row.id,
    category: row.category,
    severity: row.severity,
    source: row.source,
    coord: [row.lng, row.lat],
    title: row.title,
    description: row.description,
    aiGenerated: row.ai_generated,
    aiEdited: row.ai_edited,
    confidence: row.confidence,
    model: row.model,
    photo: row.photo,
    confirmations: row.confirmations,
    dismissals: row.dismissals,
    mine: row.device_id === device,
    createdAt: Date.parse(row.created_at),
    expiresAt: Date.parse(row.expires_at),
    shared: true,
  };
}

// Merge shared rows into the local list, keeping this device's own vote marks.
export function mergeShared(list, incoming) {
  const byId = new Map(list.map((r, i) => [r.id, i]));
  const out = list.slice();
  for (const r of incoming) {
    const i = byId.get(r.id);
    if (i == null) out.push(r);
    else out[i] = { ...out[i], ...r, confirmedByMe: out[i].confirmedByMe, dismissedByMe: out[i].dismissedByMe };
  }
  return out;
}

/* ---------- sync ---------- */

function failed(what, err) {
  logFailure({ callType: 'Shared reports', whatWasWrong: `${what}: ${err.message || err}`, howUiHandled: 'Kept the report on this device. Others will not see it until sharing works again.' });
}

export async function pushReport(report) {
  if (!db) return;
  const { error } = await db.from('reports').insert(toRow(report, deviceId()));
  if (error) failed('Could not share a report', error);
}

export async function pushVote(id, vote) {
  if (!db) return;
  const { error } = await db.from('report_votes').insert({ report_id: id, device_id: deviceId(), vote });
  // 23505: already voted from this device; 23503: report is not shared (seeded or city data).
  if (error && error.code !== '23505' && error.code !== '23503') failed('Could not share a vote', error);
}

let started = false;

// Loads open shared reports, then keeps them live. Returns a stop function.
export function startSharing() {
  if (!db || started) return () => {};
  started = true;
  const device = deviceId();

  (async () => {
    const { data, error } = await db
      .from('reports')
      .select('*')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) return failed('Could not load shared reports', error);
    reportStore.set((list) => mergeShared(list, data.map((row) => fromRow(row, device))));
  })();

  const channel = db
    .channel('reports-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, (msg) => {
      if (msg.eventType === 'DELETE') {
        const gone = msg.old?.id;
        if (gone) reportStore.set((list) => list.filter((r) => r.id !== gone));
      } else if (msg.new?.id) reportStore.set((list) => mergeShared(list, [fromRow(msg.new, device)]));
    })
    .subscribe();

  return () => {
    started = false;
    db.removeChannel(channel);
  };
}

export async function undoShared(id) {
  if (!db) return;
  const { error } = await db.rpc('undo_report', { report_id: id, device: deviceId() });
  if (error) failed('Could not remove a shared report', error);
}
