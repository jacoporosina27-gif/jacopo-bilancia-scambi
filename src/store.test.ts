import { describe, expect, it } from 'vitest';
import { draftOrder, pickTable } from './store';
import { BASE_CLASSIFICA } from './data/base';

describe('pick del draft', () => {
  it('ordine inverso alla classifica, parità decisa dai fantapunti', () => {
    const o = draftOrder(BASE_CLASSIFICA);
    expect(o[0]).toBe('U.S.popi popi');
    expect(o.at(-1)).toBe('Rosina Kings');
    // Municipio 6 e MAINZ a 16 punti: MAINZ ha meno fantapunti → sceglie prima
    expect(o.indexOf('MAINZ NA GIOIA')).toBeLessThan(o.indexOf('Municipio 6'));
  });
  it('20 pick, secondo giro con lo stesso ordine, proprietari modificabili', () => {
    const t = pickTable(BASE_CLASSIFICA, { 10: 'Dorniani' });
    expect(t).toHaveLength(20);
    expect(t[10].origine).toBe(t[0].origine);
    expect(t[9]).toMatchObject({ origine: 'Rosina Kings', owner: 'Dorniani' });
  });
});
