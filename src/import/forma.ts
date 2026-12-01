import type { Player } from '../model/types';
import type { StatRow, VotoRow } from './parsers';
import { matchStatRows } from './stats';

/** Voti importati: giornata → nome giocatore → fantavoto */
export type VotiGiornate = Record<number, Record<string, number>>;

export function attachVoti(rows: VotoRow[], players: Player[]): { voti: Record<string, number>; orfani: VotoRow[] } {
  const asStat: StatRow[] = rows.map((r) => ({ id: '', nome: r.nome, squadra: r.squadra, r: '', rm: '', pv: 1, mv: r.voto, fm: r.fv, gf: 0, ass: 0, rc: 0, rpiu: 0, rmeno: 0 }));
  const m = matchStatRows(asStat, players);
  const voti: Record<string, number> = {};
  const used = new Set<StatRow>();
  for (const [n, r] of m) {
    voti[n] = r.fm;
    used.add(r);
  }
  return { voti, orfani: rows.filter((_, i) => !used.has(asStat[i])) };
}

export const FORMA_MAX = 0.15;

/**
 * Forma: fantamedia delle ultime 5 giornate importate (in cui ha preso voto, almeno 3)
 * rispetto alla fantamedia stagionale; effetto limitato a ±15%.
 */
export function formaGiocatori(voti: VotiGiornate, players: Player[]): Record<string, number> {
  const giornate = Object.keys(voti).map(Number).sort((a, b) => b - a).slice(0, 5);
  const out: Record<string, number> = {};
  if (!giornate.length) return out;
  for (const p of players) {
    const v = giornate.map((g) => voti[g][p.nome]).filter((x): x is number => x != null);
    if (v.length < 3) continue;
    const all = Object.values(voti).map((g) => g[p.nome]).filter((x): x is number => x != null);
    const stag = p.fm > 0 ? p.fm : all.reduce((a, b) => a + b, 0) / all.length;
    if (!stag) continue;
    const last5 = v.reduce((a, b) => a + b, 0) / v.length;
    const f = Math.max(-FORMA_MAX, Math.min(FORMA_MAX, last5 / stag - 1));
    if (Math.abs(f) >= 0.005) out[p.nome] = Math.round(f * 1000) / 1000;
  }
  return out;
}
