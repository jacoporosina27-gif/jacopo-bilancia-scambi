import { useMemo, useSyncExternalStore } from 'react';
import { BASE_DATE, BASE_PLAYERS, BASE_ROSE, BASE_SOURCES, type Rose } from './data/base';
import { formaGiocatori, type VotiGiornate } from './import/forma';
import type { StatRow } from './import/parsers';
import { buildPlayers, type Aliases, type FcoRow, type FmRow, type MatchResult, type Stats } from './import/listone';
import { defaultSettings, makeUniverse, type Universe } from './model/model';
import type { Player, PlayerAdj, Settings, Side } from './model/types';

/** Dati importati. Ogni campo null = dati inclusi nell'app. */
export interface DataSet {
  fco: FcoRow[] | null;
  fm: FmRow[] | null;
  stats: Record<string, Stats> | null;
  rose: Rose | null;
  /** Righe della stagione precedente (per riagganciare per Id ad ogni import della stagione in corso). */
  statsPrev: StatRow[] | null;
  /** Voti delle singole giornate (per la forma). */
  voti: VotiGiornate;
  /** Data dell'ultimo import per fonte (YYYY-MM-DD). */
  dates: { fco?: string; fm?: string; rose?: string; stats?: string; statsPrev?: string; voti?: string };
}

/** Storico quotazioni: nome → [data, quotazione, quotazione FM][] */
export type History = Record<string, [string, number, number][]>;

export const EMPTY_DATA: DataSet = { fco: null, fm: null, stats: null, rose: null, statsPrev: null, voti: {}, dates: {} };

export interface AppState {
  v: 1;
  settings: Settings;
  adj: Record<string, PlayerAdj>;
  trade: { A: Side; B: Side };
  /** Posizioni stimate del pick swap nello scambio storico Pellegrino ↔ Simeone. */
  calSwap: { own: number; other: number };
  data: DataSet;
  aliases: Aliases;
  history: History;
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
    data: EMPTY_DATA,
    aliases: {},
    history: {},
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
      data: { ...EMPTY_DATA, ...(s.data ?? {}) },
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
  match: MatchResult;
  /** Data più recente tra gli aggiornamenti. */
  updatedAt: string;
  squadre: string[];
  /** Forma calcolata dai voti delle giornate importate. */
  forma: Record<string, number>;
  u: Universe;
}

export function buildDerived(data: DataSet, aliases: Aliases) {
  const { players, match } = buildPlayers(data.fco ?? BASE_SOURCES.fco, data.fm ?? BASE_SOURCES.fm, aliases, data.stats ?? BASE_SOURCES.stats);
  return { players, match };
}

/** Dati effettivi + universo del modello (ricalcolato quando cambia qualcosa). */
export function useDerived(): Derived {
  const s = useApp();
  const built = useMemo(() => buildDerived(s.data, s.aliases), [s.data, s.aliases]);
  return useMemo(() => {
    const rose = s.data.rose ?? BASE_ROSE;
    const dates = Object.values(s.data.dates).filter(Boolean) as string[];
    const forma = formaGiocatori(s.data.voti, built.players);
    // la forma manuale (se impostata) prevale su quella calcolata
    const adj = { ...s.adj };
    for (const [n, f] of Object.entries(forma)) if (adj[n]?.forma == null) adj[n] = { ...adj[n], forma: f };
    return {
      forma,
      players: built.players,
      match: built.match,
      rose,
      updatedAt: [BASE_DATE, ...dates].sort().at(-1)!,
      squadre: squadreDi(built.players),
      u: makeUniverse(built.players, rose.owners, adj, s.settings),
    };
  }, [built, s.data, s.adj, s.settings]);
}

export const today = () => new Date().toISOString().slice(0, 10);

/** Aggiunge allo storico le quotazioni attuali dei giocatori (solo se cambiate rispetto all'ultima registrata). */
export function appendHistory(h: History, players: Player[], date: string): History {
  const out: History = { ...h };
  const base = new Map(BASE_PLAYERS.map((p) => [p.nome, p]));
  for (const p of players) {
    const prev = out[p.nome] ?? [];
    const b = base.get(p.nome);
    const last = prev.at(-1) ?? (b ? [BASE_DATE, b.q, b.qf] : undefined);
    if (last && last[1] === p.q && last[2] === p.qf) continue;
    const seeded = prev.length || !b ? prev : [[BASE_DATE, b.q, b.qf] as [string, number, number]];
    out[p.nome] = [...seeded.filter((e) => e[0] !== date), [date, p.q, p.qf]];
  }
  return out;
}

/** Storico completo di un giocatore (con il punto iniziale dei dati inclusi). */
export function historyOf(h: History, nome: string): [string, number, number][] {
  const e = h[nome];
  if (e?.length) return e;
  const b = BASE_PLAYERS.find((p) => p.nome === nome);
  return b ? [[BASE_DATE, b.q, b.qf]] : [];
}

/** Applica nuovi dati importati e registra lo storico. */
export function applyData(patch: Partial<Omit<DataSet, 'dates'>>, source: keyof DataSet['dates'] | null, date = today()) {
  setState((s) => {
    const data: DataSet = { ...s.data, ...patch, dates: source ? { ...s.data.dates, [source]: date } : s.data.dates };
    const { players } = buildDerived(data, s.aliases);
    const history = source === 'fco' || source === 'fm' ? appendHistory(s.history, players, date) : s.history;
    return { ...s, data, history };
  });
}

export function setAlias(fmNome: string, fcoNome: string | null) {
  setState((s) => {
    const aliases = { ...s.aliases };
    if (fcoNome) aliases[fmNome] = fcoNome;
    else delete aliases[fmNome];
    return { ...s, aliases };
  });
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

// ---------------------------------------------------------------------------
// Configurazione condivisibile (JSON)
// ---------------------------------------------------------------------------

export interface ConfigFile {
  app: 'bilancia-scambi';
  versione: 1;
  esportato: string;
  settings: Settings;
  adj: Record<string, PlayerAdj>;
  aliases: Aliases;
  calSwap: AppState['calSwap'];
  /** facoltativi: dati importati e storico */
  data?: DataSet;
  history?: History;
}

export function exportConfig(withData: boolean): ConfigFile {
  const s = getState();
  return {
    app: 'bilancia-scambi',
    versione: 1,
    esportato: new Date().toISOString(),
    settings: s.settings,
    adj: s.adj,
    aliases: s.aliases,
    calSwap: s.calSwap,
    ...(withData ? { data: s.data, history: s.history } : {}),
  };
}

export function parseConfig(text: string): ConfigFile {
  const c = JSON.parse(text) as ConfigFile;
  if (c?.app !== 'bilancia-scambi' || !c.settings) throw new Error('Il file non è una configurazione della Bilancia degli scambi');
  return c;
}

export function importConfig(c: ConfigFile, parts: { settings: boolean; adj: boolean; data: boolean }) {
  setState((s) => ({
    ...s,
    ...(parts.settings ? { settings: { ...s.settings, ...c.settings, rel: { ...s.settings.rel, ...c.settings.rel } }, calSwap: c.calSwap ?? s.calSwap } : {}),
    ...(parts.adj ? { adj: c.adj ?? {}, aliases: { ...s.aliases, ...(c.aliases ?? {}) } } : {}),
    ...(parts.data && c.data ? { data: { ...EMPTY_DATA, ...c.data }, history: c.history ?? s.history } : {}),
  }));
}
