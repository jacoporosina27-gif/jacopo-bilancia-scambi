/**
 * Proiezione della classifica: porta in TypeScript riferimento/simulazione_classifica.py.
 * Ogni giornata, per ogni squadra: ogni giocatore è disponibile con probabilità = titolarità;
 * si sceglie il modulo con il punteggio atteso migliore (modificatore difesa compreso);
 * voto ≈ media voto + rumore (arrotondato a 0,5), fantavoto = voto + (fantamedia − media voto) + rumore bonus.
 */
import { golDa, modificatore, parseModulo, REGOLE_DEFAULT, type Regole } from '../model/regole';
import type { Ruolo } from '../model/types';

export interface SimPlayer {
  ruolo: Ruolo;
  /** fantamedia stimata */
  fm: number;
  /** media voto stimata */
  mv: number;
  /** probabilità di giocare */
  tit: number;
}

export interface SimTeam {
  nome: string;
  giocatori: SimPlayer[];
  punti: number;
  fantapunti: number;
}

export interface SimInput {
  squadre: SimTeam[];
  /** giornate già giocate */
  giocate: number;
  totaleGiornate?: number;
  /** calendario reale: giornata → [casa, trasferta][] (facoltativo) */
  calendario?: Record<number, [string, string][]> | null;
  regole?: Regole;
  run?: number;
  seed?: number;
  /** modificatore difesa attivo */
  mod?: boolean;
}

export interface SimTeamResult {
  nome: string;
  punti: number;
  p10: number;
  p90: number;
  vittoria: number;
  top3: number;
  ultimo: number;
  /** media fantapunti per giornata simulata */
  media: number;
  /** bonus difesa medio per giornata */
  bonusDifesa: number;
  moduli: Record<string, number>;
  /** distribuzione delle posizioni finali (0 = primo) */
  posizioni: number[];
}

const SD: Record<Ruolo, number> = { P: 0.6, D: 0.5, C: 0.5, A: 0.6 };
const BSD: Record<Ruolo, number> = { P: 0.8, D: 0.9, C: 1.1, A: 1.8 };

/** Generatore pseudo-casuale con seed (mulberry32) + normale (Box–Muller). */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare: number | null = null;
  const normal = (sd: number) => {
    if (spare != null) { const s = spare; spare = null; return s * sd; }
    let u = 0;
    while (u === 0) u = next();
    const v = next();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v) * sd;
  };
  return { next, normal };
}

const percentile = (sorted: number[], p: number) => {
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo);
};

/** Girone all'italiana (metodo del cerchio), dopo aver mescolato le squadre. */
function roundRobin(teams: number[], R: ReturnType<typeof rng>): [number, number][][] {
  const ts = [...teams];
  for (let i = ts.length - 1; i > 0; i--) { const j = Math.floor(R.next() * (i + 1)); [ts[i], ts[j]] = [ts[j], ts[i]]; }
  if (ts.length % 2) ts.push(-1);
  const n = ts.length;
  const rounds: [number, number][][] = [];
  let cur = ts;
  for (let r = 0; r < n - 1; r++) {
    const round: [number, number][] = [];
    for (let i = 0; i < n / 2; i++) if (cur[i] >= 0 && cur[n - 1 - i] >= 0) round.push([cur[i], cur[n - 1 - i]]);
    rounds.push(round);
    cur = [cur[0], cur[n - 1], ...cur.slice(1, n - 1)];
  }
  return rounds;
}

export function simula(input: SimInput): SimTeamResult[] {
  const regole = input.regole ?? REGOLE_DEFAULT;
  const NS = input.run ?? 3000;
  const usemod = input.mod ?? true;
  const R = rng(input.seed ?? 11);
  const T = input.squadre;
  const nT = T.length;
  const tot = input.totaleGiornate ?? 2 * 19;
  const G = Math.max(0, tot - input.giocate);
  const moduli = regole.moduli.map((m) => [m, parseModulo(m)] as const).filter((x): x is readonly [string, [number, number, number]] => !!x[1]);
  const idx = new Map(T.map((t, i) => [t.nome, i]));
  const byRuolo = T.map((t) => ({
    P: t.giocatori.filter((p) => p.ruolo === 'P'),
    D: t.giocatori.filter((p) => p.ruolo === 'D'),
    C: t.giocatori.filter((p) => p.ruolo === 'C'),
    A: t.giocatori.filter((p) => p.ruolo === 'A'),
  }));
  const minD = regole.mod.minDifensori;

  const pts: number[][] = T.map(() => []);
  const pos: number[][] = T.map(() => new Array(nT).fill(0));
  const formCount: Record<string, number>[] = T.map(() => ({}));
  const avgSum = new Float64Array(nT);
  const modSum = new Float64Array(nT);
  const nGames = new Float64Array(nT);

  const byFm = (a: SimPlayer, b: SimPlayer) => b.fm - a.fm || b.mv - a.mv;
  const giornata = (t: number): number => {
    const r = byRuolo[t];
    const av = {
      P: r.P.filter((p) => R.next() < p.tit).sort(byFm),
      D: r.D.filter((p) => R.next() < p.tit).sort(byFm),
      C: r.C.filter((p) => R.next() < p.tit).sort(byFm),
      A: r.A.filter((p) => R.next() < p.tit).sort(byFm),
    };
    let best: { e: number; k: string; sel: SimPlayer[]; nd: number } | null = null;
    for (const [k, [d, c, a]] of moduli) {
      const D = av.D.slice(0, d);
      const sel = [...av.P.slice(0, 1), ...D, ...av.C.slice(0, c), ...av.A.slice(0, a)];
      let e = sel.reduce((s, x) => s + x.fm, 0) - 6 * (11 - sel.length);
      if (usemod && D.length >= minD && av.P.length) {
        const top = D.map((x) => x.mv).sort((x, y) => y - x).slice(0, 3);
        const media = (top.reduce((s, x) => s + x, 0) + av.P[0].mv) / 4;
        e += modificatore(Math.round(media * 4) / 4, regole.mod);
      }
      if (!best || e > best.e) best = { e, k, sel, nd: D.length };
    }
    const { k, sel, nd } = best!;
    let score = 0;
    let gk: number | null = null;
    const dv: number[] = [];
    for (const p of sel) {
      const v = Math.round((p.mv + R.normal(SD[p.ruolo])) * 2) / 2;
      score += v + (p.fm - p.mv) + R.normal(BSD[p.ruolo]);
      if (p.ruolo === 'P') gk = v;
      else if (p.ruolo === 'D') dv.push(v);
    }
    let mod = 0;
    if (usemod && nd >= minD && gk != null) {
      const top = dv.sort((x, y) => y - x).slice(0, 3);
      mod = modificatore((top.reduce((s, x) => s + x, 0) + gk) / 4, regole.mod);
    }
    formCount[t][k] = (formCount[t][k] ?? 0) + 1;
    avgSum[t] += score + mod;
    modSum[t] += mod;
    nGames[t]++;
    return score + mod;
  };

  const calendar = (g: number, rr: [number, number][][]): [number, number][] => {
    const real = input.calendario?.[input.giocate + g + 1];
    if (real) return real.map(([a, b]) => [idx.get(a) ?? -1, idx.get(b) ?? -1] as [number, number]).filter(([a, b]) => a >= 0 && b >= 0);
    return rr[g % rr.length];
  };

  const all = T.map((_, i) => i);
  for (let s = 0; s < NS; s++) {
    const rr = roundRobin(all, R);
    const P = T.map((t) => t.punti);
    const F = T.map((t) => t.fantapunti);
    for (let g = 0; g < G; g++) {
      for (const [a, b] of calendar(g, rr)) {
        const sa = giornata(a);
        const sb = giornata(b);
        F[a] += sa;
        F[b] += sb;
        const ga = golDa(sa, regole.gol);
        const gb = golDa(sb, regole.gol);
        if (ga > gb) { P[a] += regole.punti.v; P[b] += regole.punti.s; }
        else if (gb > ga) { P[b] += regole.punti.v; P[a] += regole.punti.s; }
        else { P[a] += regole.punti.p; P[b] += regole.punti.p; }
      }
    }
    const order = [...all].sort((x, y) => P[y] - P[x] || F[y] - F[x]);
    order.forEach((t, i) => pos[t][i]++);
    all.forEach((t) => pts[t].push(P[t]));
  }

  return T.map((t, i) => {
    const sorted = [...pts[i]].sort((a, b) => a - b);
    const n = nGames[i] || 1;
    const fc = Object.entries(formCount[i]).sort((a, b) => b[1] - a[1]);
    return {
      nome: t.nome,
      punti: sorted.reduce((a, b) => a + b, 0) / NS,
      p10: Math.floor(percentile(sorted, 0.1)),
      p90: Math.floor(percentile(sorted, 0.9)),
      vittoria: pos[i][0] / NS,
      top3: (pos[i][0] + pos[i][1] + pos[i][2]) / NS,
      ultimo: pos[i][nT - 1] / NS,
      media: avgSum[i] / n,
      bonusDifesa: modSum[i] / n,
      moduli: Object.fromEntries(fc.map(([k, v]) => [k, v / n])),
      posizioni: pos[i].map((x) => x / NS),
    };
  }).sort((a, b) => b.punti - a.punti);
}
