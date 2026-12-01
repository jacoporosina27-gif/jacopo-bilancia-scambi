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
    wF: 0.7,
    bonusSep: true,
    rigOn: true,
    mantraOn: true,
    decayOn: true,
    formaPeso: 2,
    formaMax: 0.3,
    formaAuto: true,
  };
}

/** Impostazioni del prototipo (per i test di parità): niente modificatore né correzioni nuove. */
export const LEGACY: Partial<Settings> = { modOn: false, wF: 0, bonusSep: false, rigOn: false, mantraOn: false, decayOn: false, formaPeso: 1, formaMax: 0.15, formaAuto: false };

export function legacySettings(squadre: string[]): Settings {
  return { ...defaultSettings(squadre), ...LEGACY };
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
  /** Fantamedia "shrinkata" (= media voto + bonus + rigori se i bonus sono stimati a parte). */
  fmb: number;
  /** Media voto "shrinkata" (stesso metodo). */
  mvb: number;
  /** Bonus a partita stimati (fantamedia − media voto, rigori esclusi se rigOn). */
  bonus: number;
  /** Valore atteso dei rigori a partita (0 se non rigorista o rigOn spento). */
  rig: number;
  /** Quota dei rigori della squadra calciati dal giocatore. */
  rigShare: number;
  /** Quotazione implicita dalle statistiche. */
  qs: number;
}

/** Valori ricavati da tutto il listone (si ricalcolano a ogni import). */
export interface Calibrazione {
  /** Bonus a partita medio per ruolo Mantra principale (rigori esclusi). */
  bonusMantra: Record<string, number>;
  /** Rigori calciati per partita di squadra (media della lega). */
  rigRate: number;
  /** Rigori calciati per squadra (stagione in corso). */
  rigTeam: Record<string, number>;
  /** FVM → quotazione: q ≈ a + b·√FVM, per ruolo (stesso ruolo nelle due fonti). */
  fvm: Record<Ruolo, [number, number]>;
  /** Produzione (titolarità × fantamedia) → quotazione, per ruolo (informativo). */
  prod: Record<Ruolo, [number, number]>;
  /** Distribuzioni ordinate per i ruoli diversi tra le fonti (confronto per posizione nel ruolo). */
  dist: {
    /** per ruolo Fantacalcio.it: FVM e produzione dei giocatori classificati in quel ruolo */
    fvmR: Record<Ruolo, number[]>;
    prodR: Record<Ruolo, number[]>;
    /** per ruolo FantaMaster: produzione e quotazione */
    prodFM: Record<Ruolo, number[]>;
    qFM: Record<Ruolo, number[]>;
  };
}

/** Posizione (0..1) di x in un array ordinato, con interpolazione. */
export function cdf(sorted: number[], x: number): number {
  const n = sorted.length;
  if (n < 2) return 0.5;
  if (x <= sorted[0]) return 0;
  if (x >= sorted[n - 1]) return 1;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sorted[m] <= x) lo = m; else hi = m; }
  const f = sorted[hi] === sorted[lo] ? 0 : (x - sorted[lo]) / (sorted[hi] - sorted[lo]);
  return (lo + f) / (n - 1);
}

export function quantile(sorted: number[], u: number): number {
  const n = sorted.length;
  if (!n) return 0;
  const i = Math.max(0, Math.min(1, u)) * (n - 1);
  const lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.min(lo + 1, n - 1)] - sorted[lo]) * (i - lo);
}

export interface StatOpts {
  inj?: number;
  tit?: number | null;
  S?: Pick<Settings, 'bonusSep' | 'rigOn' | 'mantraOn' | 'decayOn'>;
  cal?: Calibrazione;
}

/** Valore atteso di un rigore calciato: 3 × realizzazione − 3 × errore (≈ 78% / 22%). */
export const RIG_EV = 3 * 0.78 - 3 * 0.22;
/** Bonus di partenza per ruolo FantaMaster (= FB − MB). */
const BB: Record<Ruolo, number> = { P: -1.1, D: 0, C: 0.2, A: 0.5 };

export const mantra1 = (rm?: string) => (rm ?? '').split(';')[0].trim();

export function stat(p: Player, injOrOpts: number | StatOpts = 0, titOverride?: number | null): StatResult {
  const o: StatOpts = typeof injOrOpts === 'number' ? { inj: injOrOpts, tit: titOverride } : injOrOpts;
  const g = Math.max(1, p.g - (o.inj || 0));
  const L = 0.35;
  let tit: number, num: number, numMv: number, den: number, w = 0;
  if (p.ppv > 0) {
    w = (L * p.ppv * g) / 38;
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
  if (o.tit != null) tit = Math.max(0, Math.min(1, o.tit));
  const S = o.S;
  let fmb: number, mvb: number, bonus: number, rig = 0, rigShare = 0;
  if (!S?.bonusSep) {
    // metodo del prototipo (con eventuale decadimento della stagione precedente)
    const wf = S?.decayOn ? w * Math.max(0, 38 - p.g) / 38 : w;
    const n2 = p.pv * p.fm + wf * p.pfm;
    const m2 = p.pv * p.mv + wf * p.pmv;
    const d2 = p.pv + (p.ppv > 0 ? wf : 0);
    fmb = S?.decayOn ? (n2 + 4 * FB[p.ruolo]) / (d2 + 4) : (num + 4 * FB[p.ruolo]) / (den + 4);
    mvb = S?.decayOn ? (m2 + 4 * MB[p.ruolo]) / (d2 + 4) : (numMv + 4 * MB[p.ruolo]) / (den + 4);
    bonus = fmb - mvb;
  } else {
    const wf = p.ppv > 0 ? (S.decayOn ? w * Math.max(0, 38 - p.g) / 38 : w) : 0;
    mvb = (p.pv * p.mv + wf * p.pmv + 4 * MB[p.ruolo]) / (p.pv + wf + 4);
    // bonus a parte: la stagione precedente pesa la metà (i bonus dipendono dal ruolo in campo)
    const wb = wf / 2;
    const rigCur = S.rigOn && p.pv ? (3 * (p.rpiu ?? 0) - 3 * (p.rmeno ?? 0)) / p.pv : 0;
    const rigPrev = S.rigOn && p.ppv ? (3 * (p.prpiu ?? 0) - 3 * (p.prmeno ?? 0)) / p.ppv : 0;
    const bCur = p.pv ? p.fm - p.mv - rigCur : 0;
    const bPrev = p.ppv ? p.pfm - p.pmv - rigPrev : 0;
    const prior = S.mantraOn && o.cal && p.rm ? o.cal.bonusMantra[mantra1(p.rm)] ?? BB[p.ruolo] : BB[p.ruolo];
    bonus = (p.pv * bCur + wb * bPrev + 4 * prior) / (p.pv + wb + 4);
    if (S.rigOn && o.cal && (p.rc ?? 0) > 0) {
      // quota dei rigori della squadra (con shrink: servono più rigori per esserne certi)
      rigShare = (p.rc ?? 0) / ((o.cal.rigTeam[p.squadra] ?? p.rc ?? 0) + 2);
      rig = rigShare * o.cal.rigRate * RIG_EV;
    }
    fmb = mvb + bonus + rig;
  }
  const [a, b] = FA[p.ruolo];
  return { tit, fmb, mvb, bonus, rig, rigShare, qs: a * tit * Math.max(0, fmb - b) };
}

// ---------------------------------------------------------------------------
// Calibrazione sui dati (FVM, ruoli, bonus Mantra, rigori)
// ---------------------------------------------------------------------------

function ols(x: number[], y: number[]): [number, number] {
  const n = x.length;
  if (n < 3) return [0, 0];
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; }
  const b = sxx ? sxy / sxx : 0;
  return [my - b * mx, b];
}

export function calibra(players: Player[]): Calibrazione {
  // bonus per ruolo Mantra (rigori esclusi), stagioni in corso e precedente
  const acc: Record<string, [number, number]> = {};
  let rcTot = 0;
  const rigTeam: Record<string, number> = {};
  const gTeam: Record<string, number> = {};
  for (const p of players) {
    const k = mantra1(p.rm);
    if (k) {
      const a = (acc[k] ??= [0, 0]);
      if (p.pv) { a[0] += p.pv * (p.fm - p.mv) - 3 * (p.rpiu ?? 0) + 3 * (p.rmeno ?? 0); a[1] += p.pv; }
      if (p.ppv) { a[0] += p.ppv * (p.pfm - p.pmv) - 3 * (p.prpiu ?? 0) + 3 * (p.prmeno ?? 0); a[1] += p.ppv; }
    }
    if (p.rc) { rigTeam[p.squadra] = (rigTeam[p.squadra] ?? 0) + p.rc; rcTot += p.rc; }
    gTeam[p.squadra] = Math.max(gTeam[p.squadra] ?? 0, p.g);
  }
  const bonusMantra = Object.fromEntries(Object.entries(acc).filter(([, [, n]]) => n >= 30).map(([k, [s, n]]) => [k, s / n]));
  const teamGames = Object.values(gTeam).reduce((a, b) => a + b, 0);
  // stagione in corso con un "prior" di 60 partite di squadra al tasso medio storico (≈0,13)
  const rigRate = (rcTot + 0.13 * 60) / (teamGames + 60);
  // FVM e produzione → quotazione, per ruolo, sui giocatori con lo stesso ruolo nelle due fonti
  const fvm = {} as Record<Ruolo, [number, number]>;
  const prod = {} as Record<Ruolo, [number, number]>;
  const dist = { fvmR: {}, prodR: {}, prodFM: {}, qFM: {} } as Calibrazione['dist'];
  const pr = (p: Player) => { const s = stat(p); return s.tit * s.fmb; };
  const conStat = (p: Player) => p.pv > 0 || p.ppv > 0;
  const asc = (a: number, b: number) => a - b;
  for (const r of ['P', 'D', 'C', 'A'] as Ruolo[]) {
    const inR = players.filter((p) => p.rFc === r && (p.fvm ?? 0) > 0 && conStat(p));
    dist.fvmR[r] = inR.map((p) => p.fvm!).sort(asc);
    dist.prodR[r] = inR.map(pr).sort(asc);
    const inFM = players.filter((p) => p.ruolo === r && p.q > 0 && p.nomeCompleto && conStat(p));
    dist.prodFM[r] = inFM.map(pr).sort(asc);
    dist.qFM[r] = inFM.map((p) => p.q).sort(asc);
    const same = players.filter((p) => p.ruolo === r && p.rFc === r && (p.fvm ?? 0) > 0 && p.q > 0 && p.nomeCompleto);
    fvm[r] = ols(same.map((p) => Math.sqrt(p.fvm!)), same.map((p) => p.q));
    const withProd = players.filter((p) => p.ruolo === r && p.q > 0 && p.nomeCompleto && (p.pv > 0 || p.ppv > 0));
    prod[r] = ols(withProd.map((p) => { const s = stat(p); return s.tit * s.fmb; }), withProd.map((p) => p.q));
  }
  return { bonusMantra, rigRate, rigTeam, fvm, prod, dist };
}

/**
 * Quotazione da FVM nel ruolo FantaMaster.
 * - Stesso ruolo nelle due fonti: q ≈ a + b·√FVM (regressione per ruolo).
 * - Ruolo diverso: l'FVM dice quanto rende rispetto ai giocatori del suo ruolo Fantacalcio.it;
 *   quel rendimento viene poi confrontato con i giocatori del ruolo FantaMaster e prende la quotazione
 *   della stessa posizione. Un "simil Soulé" (attaccante per Fantacalcio.it, centrocampista per
 *   FantaMaster) rende come un buon attaccante, quindi è tra i migliori centrocampisti: vale di più.
 */
export function qDaFvm(p: Player, cal: Calibrazione): number | null {
  if (!p.fvm || p.fvm <= 0) return null;
  const R = (['P', 'D', 'C', 'A'] as const).includes(p.rFc as Ruolo) ? (p.rFc as Ruolo) : p.ruolo;
  if (R === p.ruolo) {
    const [a, b] = cal.fvm[R];
    return b ? Math.max(1, a + b * Math.sqrt(p.fvm)) : null;
  }
  const d = cal.dist;
  if (d.fvmR[R].length < 10 || d.prodFM[p.ruolo].length < 10) return null;
  const produzione = quantile(d.prodR[R], cdf(d.fvmR[R], p.fvm));
  return Math.max(1, quantile(d.qFM[p.ruolo], cdf(d.prodFM[p.ruolo], produzione)));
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
  ceduto: { stay1: 0, stayAll: 1, al: 1 },
  estero: { stay1: 0.75, stayAll: 1, al: 1 },
  trattativa: { stay1: 0.4, stayAll: 1, al: 1 },
  serieA: { stay1: 1, stayAll: 1, al: 0.5 },
  rinnovato: { stay1: 1, stayAll: 1.03, al: 1 },
};

export interface Ctx {
  S: Settings;
  R: Record<Ruolo, number>;
  cal?: Calibrazione;
  /** Forma dai voti delle ultime giornate importate (rapporto grezzo, es. 0.12 = +12%). */
  formaVoti?: Record<string, number>;
}

export type FonteForma = 'manuale' | 'voti' | 'stagione' | null;

/** Forma: manuale (prevale) → voti delle ultime giornate → stagione in corso vs scorsa. */
export function formaDi(p: Player, adj: PlayerAdj | undefined, S: Settings, formaVoti?: Record<string, number>): { forma: number; fonte: FonteForma; grezza: number } {
  if (adj?.forma != null && adj.forma !== 0) return { forma: adj.forma, fonte: 'manuale', grezza: adj.forma };
  let raw: number | null = formaVoti?.[p.nome] ?? null;
  let fonte: FonteForma = raw != null ? 'voti' : null;
  if (raw == null && S.formaAuto && p.pv >= 4 && p.fm > 0) {
    // fantamedia di quest'anno rispetto alla scorsa (o alla media del ruolo), pesata sulle partite giocate
    const rif = p.ppv >= 10 && p.pfm > 0 ? p.pfm : FB[p.ruolo];
    raw = (p.fm / rif - 1) * (p.pv / (p.pv + 6));
    fonte = 'stagione';
  }
  if (raw == null) return { forma: 0, fonte: null, grezza: 0 };
  const f = Math.max(-S.formaMax, Math.min(S.formaMax, S.formaPeso * raw));
  return { forma: f, fonte, grezza: raw };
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
  /** Forma applicata alla stagione in corso e da dove viene. */
  forma: number;
  fonteForma: FonteForma;
  /** Quotazione usata: Fantacalcio-Online, da FVM (convertita nel ruolo FantaMaster) e mix. */
  qFco: number;
  qFvm: number | null;
  qMix: number;
  /** Bonus modificatore difesa per stagione (scala quotazione), 0 se non P/D o disattivato. */
  bonusMod: number;
  /** Parte del valore dovuta al modificatore difesa. */
  modPart: number;
  eta: number;
  stat: StatResult;
}

export function breakdown(p: Player, d: number, adj: PlayerAdj | undefined, { S, R, cal, formaVoti }: Ctx): Breakdown {
  const a = p.eta ?? 24;
  const shift = p.ruolo === 'P' ? S.gkShift : 0;
  const mm = (x: number) => m(x - shift);
  const st0 = stat(p, { inj: adj?.inj, tit: adj?.tit, S, cal });
  const mk = MERCATO[adj?.mercato ?? 'nessuna'];
  const fo = formaDi(p, adj, S, formaVoti);
  const qFvm = S.wF > 0 && cal ? qDaFvm(p, cal) : null;
  const qMix = qFvm != null && p.nomeCompleto ? (1 - S.wF) * p.q + S.wF * qFvm : qFvm ?? p.q;
  const q = qMix * (1 + (adj?.k ?? 0));
  if (adj?.mercato === 'ceduto') {
    // ha lasciato la Serie A: il proprietario incassa la quotazione FantaMaster piena
    const v = S.c * p.qf;
    return { value: v, perf: 0, exit: v, residual: 0, floor: 0.5 * S.c * p.qf, pExit: 1, perf0: 0, forma: 0, fonteForma: null, qFco: p.q, qFvm, qMix, bonusMod: 0, modPart: 0, eta: a, stat: st0 };
  }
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
    if (t === 0) perf *= 1 + fo.forma;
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
    forma: fo.forma,
    fonteForma: fo.fonte,
    qFco: p.q,
    qFvm,
    qMix,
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
  cal: Calibrazione;
  formaVoti: Record<string, number>;
  players: Player[];
  byName: Map<string, Player>;
  owners: Owners;
  adj: Record<string, PlayerAdj>;
  S: Settings;
  R: Record<Ruolo, number>;
}

export function makeUniverse(players: Player[], owners: Owners, adj: Record<string, PlayerAdj>, S: Settings, formaVoti: Record<string, number> = {}): Universe {
  return {
    players,
    byName: new Map(players.map((p) => [p.nome, p])),
    owners,
    adj,
    S,
    R: replacement(players, owners, S.rp),
    cal: calibraCached(players),
    formaVoti,
  };
}

const calCache = new WeakMap<Player[], Calibrazione>();
function calibraCached(players: Player[]): Calibrazione {
  let c = calCache.get(players);
  if (!c) calCache.set(players, (c = calibra(players)));
  return c;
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
