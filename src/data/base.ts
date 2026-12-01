import Papa from 'papaparse';
// Dati condivisi: cartella public/dati/ (vedi public/dati/LEGGIMI.md). Vengono inclusi nell'app a ogni pubblicazione.
import listoneCsv from '../../public/dati/listone.csv?raw';
import roseCsv from '../../public/dati/rose.csv?raw';
import classificaCsv from '../../public/dati/classifica.csv?raw';
import scambiJson from '../../public/dati/scambi_taratura.json';
import infoJson from '../../public/dati/info.json';
import configLega from '../../public/dati/config_lega.json';
const calendari = import.meta.glob('../../public/dati/calendario.csv', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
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
      rm: r.ruolo_mantra || undefined,
      gol: num(r.gol_2026_27),
      ass: num(r.assist_2026_27),
      rc: num(r.rc_2026_27),
      rpiu: num(r.rsegnati_2026_27),
      rmeno: num(r.rsbagliati_2026_27),
      prc: num(r.rc_2025_26),
      prpiu: num(r.rsegnati_2025_26),
      prmeno: num(r.rsbagliati_2025_26),
      fvm: num(r.fvm),
      qtA: num(r.qt_a_fantacalcio_it),
      rFc: r.ruolo_fantacalcio_it || '',
      ceduto: r.ceduto === 'SI',
    };
  }
  return out;
}

export interface Rose {
  /** nome giocatore → squadra fanta */
  owners: Record<string, string>;
  teams: string[];
  crediti: Record<string, number>;
  /** giocatori tenuti fuori rosa (prestito all'estero / squadra B), max 3 per squadra */
  fuori?: Record<string, boolean>;
}

export const MAX_FUORI = 3;

export function parseRose(csv: string): Rose {
  const rows = Papa.parse<Record<string, string>>(csv.trim(), { header: true, skipEmptyLines: true }).data;
  const owners: Record<string, string> = {};
  const crediti: Record<string, number> = {};
  const fuori: Record<string, boolean> = {};
  for (const r of rows) {
    owners[r.nome] = r.squadra_fanta;
    crediti[r.squadra_fanta] = num(r.crediti_residui);
    if ((r.fuori_rosa ?? '').toUpperCase() === 'SI') fuori[r.nome] = true;
  }
  return { owners, teams: Object.keys(crediti).sort((a, b) => a.localeCompare(b)), crediti, fuori };
}

// ---------------------------------------------------------------------------
// Classifica e calendario della lega
// ---------------------------------------------------------------------------

export interface RigaClassifica {
  squadra: string;
  pg: number;
  v: number;
  p: number;
  s: number;
  gf: number;
  gs: number;
  /** punti in classifica (penalità già comprese) */
  punti: number;
  fantapunti: number;
  penalita: number;
}

export function parseClassifica(csv: string): RigaClassifica[] {
  const rows = Papa.parse<Record<string, string>>(csv.trim(), { header: true, skipEmptyLines: true }).data;
  const out = rows.map((r) => ({
    squadra: (r.squadra_fanta ?? r.squadra ?? '').trim(),
    pg: num(r.pg), v: num(r.v), p: num(r.p), s: num(r.s), gf: num(r.gf), gs: num(r.gs),
    punti: num(r.punti), fantapunti: num(r.fantapunti_totali ?? r.fantapunti), penalita: num(r.penalita),
  })).filter((r) => r.squadra);
  if (!out.length) throw new Error('Classifica vuota: servono le colonne squadra_fanta e punti');
  return out;
}

export const classificaToCsv = (c: RigaClassifica[]) =>
  'squadra_fanta,pg,v,p,s,gf,gs,punti,fantapunti_totali,penalita\n' +
  c.map((r) => [JSON.stringify(r.squadra).replace(/^"(.*)"$/, (m, x) => (/,/.test(x) ? m : x)), r.pg, r.v, r.p, r.s, r.gf, r.gs, r.punti, r.fantapunti, r.penalita].join(',')).join('\n') + '\n';

/** Calendario: giornata → coppie [casa, trasferta] */
export type Calendario = Record<number, [string, string][]>;

export function parseCalendario(csv: string): Calendario {
  const rows = Papa.parse<Record<string, string>>(csv.trim(), { header: true, skipEmptyLines: true }).data;
  const cal: Calendario = {};
  for (const r of rows) {
    const g = num(r.giornata);
    const a = (r.casa ?? '').trim();
    const b = (r.trasferta ?? '').trim();
    if (!g || !a || !b) continue;
    (cal[g] ??= []).push([a, b]);
  }
  if (!Object.keys(cal).length) throw new Error('Calendario vuoto: servono le colonne giornata, casa, trasferta');
  return cal;
}

export const BASE_CLASSIFICA: RigaClassifica[] = parseClassifica(classificaCsv);
export const BASE_CALENDARIO: Calendario | null = Object.values(calendari)[0] ? parseCalendario(Object.values(calendari)[0]) : null;

export const BASE_SOURCES = parseListoneSources(listoneCsv);
export const BASE_PLAYERS: Player[] = buildPlayers(BASE_SOURCES.fco, BASE_SOURCES.fm, {}, BASE_SOURCES.stats).players;
export const BASE_ROSE: Rose = parseRose(roseCsv);
export const BASE_DATE: string = (infoJson as { data: string }).data;
/** Configurazione condivisa della lega (pesi, regole, correzioni): vuota = default del codice. */
export const CONFIG_LEGA = configLega as Record<string, unknown>;

// ---------------------------------------------------------------------------
// Scambi storici (taratura)
// ---------------------------------------------------------------------------

export interface TradeStorico {
  data: string;
  /** giudizio della lega: "equo" oppure "a favore di <squadra>" */
  giudizio: string;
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
  giudizio_lega?: string;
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
  giudizio: t.giudizio_lega ?? 'equo',
  teamA: t.squadra_a,
  teamB: t.squadra_b,
  itemsA: t.cede_a.map(parseItem),
  itemsB: t.cede_b.map(parseItem),
  note: t.note,
  testo: `${t.cede_a.join(' + ')} ↔ ${t.cede_b.join(' + ')}`,
}));
