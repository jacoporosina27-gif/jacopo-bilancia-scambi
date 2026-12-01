import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import Papa from 'papaparse';
import { parseFcoWorkbook, parseFmLines, parseRoseWorkbook, pdfToLines, readWorkbook } from './parsers';
import { buildPlayers, matchListoni, norm, score, splitFco, splitFm } from './listone';

const wb = (f: string) => readWorkbook(fs.readFileSync(`dati/fonti/${f}`));
const csv = Papa.parse<Record<string, string>>(fs.readFileSync('dati/giocatori_serie_a_2026_27.csv', 'utf8'), { header: true, skipEmptyLines: true }).data;

describe('normalizzazione nomi', () => {
  it('casi base', () => {
    expect(norm("N’DRI")).toBe(norm("N'Dri"));
    expect(norm('DEL PRATO')).toBe(norm('Delprato'));
    expect(splitFco('DE SOUZA JÚNIOR Robson')).toEqual({ cognome: 'DE SOUZA JÚNIOR', nome: 'Robson' });
    expect(splitFm('Martinez L')).toEqual({ base: 'Martinez', iniziale: 'L' });
    expect(splitFm('Pellegrino Ma')).toEqual({ base: 'Pellegrino', iniziale: 'Ma' });
    expect(splitFm('Nico Paz')).toEqual({ base: 'Nico Paz', iniziale: '' });
  });
  it("l'iniziale distingue gli omonimi", () => {
    const fm = { nome: 'Martinez L', squadra: 'Inter', ruolo: 'A' as const, qf: 31, trequartista: false };
    const lau = { nomeCompleto: 'MARTINEZ Lautaro', squadra: 'Inter', ruolo: 'A' as const, eta: 29, q: 53 };
    const jos = { nomeCompleto: 'MARTINEZ Josep', squadra: 'Inter', ruolo: 'P' as const, eta: 28, q: 15 };
    expect(score(fm, lau)).toBeGreaterThan(score(fm, jos));
  });
});

describe('import dai file originali', async () => {
  const fco = parseFcoWorkbook(wb('quotazioni_fantacalcio_online.xlsx'));
  const fm = parseFmLines(await pdfToLines(new Uint8Array(fs.readFileSync('dati/fonti/quotazioni_fantamaster.pdf'))));

  it('legge entrambi i listoni', () => {
    expect(fco.length).toBe(565);
    expect(fm.length).toBe(594);
    expect(fm.find((r) => r.nome === 'Martinez L')).toMatchObject({ squadra: 'Inter', ruolo: 'A', qf: 31 });
  });

  it("l'abbinamento ricostruisce il listone unificato", () => {
    const { pairs } = matchListoni(fco, fm);
    const expected = csv.filter((r) => r.nome && r.nome_completo);
    const wrong = expected.filter((r) => pairs.get(r.nome) !== r.nome_completo).map((r) => `${r.nome} → ${pairs.get(r.nome)} (atteso ${r.nome_completo})`);
    expect(wrong).toEqual([]);
  });

  it('buildPlayers produce gli stessi valori del CSV', () => {
    const { players } = buildPlayers(fco, fm, {}, {});
    expect(players.length).toBe(csv.length);
    const byName = new Map(players.map((p) => [p.nome, p]));
    for (const r of csv.filter((r) => r.nome)) {
      const p = byName.get(r.nome)!;
      expect(p, r.nome).toBeTruthy();
      expect([p.q, p.qf, p.eta, p.ruolo, p.squadra], r.nome).toEqual([+r.quotazione, +r.quotazione_fantamaster, r.eta ? +r.eta : null, r.ruolo, r.squadra]);
    }
  });

  it('legge le rose', () => {
    const rose = parseRoseWorkbook(wb('rose_lega.xlsx'));
    expect(rose.teams).toHaveLength(10);
    expect(rose.teams).toContain('F.C. Plantera esce solo di sera');
    expect(Object.keys(rose.owners)).toHaveLength(300);
    expect(rose.owners['Malen']).toBe('Rosina Kings');
    expect(rose.crediti['Rosina Kings']).toBe(7);
  });
});
