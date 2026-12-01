import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { BASE_PLAYERS, BASE_ROSE } from '../data/base';
import { breakdown, defaultSettings, LEGACY, makeUniverse, qDaFvm, stat, value } from './model';
import type { Settings } from './types';
import { parseFcitWorkbook, readWorkbook } from '../import/parsers';

const sq = [...new Set(BASE_PLAYERS.map((p) => p.squadra))];
const U = (patch: Partial<Settings> = {}) => makeUniverse(BASE_PLAYERS, BASE_ROSE.owners, {}, { ...defaultSettings(sq), ...patch });
const P = (n: string) => BASE_PLAYERS.find((p) => p.nome === n)!;

describe('Da Cunha vs Zaccagni (analisi della lega)', () => {
  it('con il metodo del prototipo: 73 vs 64, 49 vs 47, 39 vs 37', () => {
    const v = (n: string, s: Partial<Settings>, d = 0.8) => Math.round(value(P(n), d, {}, U({ ...LEGACY, ...s })));
    expect([v('Da Cunha', {}), v('Zaccagni', {})]).toEqual([73, 64]);
    expect([v('Da Cunha', { N: 2 }), v('Zaccagni', { N: 2 })]).toEqual([49, 47]);
    expect([v('Da Cunha', { N: 2 }, 0.6), v('Zaccagni', { N: 2 }, 0.6)]).toEqual([39, 37]);
  });
  it('con le correzioni: Zaccagni davanti per chi vuole vincere subito, su 4 stagioni il vantaggio di Da Cunha si riduce', () => {
    const u = U();
    const now = U({ N: 2 });
    expect(value(P('Zaccagni'), 0.6, {}, now)).toBeGreaterThan(value(P('Da Cunha'), 0.6, {}, now));
    expect(breakdown(P('Zaccagni'), 0.8, {}, u).perf0).toBeGreaterThan(breakdown(P('Da Cunha'), 0.8, {}, u).perf0);
    const gap = value(P('Da Cunha'), 0.8, {}, u) - value(P('Zaccagni'), 0.8, {}, u);
    expect(gap).toBeLessThan(9);
  });
});

describe('bonus, rigori, ruolo Mantra', () => {
  const S = { bonusSep: true, rigOn: true, mantraOn: true, decayOn: true };
  const cal = U().cal;
  it('bonus di partenza per ruolo Mantra: punte e trequartisti più di mediani e centrali', () => {
    expect(cal.bonusMantra['Pc']).toBeGreaterThan(cal.bonusMantra['M']);
    expect(cal.bonusMantra['T']).toBeGreaterThan(cal.bonusMantra['M']);
    expect(cal.bonusMantra['E']).toBeGreaterThan(cal.bonusMantra['Dc']);
    expect(cal.bonusMantra['Por']).toBeLessThan(0);
  });
  it('rigorista: valore atteso dei rigori > 0 solo per chi li calcia', () => {
    expect(stat(P('Zaccagni'), { S, cal }).rig).toBeGreaterThan(0);
    expect(stat(P('Malen'), { S, cal }).rig).toBe(0);
    expect(stat(P('Varela G'), { S, cal }).rigShare).toBeGreaterThan(stat(P('Zaccagni'), { S, cal }).rigShare);
  });
  it('senza le opzioni stat() coincide con il prototipo', () => {
    for (const n of ['Martinez L', 'Zaccagni', 'Bremer']) {
      const a = stat(P(n));
      const b = stat(P(n), { S: { bonusSep: false, rigOn: false, mantraOn: false, decayOn: false }, cal });
      expect(b.fmb).toBeCloseTo(a.fmb, 10);
      expect(b.mvb).toBeCloseTo(a.mvb, 10);
    }
  });
  it('decadimento: la stagione scorsa pesa meno (Zaccagni, stagione scorsa negativa, sale)', () => {
    const off = stat(P('Zaccagni'), { S: { ...S, decayOn: false }, cal }).fmb;
    const on = stat(P('Zaccagni'), { S, cal }).fmb;
    expect(on).toBeGreaterThan(off);
  });
});

describe('FVM Fantacalcio.it nel ruolo FantaMaster', () => {
  const u = U();
  it('FVM abbinato a quasi tutto il listone, ruoli Fantacalcio.it solo informativi', () => {
    expect(BASE_PLAYERS.filter((p) => (p.fvm ?? 0) > 0).length).toBeGreaterThan(500);
    expect(P('Soule')).toMatchObject({ ruolo: 'C', rFc: 'A' }); // il ruolo resta quello FantaMaster
    expect(P('Zalewski')).toMatchObject({ ruolo: 'D', rFc: 'C' });
  });
  it('stesso ruolo: FVM più alto → quotazione più alta', () => {
    const q = (n: string) => qDaFvm(P(n), u.cal)!;
    expect(q('Malen')).toBeGreaterThan(q('Thuram'));
  });
  it('ruolo diverso: un “simil Soulé” (attaccante per Fantacalcio.it, centrocampista FantaMaster) vale di più come centrocampista', () => {
    const p = P('Soule');
    const comeC = qDaFvm(p, u.cal)!;
    const comeA = qDaFvm({ ...p, ruolo: 'A' }, u.cal)!; // se fosse attaccante anche per FantaMaster
    expect(comeC).toBeGreaterThan(comeA);
    expect(value(p, 0.8, {}, u)).toBeGreaterThan(value({ ...p, rFc: 'C', fvm: 0 }, 0.8, {}, U({ wF: 0 })) - 1);
  });
  it('wF = 0 → nessun effetto dell’FVM', () => {
    const p = P('Soule');
    expect(breakdown(p, 0.8, {}, U({ wF: 0 })).qMix).toBe(p.q);
  });
  it('import del file Fantacalcio.it: fogli Tutti e Ceduti', () => {
    const { rows, stagione } = parseFcitWorkbook(readWorkbook(fs.readFileSync('dati/fonti/quotazioni_fantacalcio_it_2026_27.xlsx')));
    expect(stagione).toBe('2026/27');
    expect(rows.filter((r) => !r.ceduto).length).toBe(542);
    expect(rows.filter((r) => r.ceduto).length).toBeGreaterThan(60);
    expect(rows.find((r) => r.nome === 'Malen')).toMatchObject({ fvm: 515, r: 'A', rm: 'Pc' });
  });
  it('ceduto all’estero (definitivo) vale la quotazione FantaMaster piena', () => {
    const p = P('Pinamonti');
    expect(value(p, 0.8, { mercato: 'ceduto' }, u)).toBe(u.S.c * p.qf);
  });
});

describe('forma attuale', () => {
  it('più peso alla forma: un giocatore in forma vale di più di prima', () => {
    const p = P('Malen');
    const conForma = U();
    const senza = U({ formaAuto: false });
    expect(breakdown(p, 0.8, {}, conForma).forma).toBeGreaterThan(0.1);
    expect(value(p, 0.8, {}, conForma)).toBeGreaterThan(value(p, 0.8, {}, senza));
  });
  it('limite massimo rispettato e forma manuale prevalente', () => {
    const u = U({ formaPeso: 10, formaMax: 0.3 });
    for (const n of ['Malen', 'Zaccagni', 'Da Cunha', 'Pinamonti']) expect(Math.abs(breakdown(P(n), 0.8, {}, u).forma)).toBeLessThanOrEqual(0.3 + 1e-9);
    expect(breakdown(P('Malen'), 0.8, { forma: -0.2 }, u)).toMatchObject({ forma: -0.2, fonteForma: 'manuale' });
  });
  it('i voti delle ultime giornate prevalgono sulla stima stagionale', () => {
    const u = makeUniverse(BASE_PLAYERS, BASE_ROSE.owners, {}, defaultSettings(sq), { Malen: -0.1 });
    expect(breakdown(P('Malen'), 0.8, {}, u)).toMatchObject({ forma: -0.2, fonteForma: 'voti' });
  });
});
