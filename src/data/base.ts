import Papa from 'papaparse';
import listoneCsv from '../../dati/giocatori_serie_a_2026_27.csv?raw';
import roseCsv from '../../dati/rose_lega.csv?raw';
import scambiJson from '../../dati/scambi_storici.json';
import type { Item, Player, Ruolo } from '../model/types';
import { buildPlayers, titleCase, type FcoRow, type FmRow, type Stats } from '../import/listone';

const num = (x: string | undefined) => (x == null || x === '' ? 0 : Number(x));

export { titleCase };

interface CsvSources {
  fco: FcoRow[];
  fm: FmRow[];
  stats: Record<string, Stats>;
}

/** Ricava dal listone unificato le due fonti (FCO, FantaMaster) e le statistiche. */
export function parseListoneSources(csv: string): CsvSources {
  const rows = Papa.parse<Record<string, string>>(csv.trim(), { header: true, skipEmptyLines: true }).data;
  const out: CsvSources = { fco: [], fm: [], stats: {} };
  for (const r of rows) {
    const nome = r.nome || titleCase(r.nome_completo);
    const soloFm = !r.nome_completo;
    if (!soloFm) out.fco.push({ nomeCompleto: r.nome_completo, squadra: r.squadra, ruolo: r.ruolo as Ruolo, eta: r.eta ? Number(r.eta) : null, q: num(r.quotazione) });
    if (r.nome) out.fm.push({ nome: r.nome, squadra: r.squadra, ruolo: r.ruolo as Ruolo, qf: num(r.quotazione_fantamaster), trequartista: r.trequartista === 'SI' });
    out.stats[nome] = {
      fcId: r.fantacalcio_id ?? '',
      pv: num(r.pv_2026_27),
      g: num(r.giornate_squadra),
      fm: num(r.fm_2026_27),
      ppv: num(r.pv_2025_26),
      pfm: num(r.fm_2025_26),
      mv: num(r.mv_2026_27),
      pmv: num(r.mv_2025_26),
    };
  }
  return out;
}

export interface Rose {
  /** nome giocatore → squadra fanta */
  owners: Record<string, string>;
  teams: string[];
  crediti: Record<string, number>;
}

export function parseRose(csv: string): Rose {
  const rows = Papa.parse<Record<string, string>>(csv.trim(), { header: true, skipEmptyLines: true }).data;
  const owners: Record<string, string> = {};
  const crediti: Record<string, number> = {};
  for (const r of rows) {
    owners[r.nome] = r.squadra_fanta;
    crediti[r.squadra_fanta] = num(r.crediti_residui);
  }
  return { owners, teams: Object.keys(crediti).sort((a, b) => a.localeCompare(b)), crediti };
}

export const BASE_SOURCES = parseListoneSources(listoneCsv);
export const BASE_PLAYERS: Player[] = buildPlayers(BASE_SOURCES.fco, BASE_SOURCES.fm, {}, BASE_SOURCES.stats).players;
export const BASE_ROSE: Rose = parseRose(roseCsv);
export const BASE_DATE = '2026-12-01';

// ---------------------------------------------------------------------------
// Scambi storici (taratura)
// ---------------------------------------------------------------------------

export interface TradeStorico {
  data: string;
  teamA: string;
  teamB: string;
  itemsA: Item[];
  itemsB: Item[];
  note: string;
  testo: string;
}

interface RawTrade {
  data: string;
  squadra_a: string;
  cede_a: string[];
  squadra_b: string;
  cede_b: string[];
  note: string;
}

export function parseItem(s: string): Item {
  const pick = /^pick\s+(\d+)/i.exec(s);
  if (pick) return { t: 'p', n: Number(pick[1]) };
  const cr = /^(\d+)\s+crediti/i.exec(s);
  if (cr) return { t: 'c', n: Number(cr[1]) };
  return { t: 'g', n: s.trim() };
}

export const SCAMBI_STORICI: TradeStorico[] = (scambiJson as RawTrade[]).map((t) => ({
  data: t.data,
  teamA: t.squadra_a,
  teamB: t.squadra_b,
  itemsA: t.cede_a.map(parseItem),
  itemsB: t.cede_b.map(parseItem),
  note: t.note,
  testo: `${t.cede_a.join(' + ')} ↔ ${t.cede_b.join(' + ')}`,
}));
