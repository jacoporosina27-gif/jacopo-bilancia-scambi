import { useMemo, useSyncExternalStore } from 'react';
import { BASE_DATE, BASE_PLAYERS, BASE_ROSE, type Rose } from './data/base';
import { defaultSettings, makeUniverse, type Universe } from './model/model';
import type { Player, PlayerAdj, Settings, Side } from './model/types';

/** Dati importati (Fase 2). null = dati inclusi nell'app. */
export interface DataSet {
  players: Player[];
  rose: Rose;
  updatedAt: string;
}

export interface AppState {
  v: 1;
  settings: Settings;
  adj: Record<string, PlayerAdj>;
  trade: { A: Side; B: Side };
  /** Posizioni stimate del pick swap nello scambio storico Pellegrino ↔ Simeone. */
  calSwap: { own: number; other: number };
  data: DataSet | null;
}

const KEY = 'bilancia-scambi-v1';
const squadreDi = (players: Player[]) => [...new Set(players.map((p) => p.squadra))].sort();

export function initialState(): AppState {
  return {
    v: 1,
    settings: defaultSettings(squadreDi(BASE_PLAYERS)),
    adj: {},
    trade: { A: { team: 'Dorniani', items: [] }, B: { team: 'Rosina Kings', items: [] } },
    // Dorniani 4° → pick 7, Rosina Kings 1° → pick 10
    calSwap: { own: 7, other: 10 },
    data: null,
  };
}

function load(): AppState {
  const init = initialState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return init;
    const s = JSON.parse(raw) as Partial<AppState>;
    return {
      ...init,
      ...s,
      settings: { ...init.settings, ...s.settings, rel: { ...init.settings.rel, ...s.settings?.rel } },
    };
  } catch {
    return init;
  }
}

let state: AppState = typeof localStorage === 'undefined' ? initialState() : load();
const listeners = new Set<() => void>();

export function getState() {
  return state;
}

export function setState(fn: (s: AppState) => AppState) {
  state = fn(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage pieno o non disponibile: l'app funziona lo stesso */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useApp(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

export interface Derived {
  players: Player[];
  rose: Rose;
  updatedAt: string;
  squadre: string[];
  u: Universe;
}

/** Dati effettivi + universo del modello (ricalcolato quando cambia qualcosa). */
export function useDerived(): Derived {
  const s = useApp();
  return useMemo(() => {
    const players = s.data?.players ?? BASE_PLAYERS;
    const rose = s.data?.rose ?? BASE_ROSE;
    return {
      players,
      rose,
      updatedAt: s.data?.updatedAt ?? BASE_DATE,
      squadre: squadreDi(players),
      u: makeUniverse(players, rose.owners, s.adj, s.settings),
    };
  }, [s.data, s.adj, s.settings]);
}

export function setAdj(nome: string, patch: Partial<PlayerAdj>) {
  setState((s) => {
    const next = { ...s.adj[nome], ...patch };
    // pulizia: rimuovi chiavi neutre
    for (const k of Object.keys(next) as (keyof PlayerAdj)[]) {
      const v = next[k];
      if (v == null || (k !== 'tit' && (v === 0 || v === false || v === '' || v === 'nessuna'))) delete next[k];
    }
    const adj = { ...s.adj };
    if (Object.keys(next).length) adj[nome] = next;
    else delete adj[nome];
    return { ...s, adj };
  });
}

export function setSettings(patch: Partial<Settings>) {
  setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}
