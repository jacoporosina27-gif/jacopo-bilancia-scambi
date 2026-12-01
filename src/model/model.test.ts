import { describe, expect, it } from 'vitest';
import { BASE_PLAYERS, BASE_ROSE, SCAMBI_STORICI } from '../data/base';
import { defaultSettings, LEGACY, makeUniverse, sideValue, stat, value, breakdown } from './model';
import type { PlayerAdj, Settings } from './types';
import { modificatore, modificatoreSquadra, golDa } from './regole';
import fs from 'node:fs';
import Papa from 'papaparse';

const squadre = [...new Set(BASE_PLAYERS.map((p) => p.squadra))];
// I valori del prototipo sono senza modificatore difesa e senza le correzioni nuove (FVM, bonus, rigori…):
// i test di parità usano le impostazioni LEGACY.
const uni = (patch: Partial<Settings> = {}, adj: Record<string, PlayerAdj> = {}) =>
  makeUniverse(BASE_PLAYERS, BASE_ROSE.owners, adj, { ...defaultSettings(squadre), ...LEGACY, ...patch });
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

describe('modificatore difesa', () => {
  it('fasce della lega', () => {
    const casi: [number, number][] = [[5.9, 0], [6, 1], [6.1, 2], [6.25, 2], [6.5, 3], [6.6, 4], [6.75, 4], [7, 5], [7.1, 6], [8, 6]];
    for (const [m, b] of casi) expect(modificatore(m), `media ${m}`).toBe(b);
  });
  it('nessun bonus con 3 difensori o senza portiere', () => {
    expect(modificatoreSquadra(7, [7, 7, 7])).toBe(0);
    expect(modificatoreSquadra(null, [7, 7, 7, 7])).toBe(0);
    expect(modificatoreSquadra(7, [7, 7, 7, 4])).toBe(5); // conta solo i 3 migliori
  });
  it('gol a soglie 66 e +1 ogni 4', () => {
    expect([65.5, 66, 69.5, 70, 74, 78].map((x) => golDa(x))).toEqual([0, 1, 1, 2, 3, 4]);
  });
  it('media voto stimata = colonna mv_stimata del listone', () => {
    const csv = Papa.parse<Record<string, string>>(fs.readFileSync('dati/giocatori_serie_a_2026_27.csv', 'utf8'), { header: true, skipEmptyLines: true }).data;
    const wrong: string[] = [];
    for (const r of csv) {
      const p = BASE_PLAYERS.find((x) => x.nome === (r.nome || x.nome) && x.nomeCompleto === r.nome_completo) ?? BASE_PLAYERS.find((x) => x.nome === r.nome);
      if (!p) continue;
      const s = stat(p);
      if (Math.abs(s.mvb - +r.mv_stimata) > 0.006 || Math.abs(s.fmb - +r.fm_stimata) > 0.006) wrong.push(`${p.nome} ${s.mvb.toFixed(2)}/${r.mv_stimata} ${s.fmb.toFixed(2)}/${r.fm_stimata}`);
    }
    expect(wrong).toEqual([]);
  });
  it('alza il valore di un difensore con media voto alta, non tocca gli attaccanti', () => {
    const on = uni({ modOn: true });
    const d = P('Bremer');
    expect(stat(d).mvb).toBeGreaterThan(6);
    expect(value(d, 0.8, {}, on)).toBeGreaterThan(value(d, 0.8, {}, uni()));
    expect(value(P('Malen'), 0.8, {}, on)).toBeCloseTo(value(P('Malen'), 0.8, {}, uni()), 6);
  });
  it('taratura con il modificatore: 4 scambi su 6 restano entro il 20%', () => {
    const on = uni({ modOn: true });
    const ok = SCAMBI_STORICI.filter((t) => {
      const va = sideValue(on, t.itemsA, 0.8);
      const vb = sideValue(on, t.itemsB, 0.8);
      return Math.abs(va - vb) / Math.max(va, vb) < 0.2;
    });
    expect(ok.length).toBe(4);
  });
});

describe('valori delle rose (foglio Valori_rose, senza modificatore)', () => {
  it('totali per squadra ±2', () => {
    const atteso: Record<string, number> = {
      'Rosina Kings': 1344, Dorniani: 1273, 'Municipio 6': 1207, 'F.C. Plantera esce solo di sera': 1154, 'S.S. Internationale Clique': 1101,
      Crimonese: 1041, 'CAMERA A FABRE-GAS': 1029, 'U.S.popi popi': 999, 'Tac fc': 966, 'MAINZ NA GIOIA': 942,
    };
    const u = uni();
    for (const [t, v] of Object.entries(atteso)) {
      const tot = BASE_PLAYERS.filter((p) => BASE_ROSE.owners[p.nome] === t).reduce((s, p) => s + value(p, 0.8, {}, u), 0);
      expect(Math.abs(tot - v), t).toBeLessThanOrEqual(2);
    }
  });
});
