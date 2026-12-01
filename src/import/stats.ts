import type { Player } from '../model/types';
import type { StatRow } from './parsers';
import { EMPTY_STATS, norm, splitFco, splitFm, type Stats } from './listone';

/** "Paz N." → base "Paz", iniziale "N" */
function splitStat(nome: string) {
  return splitFm(nome.replace(/\./g, '').trim());
}

const toks = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’`.]/g, '').split(/[\s-]+/).filter(Boolean);

/**
 * Somiglianza tra il nome di una riga di statistiche ("Martinez L.", "Floriani Mussolini") e un giocatore.
 * Usa il nome completo FCO (cognome + nome) e, in alternativa, il nome FantaMaster.
 */
export function statScore(row: StatRow, p: Player): number {
  const { base, iniziale } = splitStat(row.nome);
  const a = norm(base);
  let best = 0;
  // 1) contro il nome completo FCO
  if (p.nomeCompleto) {
    const { cognome, nome } = splitFco(p.nomeCompleto);
    const b = norm(cognome);
    let s = 0;
    if (a === b) s = 100;
    else if (a === norm(p.nomeCompleto)) s = 95;
    else if (toks(base).length && toks(base).every((t) => toks(p.nomeCompleto).includes(t))) s = 85;
    else if (toks(cognome).includes(a) && a.length >= 3) s = 75;
    else if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) s = 60;
    if (s && iniziale) {
      const ini = norm(iniziale);
      const altri = toks(p.nomeCompleto).filter((t) => !toks(base).includes(t));
      if (norm(nome).startsWith(ini)) s += 15;
      else if (!norm(nome) && altri.some((t) => t.startsWith(ini))) s += 10; // "NUNO TAVARES" ↔ "Tavares N."
      else s -= 30;
    }
    best = Math.max(best, s);
  }
  // 2) contro il nome FantaMaster
  const fm = splitFm(p.nome);
  const c = norm(fm.base);
  let s = 0;
  if (a === c) s = 98;
  else if (toks(base).length > 1 && toks(fm.base).every((t) => toks(base).includes(t))) s = 80; // "Robinho Junior" ↔ "Robinho J"
  else if (a.length >= 4 && c.length >= 4 && (a.startsWith(c) || c.startsWith(a))) s = 60;
  if (s && iniziale && fm.iniziale) s += norm(fm.iniziale)[0] === norm(iniziale)[0] ? 10 : -30;
  return Math.max(best, s);
}

/** Abbina le righe di statistiche ai giocatori della stessa squadra (assegnazione greedy per punteggio). */
export function matchStatRows(rows: StatRow[], players: Player[], sameTeam = true): Map<string, StatRow> {
  const out = new Map<string, StatRow>();
  const used = new Set<StatRow>();
  const cand: { p: string; r: StatRow; s: number }[] = [];
  const byTeam = new Map<string, StatRow[]>();
  for (const r of rows) byTeam.set(r.squadra, [...(byTeam.get(r.squadra) ?? []), r]);
  for (const p of players) {
    for (const r of sameTeam ? byTeam.get(p.squadra) ?? [] : rows) {
      const s = statScore(r, p);
      if (s >= (sameTeam ? 60 : 100)) cand.push({ p: p.nome, r, s });
    }
  }
  cand.sort((x, y) => y.s - x.s);
  for (const c of cand) {
    if (out.has(c.p) || used.has(c.r)) continue;
    out.set(c.p, c.r);
    used.add(c.r);
  }
  return out;
}

export interface StatsBuild {
  stats: Record<string, Stats>;
  /** giocatori del listone senza riga nella stagione in corso */
  senzaStat: string[];
  /** righe di statistiche non abbinate a nessun giocatore */
  righeOrfane: StatRow[];
}

/**
 * Costruisce le statistiche per giocatore.
 * - stagione in corso: per squadra + cognome
 * - stagione precedente: per Id Fantacalcio (stesso tra stagioni), poi per nome in qualunque squadra
 * - g = partite giocate dalla squadra = max Pv tra i giocatori di quella squadra
 */
export function buildStats(players: Player[], current: StatRow[], previous: StatRow[] | null, prevStats: Record<string, Stats> = {}): StatsBuild {
  const cur = matchStatRows(current, players);
  const g = new Map<string, number>();
  for (const r of current) g.set(r.squadra, Math.max(g.get(r.squadra) ?? 0, r.pv));
  const prevById = new Map((previous ?? []).map((r) => [r.id, r]));
  const prevMatch = new Map<string, StatRow>();
  if (previous) {
    // solo per Id: chi non ha una riga nella stagione in corso non viene agganciato per nome
    // (evita omonimi tra squadre diverse)
    for (const p of players) {
      const id = cur.get(p.nome)?.id ?? prevStats[p.nome]?.fcId;
      const r = id ? prevById.get(id) : undefined;
      if (r) prevMatch.set(p.nome, r);
    }
  }
  const stats: Record<string, Stats> = {};
  for (const p of players) {
    const c = cur.get(p.nome);
    const old = prevStats[p.nome] ?? EMPTY_STATS;
    const pr = previous ? prevMatch.get(p.nome) : undefined;
    stats[p.nome] = {
      ...old,
      rm: c?.rm || pr?.rm || old.rm,
      gol: c?.gf ?? 0,
      ass: c?.ass ?? 0,
      rc: c?.rc ?? 0,
      rpiu: c?.rpiu ?? 0,
      rmeno: c?.rmeno ?? 0,
      prc: previous ? pr?.rc ?? 0 : old.prc,
      prpiu: previous ? pr?.rpiu ?? 0 : old.prpiu,
      prmeno: previous ? pr?.rmeno ?? 0 : old.prmeno,
      fcId: c?.id ?? pr?.id ?? old.fcId,
      pv: c?.pv ?? 0,
      g: g.get(p.squadra) ?? 0,
      fm: c?.fm ?? 0,
      mv: c?.mv ?? 0,
      ppv: previous ? pr?.pv ?? 0 : old.ppv,
      pfm: previous ? pr?.fm ?? 0 : old.pfm,
      pmv: previous ? pr?.mv ?? 0 : old.pmv,
    };
  }
  const usedRows = new Set(cur.values());
  return {
    stats,
    senzaStat: players.filter((p) => !cur.has(p.nome)).map((p) => p.nome),
    righeOrfane: current.filter((r) => !usedRows.has(r)),
  };
}

/** Riaggancia la stagione precedente per Id alle statistiche già presenti. */
export function relinkPrevious(stats: Record<string, Stats>, previous: StatRow[]): Record<string, Stats> {
  const byId = new Map(previous.map((r) => [r.id, r]));
  const out: Record<string, Stats> = {};
  for (const [n, s] of Object.entries(stats)) {
    const r = s.fcId ? byId.get(s.fcId) : undefined;
    out[n] = { ...s, ppv: r?.pv ?? 0, pfm: r?.fm ?? 0, pmv: r?.mv ?? 0, prc: r?.rc ?? 0, prpiu: r?.rpiu ?? 0, prmeno: r?.rmeno ?? 0, rm: s.rm || r?.rm };
  }
  return out;
}

/**
 * Aggancia le quotazioni Fantacalcio.it (FVM) ai giocatori: per Id Fantacalcio, poi per squadra + cognome.
 * Restituisce le statistiche aggiornate e i giocatori in rosa che risultano ceduti.
 */
export function attachFcit(players: Player[], stats: Record<string, Stats>, rows: import('./parsers').FcitRow[]) {
  const byId = new Map(rows.filter((r) => r.id).map((r) => [r.id, r]));
  const out: Record<string, Stats> = {};
  const left: Player[] = [];
  const found = new Map<string, import('./parsers').FcitRow>();
  for (const p of players) {
    const id = stats[p.nome]?.fcId;
    const r = id ? byId.get(id) : undefined;
    if (r) found.set(p.nome, r);
    // se ha già un Id e non compare tra le quotazioni, non lo si cerca per nome (eviterebbe omonimi)
    else if (!id) left.push(p);
  }
  const used = new Set([...found.values()]);
  const asStat: StatRow[] = rows.filter((r) => !used.has(r)).map((r) => ({ id: r.id, nome: r.nome, squadra: r.squadra, r: r.r, rm: r.rm, pv: 0, mv: 0, fm: 0, gf: 0, ass: 0, rc: 0, rpiu: 0, rmeno: 0 }));
  const byName = matchStatRows(asStat, left);
  const back = new Map(asStat.map((s, i) => [s, rows.filter((r) => !used.has(r))[i]]));
  for (const [n, s] of byName) found.set(n, back.get(s)!);
  for (const p of players) {
    const old = stats[p.nome] ?? EMPTY_STATS;
    const r = found.get(p.nome);
    out[p.nome] = { ...old, fvm: r?.fvm ?? 0, qtA: r?.qtA ?? 0, rFc: r?.r ?? '', rm: old.rm || r?.rm, ceduto: r?.ceduto ?? false, fcId: old.fcId || r?.id || '' };
  }
  return { stats: out, abbinati: found.size, senza: players.filter((p) => !found.has(p.nome)).map((p) => p.nome) };
}
