import { describe, expect, it } from 'vitest';
import ref from '../../riferimento/valori_attesi.json';
import { BASE_CLASSIFICA, BASE_PLAYERS, BASE_ROSE } from '../data/base';
import { REGOLE_DEFAULT } from '../model/regole';
import { buildSimInput } from './input';
import { simula } from './simula';

describe('proiezione della classifica (seed fisso, 3000 run)', () => {
  const t0 = Date.now();
  const res = simula(buildSimInput({ players: BASE_PLAYERS, rose: BASE_ROSE, adj: {}, classifica: BASE_CLASSIFICA, calendario: null, regole: REGOLE_DEFAULT, run: 3000, seed: 11 }));
  const ms = Date.now() - t0;
  const atteso = (ref as { squadre: Record<string, { pts: number; win: number; avg: number; mod: number }> }).squadre;

  it('punti attesi entro ±3 dalla simulazione di riferimento', () => {
    console.log(`simulazione in ${ms} ms`);
    for (const r of res) console.log(`${r.nome.padEnd(32)} ${r.punti.toFixed(1)} (rif. ${atteso[r.nome].pts}) vitt. ${(r.vittoria * 100).toFixed(1)}% media ${r.media.toFixed(1)} mod ${r.bonusDifesa.toFixed(2)} ${JSON.stringify(Object.fromEntries(Object.entries(r.moduli).map(([k, v]) => [k, Math.round(v * 100)])))}`);
    for (const r of res) expect(Math.abs(r.punti - atteso[r.nome].pts), r.nome).toBeLessThanOrEqual(3);
  });

  it('Rosina Kings favorita (≈ 67% di vittoria)', () => {
    expect(res[0].nome).toBe('Rosina Kings');
    expect(Math.abs(res[0].vittoria * 100 - 66)).toBeLessThan(10);
  });

  it('con il modificatore il 3-4-3 è scelto meno del 15% delle volte da tutte le squadre', () => {
    for (const r of res) expect(r.moduli['3-4-3'] ?? 0, r.nome).toBeLessThan(0.15);
  });

  it('senza modificatore il bonus difesa è zero', () => {
    const off = simula(buildSimInput({ players: BASE_PLAYERS, rose: BASE_ROSE, adj: {}, classifica: BASE_CLASSIFICA, calendario: null, regole: REGOLE_DEFAULT, run: 50, seed: 1, mod: false }));
    for (const r of off) expect(r.bonusDifesa).toBe(0);
  });
});
