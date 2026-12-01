import type { Item, Mercato, Player, PlayerAdj, Ruolo, Settings } from './types';

// ---------------------------------------------------------------------------
// Valori di default (tarati sugli scambi storici)
// ---------------------------------------------------------------------------

export const REL_DEFAULT: Record<string, number> = {
  Venezia: 0.45, Parma: 0.4, Sassuolo: 0.35, Udinese: 0.35, Fiorentina: 0.3,
  Lecce: 0.25, Monza: 0.25, Torino: 0.12, Cagliari: 0.08, Genoa: 0.08,
  Frosinone: 0.05, Atalanta: 0.03, Bologna: 0.03, Napoli: 0.02, Juventus: 0.01,
};

export function defaultSettings(squadreSerieA: string[]): Settings {
  return {
    N: 4, w0: 0.65, dA: 0.8, dB: 0.8, c: 2, cu: 0.5, rp: 0.2, al: 0.5, dq: 1,
    rel: Object.fromEntries(squadreSerieA.map((s) => [s, REL_DEFAULT[s] ?? 0])),
    gkShift: 0,
    modOn: true,
    KM: 15,
  };
}

// ---------------------------------------------------------------------------
// Curve
// ---------------------------------------------------------------------------

const AGE_PTS: [number, number][] = [
  [17, 0.7], [19, 0.78], [21, 0.88], [23, 0.97], [25, 1], [29, 1], [30, 0.96], [31, 0.91],
  [32, 0.85], [33, 0.77], [34, 0.68], [35, 0.58], [37, 0.4], [40, 0.2],
];

/** Curva età: moltiplicatore del rendimento. */
export function m(a: number): number {
  if (a <= AGE_PTS[0][0]) return AGE_PTS[0][1];
  const last = AGE_PTS[AGE_PTS.length - 1];
  if (a >= last[0]) return last[1];
  for (let i = 0; i < AGE_PTS.length - 1; i++) {
    const [x0, y0] = AGE_PTS[i];
    const [x1, y1] = AGE_PTS[i + 1];
    if (a <= x1) return y0 + ((y1 - y0) * (a - x0)) / (x1 - x0);
  }
  return last[1];
}

/** Probabilità annua di non essere ceduto all'estero. */
export function stay0(a: number): number {
  return a <= 21 ? 0.92 : a <= 29 ? 0.94 : a <= 31 ? 0.88 : a <= 33 ? 0.8 : 0.7;
}

// ---------------------------------------------------------------------------
// Statistiche → quotazione implicita
// ---------------------------------------------------------------------------

export const FB: Record<Ruolo, number> = { P: 5, D: 6, C: 6.2, A: 6.5 };
/** Valore di partenza (shrink) della media voto per ruolo (ricavato da mv_stimata del listone). */
export const MB: Record<Ruolo, number> = { P: 6.1, D: 6, C: 6, A: 6 };
export const FA: Record<Ruolo, [number, number]> = {
  P: [15.7, 4], D: [14.2, 4.85], C: [17.2, 5], A: [14.1, 4.5],
};

export interface StatResult {
  /** Titolarità stimata (0..1). */
  tit: number;
  /** Fantamedia "shrinkata". */
  fmb: number;
  /** Media voto "shrinkata" (stesso metodo). */
  mvb: number;
  /** Quotazione implicita dalle statistiche. */
  qs: number;
}

export function stat(p: Player, inj = 0, titOverride?: number | null): StatResult {
  const g = Math.max(1, p.g - (inj || 0));
  const L = 0.35;
  let tit: number, num: number, numMv: number, den: number;
  if (p.ppv > 0) {
    const w = (L * p.ppv * g) / 38;
    tit = (p.pv + w) / (g + L * g);
    num = p.pv * p.fm + w * p.pfm;
    numMv = p.pv * p.mv + w * p.pmv;
    den = p.pv + w;
  } else {
    tit = (p.pv + 3) / (g + 6);
    num = p.pv * p.fm;
    numMv = p.pv * p.mv;
    den = p.pv;
  }
  tit = Math.min(1, tit);
  if (titOverride != null) tit = Math.max(0, Math.min(1, titOverride));
  const fmb = (num + 4 * FB[p.ruolo]) / (den + 4);
  const mvb = (numMv + 4 * MB[p.ruolo]) / (den + 4);
  const [a, b] = FA[p.ruolo];
  return { tit, fmb, mvb, qs: a * tit * Math.max(0, fmb - b) };
}

// ---------------------------------------------------------------------------
// Rimpiazzo e svincolati
// ---------------------------------------------------------------------------

export type Owners = Record<string, string>;

export function freeAgents(players: Player[], owners: Owners): Player[] {
  return players.filter((p) => !owners[p.nome]);
}

/** Livello del rimpiazzo per ruolo: 4° miglior svincolato (2° per i portieri) × rp. */
export function replacement(players: Player[], owners: Owners, rp: number): Record<Ruolo, number> {
  const free = freeAgents(players, owners);
  const R = {} as Record<Ruolo, number>;
  for (const r of ['P', 'D', 'C', 'A'] as Ruolo[]) {
    const v = free.filter((p) => p.ruolo === r).map((p) => p.q).sort((a, b) => b - a);
    R[r] = (v[r === 'P' ? 1 : 3] || 0) * rp;
  }
  return R;
}

// ---------------------------------------------------------------------------
// Valore di un giocatore
// ---------------------------------------------------------------------------

/** Effetto delle voci di mercato. */
const MERCATO: Record<Mercato, { stay1: number; stayAll: number; al: number }> = {
  nessuna: { stay1: 1, stayAll: 1, al: 1 },
  estero: { stay1: 0.75, stayAll: 1, al: 1 },
  trattativa: { stay1: 0.4, stayAll: 1, al: 1 },
  serieA: { stay1: 1, stayAll: 1, al: 0.5 },
  rinnovato: { stay1: 1, stayAll: 1.03, al: 1 },
};

export interface Ctx {
  S: Settings;
  R: Record<Ruolo, number>;
}

export interface Breakdown {
  value: number;
  /** Parte dovuta al rendimento in campo. */
  perf: number;
  /** Parte dovuta al recupero della quotazione FM se esce dalla Serie A. */
  exit: number;
  /** Valore residuo oltre l'orizzonte. */
  residual: number;
  /** Valore minimo (svincolo volontario). */
  floor: number;
  /** Probabilità di perderlo entro l'orizzonte (estero o retrocessione). */
  pExit: number;
  /** Rendimento atteso nella stagione in corso (in quotazione). */
  perf0: number;
  /** Bonus modificatore difesa per stagione (scala quotazione), 0 se non P/D o disattivato. */
  bonusMod: number;
  /** Parte del valore dovuta al modificatore difesa. */
  modPart: number;
  eta: number;
  stat: StatResult;
}

export function breakdown(p: Player, d: number, adj: PlayerAdj | undefined, { S, R }: Ctx): Breakdown {
  const a = p.eta ?? 24;
  const shift = p.ruolo === 'P' ? S.gkShift : 0;
  const mm = (x: number) => m(x - shift);
  const st0 = stat(p, adj?.inj, adj?.tit);
  const mk = MERCATO[adj?.mercato ?? 'nessuna'];
  const q = p.q * (1 + (adj?.k ?? 0));
  const alBase = S.al * mk.al;
  // Modificatore difesa: portiere titolare conta sempre, difensori solo i 3 migliori (quota 0.75)
  const quota = p.ruolo === 'P' ? 1 : p.ruolo === 'D' ? 0.75 : 0;
  const bonusMod = S.modOn && quota ? S.KM * st0.tit * Math.max(0, st0.mvb - 6) * quota : 0;
  let modPart = 0;
  let alive = 1;
  let perfSum = 0;
  let exitSum = 0;
  let perf0 = 0;
  for (let t = 0; t < S.N; t++) {
    const w = t ? 1 : S.w0;
    const al = t === 0 ? alBase : t === 1 ? alBase / 2 : 0;
    const ageF = mm(a + t) / mm(a);
    let perf = (q * (1 - al) + st0.qs * al) * ageF;
    if (t === 0) perf *= 1 + (adj?.forma ?? 0);
    const withMod = perf + bonusMod * ageF;
    if (t === 0) perf0 = withMod;
    const gain = d ** t * w * alive;
    perfSum += gain * Math.max(0, withMod - R[p.ruolo]);
    modPart += gain * (Math.max(0, withMod - R[p.ruolo]) - Math.max(0, perf - R[p.ruolo]));
    const rel = t ? Math.min(0.5 * (S.rel[p.squadra] ?? 0) + 0.03, 0.3) : (S.rel[p.squadra] ?? 0);
    let st = stay0(a + t) * (1 - rel);
    if (t === 0 && adj?.loan) st *= 0.35;
    if (t === 0) st *= mk.stay1;
    st = Math.min(1, st * mk.stayAll);
    const qf = (p.qf * mm(a + t + 1)) / mm(a);
    if (t < S.N - 1) exitSum += d ** (t + 1) * alive * (1 - st) * S.c * qf;
    alive *= st;
  }
  const residual = (d ** S.N * alive * 0.5 * S.c * p.qf * mm(a + S.N)) / mm(a);
  const floor = 0.5 * S.c * p.qf;
  const kv = perfSum + exitSum + residual;
  return {
    value: Math.max(kv, floor),
    perf: perfSum,
    exit: exitSum,
    residual,
    floor,
    pExit: 1 - alive,
    perf0,
    bonusMod,
    modPart,
    eta: a,
    stat: st0,
  };
}

export function value(p: Player, d: number, adj: PlayerAdj | undefined, ctx: Ctx): number {
  return breakdown(p, d, adj, ctx).value;
}

// ---------------------------------------------------------------------------
// Pick, crediti, scambio
// ---------------------------------------------------------------------------

export interface Universe {
  players: Player[];
  byName: Map<string, Player>;
  owners: Owners;
  adj: Record<string, PlayerAdj>;
  S: Settings;
  R: Record<Ruolo, number>;
}

export function makeUniverse(players: Player[], owners: Owners, adj: Record<string, PlayerAdj>, S: Settings): Universe {
  return {
    players,
    byName: new Map(players.map((p) => [p.nome, p])),
    owners,
    adj,
    S,
    R: replacement(players, owners, S.rp),
  };
}

const pickCache = new WeakMap<Universe, Map<number, number[]>>();

/** Valori degli svincolati ordinati (decrescente) con lo sconto d. */
export function freeAgentValues(u: Universe, d: number): number[] {
  let byD = pickCache.get(u);
  if (!byD) pickCache.set(u, (byD = new Map()));
  let v = byD.get(d);
  if (!v) {
    v = freeAgents(u.players, u.owners)
      .map((p) => value(p, d, u.adj[p.nome], u))
      .sort((a, b) => b - a);
    byD.set(d, v);
  }
  return v;
}

/** Pick n: valore dell'n-esimo miglior svincolato × dq. */
export function pickValue(u: Universe, n: number, d: number): number {
  return (freeAgentValues(u, d)[n - 1] || 0) * u.S.dq;
}

/** Pick swap: chi lo ottiene riceve valore(pick migliore) − valore(pick propria). */
export function swapValue(u: Universe, own: number, other: number, d: number): number {
  return Math.max(0, pickValue(u, Math.min(own, other), d) - pickValue(u, own, d));
}

/**
 * Valore di un elemento ceduto. `d` è lo sconto della squadra che lo RICEVE.
 */
export function itemValue(u: Universe, it: Item, d: number): number {
  switch (it.t) {
    case 'g': {
      const p = u.byName.get(it.n);
      return p ? value(p, d, u.adj[p.nome], u) : 0;
    }
    case 'p':
      return pickValue(u, it.n, d);
    case 'c':
      return it.n * u.S.c * u.S.cu;
    case 'swap':
      return swapValue(u, it.own, it.other, d);
  }
}

export function sideValue(u: Universe, items: Item[], dReceiver: number): number {
  return items.reduce((s, it) => s + itemValue(u, it, dReceiver), 0);
}

export interface Verdict {
  /** Scarto (A − B) / max(A, B). Positivo = A cede di più = vantaggio di B. */
  s: number;
  label: string;
  level: 'eq' | 'lieve' | 'netto' | 'vuoto';
  /** Squadra favorita (riceve di più), se c'è. */
  favorite: string | null;
}

export function verdict(va: number, vb: number, teamA: string, teamB: string): Verdict {
  if (!va && !vb) return { s: 0, label: 'Aggiungi giocatori, pick o crediti a ciascuna parte', level: 'vuoto', favorite: null };
  const mx = Math.max(va, vb);
  const s = mx ? (va - vb) / mx : 0;
  const a = Math.abs(s);
  const who = s > 0 ? teamB : teamA;
  const p = Math.round(a * 100);
  if (a < 0.08) return { s, label: `Equilibrato (scarto ${p}%)`, level: 'eq', favorite: null };
  if (a < 0.2) return { s, label: `Leggermente a favore di ${who} (+${p}%)`, level: 'lieve', favorite: who };
  return { s, label: `Nettamente a favore di ${who} (+${p}%)`, level: 'netto', favorite: who };
}

/** Posizione al draft (giro 1) dalla classifica finale: ultimo → 1, primo → nSquadre. */
export function pickFromStanding(pos: number, nTeams = 10, round = 1): number {
  return nTeams - pos + 1 + (round - 1) * nTeams;
}
