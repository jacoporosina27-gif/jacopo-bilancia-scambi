import { useMemo, useSyncExternalStore } from 'react';
import { BASE_CALENDARIO, BASE_CLASSIFICA, BASE_DATE, BASE_PLAYERS, BASE_ROSE, BASE_SOURCES, CONFIG_LEGA, MAX_FUORI, SCAMBI_STORICI, type Calendario, type RigaClassifica, type Rose, type TradeStorico } from './data/base';
import { REGOLE_DEFAULT, type Regole } from './model/regole';
import { formaGiocatori, type VotiGiornate } from './import/forma';
import type { StatRow } from './import/parsers';
import { buildPlayers, type Aliases, type FcoRow, type FmRow, type MatchResult, type Stats } from './import/listone';
import { defaultSettings, makeUniverse, type Universe } from './model/model';
import type { Item, Player, PlayerAdj, Settings, Side } from './model/types';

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
  classifica: RigaClassifica[] | null;
  calendario: Calendario | null;
  /** Data dell'ultimo import per fonte (YYYY-MM-DD). */
  dates: { fco?: string; fm?: string; rose?: string; stats?: string; statsPrev?: string; voti?: string; classifica?: string; calendario?: string; fcit?: string };
}

/** Storico quotazioni: nome → [data, quotazione, quotazione FM][] */
export type History = Record<string, [string, number, number][]>;

export const EMPTY_DATA: DataSet = { fco: null, fm: null, stats: null, rose: null, statsPrev: null, voti: {}, classifica: null, calendario: null, dates: {} };

/** Versione dei pesi del modello: quando cambia, i pesi salvati nel browser tornano ai nuovi default della lega. */
export const SETTINGS_VER = 3;

export interface AppState {
  v: 1;
  settingsVer?: number;
  settings: Settings;
  adj: Record<string, PlayerAdj>;
  trade: { A: Side; B: Side };
  /** Posizioni stimate del pick swap nello scambio storico Pellegrino ↔ Simeone. */
  calSwap: { own: number; other: number };
  data: DataSet;
  aliases: Aliases;
  history: History;
  regole: Regole;
  /** Scambi di taratura (null = quelli pubblicati). */
  taratura: TradeStorico[] | null;
  /** Rose prima delle ultime modifiche, per annullare (la più recente in fondo). */
  roseUndo: { rose: Rose; label: string; picks?: Record<number, string> }[];
  /** Pick del draft di settembre passate di mano: numero pick → squadra che la possiede. */
  pickOwners: Record<number, string>;
  /** Registro degli scambi applicati (anche pick e crediti, che non stanno nelle rose). */
  registro: { data: string; teamA: string; teamB: string; itemsA: Item[]; itemsB: Item[] }[];
}

const KEY = 'bilancia-scambi-v1';
const squadreDi = (players: Player[]) => [...new Set(players.map((p) => p.squadra))].sort();

/** Default della lega: config_lega.json pubblicato sopra i default del codice. */
export function leagueDefaults() {
  const c = CONFIG_LEGA as Partial<ConfigFile>;
  const base = defaultSettings(squadreDi(BASE_PLAYERS));
  return {
    settings: { ...base, ...(c.settings ?? {}), rel: { ...base.rel, ...(c.settings?.rel ?? {}) } } as Settings,
    regole: { ...REGOLE_DEFAULT, ...(c.regole ?? {}) } as Regole,
    adj: (c.adj ?? {}) as Record<string, PlayerAdj>,
    aliases: (c.aliases ?? {}) as Aliases,
    calSwap: c.calSwap ?? { own: 7, other: 10 },
    taratura: (c.taratura ?? null) as TradeStorico[] | null,
  };
}

export function initialState(): AppState {
  const L = leagueDefaults();
  return {
    v: 1,
    settingsVer: SETTINGS_VER,
    settings: L.settings,
    adj: L.adj,
    trade: { A: { team: 'Dorniani', items: [] }, B: { team: 'Rosina Kings', items: [] } },
    // Dorniani 4° → pick 7, Rosina Kings 1° → pick 10
    calSwap: L.calSwap,
    data: EMPTY_DATA,
    aliases: L.aliases,
    history: {},
    regole: L.regole,
    taratura: L.taratura,
    roseUndo: [],
    registro: [],
    pickOwners: {},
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
      // pesi di una versione precedente del modello: si riparte dai nuovi default (il rischio retrocessione resta)
      settings: s.settingsVer === SETTINGS_VER
        ? { ...init.settings, ...s.settings, rel: { ...init.settings.rel, ...s.settings?.rel } }
        : { ...init.settings, rel: { ...init.settings.rel, ...s.settings?.rel } },
      settingsVer: SETTINGS_VER,
      data: { ...EMPTY_DATA, ...(s.data ?? {}) },
      regole: { ...init.regole, ...(s.regole ?? {}) },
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
  classifica: RigaClassifica[];
  calendario: Calendario | null;
  taratura: TradeStorico[];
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
    // forma dai voti di giornata (grezza): peso e limite si applicano nel modello; quella manuale prevale
    const forma = formaGiocatori(s.data.voti, built.players);
    return {
      forma,
      classifica: s.data.classifica ?? BASE_CLASSIFICA,
      calendario: s.data.calendario ?? BASE_CALENDARIO,
      taratura: s.taratura ?? SCAMBI_STORICI,
      players: built.players,
      match: built.match,
      rose,
      updatedAt: [BASE_DATE, ...dates].sort().at(-1)!,
      squadre: squadreDi(built.players),
      u: makeUniverse(built.players, rose.owners, s.adj, s.settings, forma),
    };
  }, [built, s.data, s.adj, s.settings, s.taratura]);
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
  regole?: Regole;
  taratura?: TradeStorico[] | null;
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
    regole: s.regole,
    taratura: s.taratura,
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
    ...(parts.settings
      ? { settings: { ...s.settings, ...c.settings, rel: { ...s.settings.rel, ...c.settings.rel } }, calSwap: c.calSwap ?? s.calSwap, regole: c.regole ?? s.regole, taratura: c.taratura !== undefined ? c.taratura : s.taratura }
      : {}),
    ...(parts.adj ? { adj: c.adj ?? {}, aliases: { ...s.aliases, ...(c.aliases ?? {}) } } : {}),
    ...(parts.data && c.data ? { data: { ...EMPTY_DATA, ...c.data }, history: c.history ?? s.history } : {}),
  }));
}

// ---------------------------------------------------------------------------
// Rose: scambi applicati, modifiche manuali, annulla
// ---------------------------------------------------------------------------

const currentRose = (s: AppState): Rose => s.data.rose ?? BASE_ROSE;

function changeRose(label: string, fn: (r: Rose) => Rose, extra: (s: AppState) => Partial<AppState> = () => ({})) {
  setState((s) => {
    const before = currentRose(s);
    const after = fn({ ...before, owners: { ...before.owners }, fuori: { ...(before.fuori ?? {}) } });
    return {
      ...s,
      ...extra(s),
      data: { ...s.data, rose: after, dates: { ...s.data.dates, rose: today() } },
      roseUndo: [...s.roseUndo.slice(-19), { rose: before, label, picks: s.pickOwners }],
    };
  });
}

/** Sposta i giocatori dello scambio nelle nuove rose; pick e crediti finiscono nel registro. */
export function applyTrade() {
  const { trade } = getState();
  const ga = trade.A.items.filter((i) => i.t === 'g');
  const gb = trade.B.items.filter((i) => i.t === 'g');
  changeRose(`Scambio ${trade.A.team} ↔ ${trade.B.team}`, (r) => {
    for (const i of ga) { r.owners[i.n] = trade.B.team; delete r.fuori![i.n]; }
    for (const i of gb) { r.owners[i.n] = trade.A.team; delete r.fuori![i.n]; }
    return r;
  }, (s) => ({
    pickOwners: {
      ...s.pickOwners,
      ...Object.fromEntries(trade.A.items.filter((i) => i.t === 'p').map((i) => [i.n, trade.B.team])),
      ...Object.fromEntries(trade.B.items.filter((i) => i.t === 'p').map((i) => [i.n, trade.A.team])),
    },
    registro: [...s.registro, { data: today(), teamA: trade.A.team, teamB: trade.B.team, itemsA: trade.A.items, itemsB: trade.B.items }],
    trade: { A: { ...s.trade.A, items: [] }, B: { ...s.trade.B, items: [] } },
  }));
}

export function undoRose() {
  setState((s) => {
    const last = s.roseUndo.at(-1);
    if (!last) return s;
    const isTrade = last.label.startsWith('Scambio ');
    return {
      ...s,
      data: { ...s.data, rose: last.rose },
      pickOwners: last.picks ?? s.pickOwners,
      roseUndo: s.roseUndo.slice(0, -1),
      registro: isTrade ? s.registro.slice(0, -1) : s.registro,
    };
  });
}

export function assignPlayer(nome: string, team: string | null, label: string) {
  changeRose(label, (r) => {
    if (team) r.owners[nome] = team;
    else { delete r.owners[nome]; delete r.fuori![nome]; }
    return r;
  });
}

/** Fuori rosa: max 3 per squadra. Restituisce un messaggio di errore se non si può. */
export function toggleFuori(nome: string): string | null {
  const r = currentRose(getState());
  const team = r.owners[nome];
  if (!team) return 'Il giocatore non è in nessuna rosa';
  const n = Object.keys(r.fuori ?? {}).filter((x) => r.fuori![x] && r.owners[x] === team).length;
  if (!r.fuori?.[nome] && n >= MAX_FUORI) return `${team} ha già ${MAX_FUORI} giocatori fuori rosa`;
  changeRose(`${r.fuori?.[nome] ? 'Reintegro' : 'Fuori rosa'}: ${nome}`, (x) => {
    if (x.fuori![nome]) delete x.fuori![nome];
    else x.fuori![nome] = true;
    return x;
  });
  return null;
}

/** Dati pubblicati più recenti di quelli importati in questo browser? */
export function staleSources(s: AppState): string[] {
  return (Object.entries(s.data.dates) as [string, string][])
    .filter(([k, d]) => d && d < BASE_DATE && k !== 'voti' && (s.data as unknown as Record<string, unknown>)[k] != null)
    .map(([k]) => k);
}

export function adoptPublishedData() {
  setState((s) => ({ ...s, data: { ...EMPTY_DATA, voti: s.data.voti, dates: s.data.dates.voti ? { voti: s.data.dates.voti } : {} }, roseUndo: [] }));
}

// ---------------------------------------------------------------------------
// Pick del draft di settembre
// ---------------------------------------------------------------------------

/**
 * Ordine del draft dalla classifica (inverso: l'ultima sceglie per prima; a parità di punti
 * conta il totale fantapunti). Pick 1–10 primo giro, 11–20 secondo giro, stesso ordine.
 */
export function draftOrder(classifica: RigaClassifica[]): string[] {
  return [...classifica].sort((a, b) => a.punti - b.punti || a.fantapunti - b.fantapunti).map((r) => r.squadra);
}

export interface PickInfo {
  n: number;
  giro: number;
  /** squadra a cui spetta in base alla classifica */
  origine: string;
  /** squadra che la possiede ora */
  owner: string;
}

export function pickTable(classifica: RigaClassifica[], owners: Record<number, string>): PickInfo[] {
  const order = draftOrder(classifica);
  const n = order.length;
  return Array.from({ length: 2 * n }, (_, i) => {
    const origine = order[i % n];
    return { n: i + 1, giro: i < n ? 1 : 2, origine, owner: owners[i + 1] ?? origine };
  });
}
