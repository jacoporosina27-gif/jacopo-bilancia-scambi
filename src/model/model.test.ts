import { describe, expect, it } from 'vitest';
import { BASE_PLAYERS, BASE_ROSE, SCAMBI_STORICI } from '../data/base';
import { defaultSettings, makeUniverse, sideValue, stat, value, breakdown } from './model';
import type { PlayerAdj, Settings } from './types';

const squadre = [...new Set(BASE_PLAYERS.map((p) => p.squadra))];
const uni = (patch: Partial<Settings> = {}, adj: Record<string, PlayerAdj> = {}) =>
  makeUniverse(BASE_PLAYERS, BASE_ROSE.owners, adj, { ...defaultSettings(squadre), ...patch });
const P = (n: string) => {
  const p = BASE_PLAYERS.find((x) => x.nome === n);
  if (!p) throw new Error('manca ' + n);
  return p;
};

describe('dati', () => {
  it('tutti i giocatori delle rose sono nel listone', () => {
    const names = new Set(BASE_PLAYERS.map((p) => p.nome));
    expect(Object.keys(BASE_ROSE.owners).filter((n) => !names.has(n))).toEqual([]);
    expect(Object.keys(BASE_ROSE.owners)).toHaveLength(300);
    expect(BASE_ROSE.teams).toHaveLength(10);
  });
  it('gli scambi storici referenziano giocatori esistenti', () => {
    for (const t of SCAMBI_STORICI)
      for (const it of [...t.itemsA, ...t.itemsB]) if (it.t === 'g') expect(P(it.n)).toBeTruthy();
  });
});

describe('scambi storici = prototipo (±1)', () => {
  const ref05 = [[94, 99], [39, 20], [48, 76], [62, 70], [48, 58], [54, 60]];
  const ref0 = [[96, 97], [38, 19], [49, 78], [66, 70], [49, 57], [50, 60]];
  for (const [al, ref] of [[0.5, ref05], [0, ref0]] as const) {
    it(`al = ${al}`, () => {
      const u = uni({ al });
      SCAMBI_STORICI.forEach((t, i) => {
        const va = sideValue(u, t.itemsA, u.S.dB);
        const vb = sideValue(u, t.itemsB, u.S.dA);
        expect(Math.abs(va - ref[i][0]), `${t.testo} A=${va.toFixed(1)}`).toBeLessThanOrEqual(1);
        expect(Math.abs(vb - ref[i][1]), `${t.testo} B=${vb.toFixed(1)}`).toBeLessThanOrEqual(1);
      });
    });
  }
});

describe('Martinez L e infortuni', () => {
  it('titolarità 58% → 95% con 6 giornate saltate, e il valore sale', () => {
    const p = P('Martinez L');
    expect(stat(p, 0).tit).toBeCloseTo(0.58, 2);
    expect(stat(p, 6).tit).toBeCloseTo(0.95, 2);
    const u = uni();
    expect(value(p, 0.8, { inj: 6 }, u)).toBeGreaterThan(value(p, 0.8, {}, u));
  });
});

describe('proprietà del modello', () => {
  const u = uni();
  it('valore mai sotto 0.5 × c × qf', () => {
    for (const p of BASE_PLAYERS) {
      for (const adj of [{}, { loan: true }, { k: -0.3 }, { mercato: 'trattativa' as const }])
        expect(value(p, 0.8, adj, u)).toBeGreaterThanOrEqual(0.5 * u.S.c * p.qf - 1e-9);
    }
  });
  it('il flag prestito da estero abbassa il valore', () => {
    for (const n of ['Malen', 'Pinamonti', 'Zhegrova', 'Ramon J'])
      expect(value(P(n), 0.8, { loan: true }, u)).toBeLessThan(value(P(n), 0.8, {}, u));
  });
  it('il rischio retrocessione abbassa il valore', () => {
    const p = P('Pinamonti');
    const safe = uni({ rel: { ...u.S.rel, [p.squadra]: 0 } });
    const risky = uni({ rel: { ...u.S.rel, [p.squadra]: 0.5 } });
    expect(value(p, 0.8, {}, risky)).toBeLessThan(value(p, 0.8, {}, safe));
  });
  it('la correzione manuale k sposta il valore nella direzione giusta', () => {
    const p = P('Malen');
    expect(value(p, 0.8, { k: 0.2 }, u)).toBeGreaterThan(value(p, 0.8, {}, u));
    expect(value(p, 0.8, { k: -0.2 }, u)).toBeLessThan(value(p, 0.8, {}, u));
  });
  it('opzione portieri: con la curva spostata un portiere di 33 anni vale di più', () => {
    const p = P('Skorupski');
    const gk = uni({ gkShift: 2 });
    expect(breakdown(p, 0.8, {}, gk).value).toBeGreaterThan(breakdown(p, 0.8, {}, u).value);
  });
});
