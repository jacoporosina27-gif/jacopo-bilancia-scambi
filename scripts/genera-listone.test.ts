/**
 * Rigenera public/dati/listone.csv dai file originali in dati/fonti/
 * (listone FCO, PDF FantaMaster, statistiche 2026/27 e 2025/26, quotazioni Fantacalcio.it).
 * Uso: GENERA=1 npx vitest run scripts/genera-listone.test.ts
 */
import { it } from 'vitest';
import fs from 'node:fs';
import { parseFcitWorkbook, parseFcoWorkbook, parseFmLines, parseStatsWorkbook, pdfToLines, readWorkbook } from '../src/import/parsers';
import { buildPlayers } from '../src/import/listone';
import { attachFcit, buildStats } from '../src/import/stats';
import { listoneToCsv } from '../src/data/listoneCsv';

it.runIf(process.env.GENERA === '1')('genera listone', async () => {
  const wb = (f: string) => readWorkbook(fs.readFileSync(`dati/fonti/${f}`));
  const fco = parseFcoWorkbook(wb('quotazioni_fantacalcio_online.xlsx'));
  const fm = parseFmLines(await pdfToLines(new Uint8Array(fs.readFileSync('dati/fonti/quotazioni_fantamaster.pdf'))));
  const base = buildPlayers(fco, fm, {}, {}).players;
  const cur = parseStatsWorkbook(wb('statistiche_fantacalcio_2026_27.xlsx')).rows;
  const prev = parseStatsWorkbook(wb('statistiche_fantacalcio_2025_26.xlsx')).rows;
  let stats = buildStats(base, cur, prev).stats;
  const fcit = parseFcitWorkbook(wb('quotazioni_fantacalcio_it_2026_27.xlsx')).rows;
  const r = attachFcit(base, stats, fcit);
  stats = r.stats;
  const players = buildPlayers(fco, fm, {}, stats).players;
  fs.writeFileSync('public/dati/listone.csv', listoneToCsv(players));
  console.log(`scritti ${players.length} giocatori; FVM abbinato a ${r.abbinati}`);
}, 60000);
