// Tiny persistent stores (localStorage) with subscribe(), used for reports,
// the model-call cost ledger and the failure log. A Supabase adapter can
// replace the report store later without changing the components.
import { useSyncExternalStore } from 'react';
import { SEED_REPORTS } from '../data/seed.js';
import { categoryInfo } from '../data/categories.js';
import { roundLocation } from './geo.js';

const ls = {
  get(k, fallback) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : fallback;
    } catch {
      return fallback;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* storage full or disabled: keep in memory */
    }
  },
};

export function createStore(key, initial) {
  let state = ls.get(key, null) ?? initial();
  const listeners = new Set();
  return {
    get: () => state,
    set(next) {
      state = typeof next === 'function' ? next(state) : next;
      ls.set(key, state);
      listeners.forEach((l) => l());
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    reset() {
      this.set(initial());
    },
  };
}

export function useStore(store) {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/* ---------------- reports ---------------- */

function seedReports() {
  const now = Date.now();
  return SEED_REPORTS.map(({ ageMin, ...r }) => {
    const createdAt = now - ageMin * 60000;
    return { ...r, dismissals: 0, createdAt, expiresAt: createdAt + categoryInfo(r.category).expiresMin * 60000, seeded: true };
  });
}

export const reportStore = createStore('am_reports_v1', seedReports);

export function activeReports(list = reportStore.get(), now = Date.now()) {
  return list.filter((r) => r.expiresAt > now && r.dismissals < 2 + r.confirmations);
}

export function addReport(draft) {
  const now = Date.now();
  const report = {
    id: `r-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    category: draft.category,
    severity: draft.severity ?? 2,
    source: draft.source || 'manual',
    coord: roundLocation(draft.coord),
    title: draft.title || categoryInfo(draft.category).label,
    description: draft.description || '',
    aiGenerated: Boolean(draft.aiGenerated),
    aiEdited: Boolean(draft.aiEdited),
    confidence: draft.confidence ?? null,
    model: draft.model || null,
    photo: draft.photo || null,
    confirmations: 0,
    dismissals: 0,
    mine: true,
    createdAt: now,
    expiresAt: now + categoryInfo(draft.category).expiresMin * 60000,
  };
  reportStore.set((list) => [report, ...list]);
  return report;
}

// "Still there" resets the expiry clock; "Cleared" counts toward removal.
export function confirmReport(id) {
  reportStore.set((list) =>
    list.map((r) =>
      r.id === id
        ? { ...r, confirmations: r.confirmations + 1, confirmedByMe: true, expiresAt: Date.now() + categoryInfo(r.category).expiresMin * 60000 }
        : r,
    ),
  );
}

export function dismissReport(id) {
  reportStore.set((list) => list.map((r) => (r.id === id ? { ...r, dismissals: r.dismissals + 1, dismissedByMe: true } : r)));
}

export function removeReport(id) {
  reportStore.set((list) => list.filter((r) => r.id !== id));
}

/* ---------------- walk activity (screen 10) ---------------- */

export const eventStore = createStore('am_events_v1', () => []);

export function logEvent(title, detail = '') {
  eventStore.set((list) => [{ id: Date.now() + Math.random(), at: Date.now(), title, detail }, ...list].slice(0, 100));
}

/* ---------------- cost ledger ---------------- */

export const ledgerStore = createStore('am_ledger_v1', () => []);

export function logModelCall(entry) {
  ledgerStore.set((list) => [{ id: Date.now() + Math.random(), at: Date.now(), ...entry }, ...list].slice(0, 300));
}

export function totalCost(list = ledgerStore.get()) {
  return list.reduce((s, e) => s + (Number(e.cost) || 0), 0);
}

/* ---------------- failure log ---------------- */

export const failureStore = createStore('am_failures_v1', () => []);

export function logFailure({ callType, whatWasWrong, howUiHandled, modelOutput = null, inputRef = null }) {
  failureStore.set((list) =>
    [{ id: Date.now() + Math.random(), at: Date.now(), callType, whatWasWrong, howUiHandled, modelOutput, inputRef }, ...list].slice(0, 200),
  );
}

/* ---------------- settings ---------------- */

export const settingsStore = createStore('am_settings_v1', () => ({
  voice: true,
  sensitivity: 0.5, // 0 = only very loud sounds, 1 = sensitive
  demoWalk: true,
  maxDetourPct: 20, // scoring plan: cap detours at 1.2× the direct walk
  listenPref: null, // null = not asked yet, 'on', 'off'
  mapMode: '3d', // '3d' | '2d'
}));

// One-time move from the old 40% default to the plan's 1.2× cap.
if (!settingsStore.get().detourPlanCap) {
  settingsStore.set((s) => ({ ...s, maxDetourPct: s.maxDetourPct === 40 ? 20 : s.maxDetourPct, detourPlanCap: true }));
}

export function resetAll() {
  reportStore.reset();
  ledgerStore.reset();
  failureStore.reset();
  eventStore.reset();
}
