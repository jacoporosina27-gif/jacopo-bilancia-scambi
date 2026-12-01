import * as XLSX from 'xlsx';
import type { Ruolo } from '../model/types';
import type { FcoRow, FmRow } from './listone';

type Cell = string | number | null | undefined;
const RUOLI = new Set(['P', 'D', 'C', 'A']);
const str = (c: Cell) => (c == null ? '' : String(c).trim());
const numOr = (c: Cell, d = 0) => {
  if (c == null || c === '') return d;
  const n = Number(String(c).replace(',', '.'));
  return Number.isFinite(n) ? n : d;
};

export function readWorkbook(data: ArrayBuffer | Uint8Array): XLSX.WorkBook {
  return XLSX.read(data, { type: 'array' });
}

const rowsOf = (ws: XLSX.WorkSheet) => XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, blankrows: false, defval: null });

/** Trova la riga di intestazione che contiene tutte le colonne richieste. */
function findHeader(rows: Cell[][], need: string[]): { idx: number; col: Record<string, number> } {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const h = rows[i].map((c) => str(c).toLowerCase());
    if (need.every((n) => h.includes(n.toLowerCase()))) {
      return { idx: i, col: Object.fromEntries(h.map((x, j) => [x, j]).filter(([x]) => x)) };
    }
  }
  throw new Error(`Intestazioni non trovate: servono le colonne ${need.join(', ')}`);
}

// ---------------------------------------------------------------------------
// Listone Fantacalcio-Online (.xlsx)
// colonne: Nome, ETA', Ruolo standard, …, Squadra, Kapitals
// ---------------------------------------------------------------------------
export function parseFcoWorkbook(wb: XLSX.WorkBook): FcoRow[] {
  const rows = rowsOf(wb.Sheets[wb.SheetNames[0]]);
  const { idx, col } = findHeader(rows, ['Nome', 'Squadra']);
  const cEta = col["eta'"] ?? col['età'] ?? col['eta'];
  const cRuolo = col['ruolo standard'] ?? col['ruolo'];
  const cQ = col['kapitals'] ?? col['quotazione'] ?? col['quot.'];
  if (cQ == null) throw new Error('Colonna della quotazione (Kapitals) non trovata');
  const out: FcoRow[] = [];
  for (const r of rows.slice(idx + 1)) {
    const nome = str(r[col['nome']]);
    const ruolo = str(r[cRuolo]).toUpperCase();
    if (!nome || !RUOLI.has(ruolo)) continue;
    const eta = cEta == null ? null : numOr(r[cEta], NaN);
    out.push({
      nomeCompleto: nome,
      squadra: str(r[col['squadra']]),
      ruolo: ruolo as Ruolo,
      eta: Number.isFinite(eta) ? eta : null,
      q: numOr(r[cQ]),
    });
  }
  if (!out.length) throw new Error('Nessun giocatore trovato nel file');
  return out;
}

// ---------------------------------------------------------------------------
// Listone FantaMaster: dal PDF (testo per righe) o da CSV/Excel
// righe: Nome  Squadra  Ruolo  Quotazione  Trequartista(SI/NO)
// ---------------------------------------------------------------------------
export function parseFmLines(lines: string[][]): FmRow[] {
  const out: FmRow[] = [];
  for (const cells of lines) {
    const c = cells.map((x) => x.trim()).filter(Boolean);
    if (c.length < 4) continue;
    // cerca il ruolo seguito da un numero
    let j = -1;
    for (let k = 1; k < c.length - 1; k++) if (RUOLI.has(c[k]) && /^\d+([.,]\d+)?$/.test(c[k + 1])) { j = k; break; }
    if (j < 2) continue;
    out.push({
      nome: c.slice(0, j - 1).join(' '),
      squadra: c[j - 1],
      ruolo: c[j] as Ruolo,
      qf: numOr(c[j + 1]),
      trequartista: (c[j + 2] ?? '').toUpperCase() === 'SI',
    });
  }
  return out;
}

export function parseFmWorkbook(wb: XLSX.WorkBook): FmRow[] {
  const rows = rowsOf(wb.Sheets[wb.SheetNames[0]]);
  const { idx, col } = findHeader(rows, ['Nome', 'Squadra', 'Ruolo']);
  const cQ = col['quotazione'] ?? col['quot.'] ?? col['qt'];
  if (cQ == null) throw new Error('Colonna Quotazione non trovata');
  const cT = col['trequartista'];
  const out: FmRow[] = [];
  for (const r of rows.slice(idx + 1)) {
    const ruolo = str(r[col['ruolo']]).toUpperCase();
    if (!str(r[col['nome']]) || !RUOLI.has(ruolo)) continue;
    out.push({
      nome: str(r[col['nome']]),
      squadra: str(r[col['squadra']]),
      ruolo: ruolo as Ruolo,
      qf: numOr(r[cQ]),
      trequartista: cT != null && str(r[cT]).toUpperCase() === 'SI',
    });
  }
  return out;
}

/** Estrae il testo di un PDF raggruppando i frammenti per riga (stessa y), ordinati per x. */
export async function pdfToLines(data: Uint8Array): Promise<string[][]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (typeof window !== 'undefined') {
    const worker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  }
  const doc = await pdfjs.getDocument({ data }).promise;
  const lines: string[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const byY = new Map<number, { x: number; s: string }[]>();
    for (const it of tc.items) {
      if (!('str' in it) || !it.str.trim()) continue;
      const y = Math.round(it.transform[5]);
      byY.set(y, [...(byY.get(y) ?? []), { x: it.transform[4], s: it.str }]);
    }
    for (const y of [...byY.keys()].sort((a, b) => b - a)) lines.push(byY.get(y)!.sort((a, b) => a.x - b.x).map((t) => t.s));
  }
  return lines;
}

// ---------------------------------------------------------------------------
// Rose della lega (.xlsx): un foglio per squadra
// riga 1 = "NOME SQUADRA (X MILIONI)", riga 2 = Nome/Squadra/Ruolo/Costo
// ---------------------------------------------------------------------------
export interface RoseImport {
  owners: Record<string, string>;
  teams: string[];
  crediti: Record<string, number>;
  /** per squadra: giocatori [nome, squadra Serie A, ruolo] */
  rosters: Record<string, { nome: string; squadra: string; ruolo: string }[]>;
}

export function parseRoseWorkbook(wb: XLSX.WorkBook): RoseImport {
  const res: RoseImport = { owners: {}, teams: [], crediti: {}, rosters: {} };
  for (const sn of wb.SheetNames) {
    const rows = rowsOf(wb.Sheets[sn]);
    if (!rows.length) continue;
    const title = str(rows[0][0]);
    const m = /^(.*?)\s*\((\d+)\s*MILIONI\)\s*$/i.exec(title);
    const team = m ? m[1].trim() : sn.replace(/^\d+\.\s*/, '');
    const { idx, col } = findHeader(rows, ['Nome', 'Ruolo']);
    res.teams.push(team);
    res.crediti[team] = m ? Number(m[2]) : 0;
    res.rosters[team] = [];
    for (const r of rows.slice(idx + 1)) {
      const nome = str(r[col['nome']]);
      if (!nome) continue;
      res.owners[nome] = team;
      res.rosters[team].push({ nome, squadra: str(r[col['squadra']]), ruolo: str(r[col['ruolo']]) });
    }
  }
  if (!res.teams.length) throw new Error('Nessuna squadra trovata nel file');
  res.teams.sort((a, b) => a.localeCompare(b));
  return res;
}

// ---------------------------------------------------------------------------
// Statistiche Fantacalcio.it (.xlsx): foglio "Tutti", riga 1 titolo, riga 2 intestazioni
// ---------------------------------------------------------------------------
export interface StatRow {
  id: string;
  nome: string;
  squadra: string;
  /** ruolo Fantacalcio.it: usato solo per l'abbinamento, mai come ruolo ufficiale */
  r: string;
  /** ruolo Mantra */
  rm: string;
  pv: number;
  mv: number;
  fm: number;
  gf: number;
  ass: number;
  rc: number;
  rpiu: number;
  rmeno: number;
}

export function parseStatsWorkbook(wb: XLSX.WorkBook): { rows: StatRow[]; stagione: string } {
  const sn = wb.SheetNames.find((s) => s.toLowerCase() === 'tutti') ?? wb.SheetNames[0];
  const rows = rowsOf(wb.Sheets[sn]);
  const { idx, col } = findHeader(rows, ['Id', 'Nome', 'Squadra', 'Pv', 'Fm']);
  const stagione = /(\d{4})\s*[-/ ]\s*(\d{2,4})/.exec(str(rows[0]?.[0]))?.slice(1, 3).join('/') ?? '';
  const out: StatRow[] = [];
  for (const r of rows.slice(idx + 1)) {
    const nome = str(r[col['nome']]);
    if (!nome) continue;
    out.push({
      id: str(r[col['id']]),
      nome,
      squadra: str(r[col['squadra']]),
      r: str(r[col['r']]),
      rm: str(r[col['rm']]),
      pv: numOr(r[col['pv']]),
      mv: numOr(r[col['mv']]),
      fm: numOr(r[col['fm']]),
      gf: numOr(r[col['gf']]),
      ass: numOr(r[col['ass']]),
      rc: numOr(r[col['rc']]),
      rpiu: numOr(r[col['r+']]),
      rmeno: numOr(r[col['r-']]),
    });
  }
  return { rows: out, stagione };
}

// ---------------------------------------------------------------------------
// Voti di una giornata (Excel della sezione Voti di Fantacalcio.it)
// Formato atteso: blocchi per squadra (riga con il nome della squadra, poi intestazioni
// Cod./Ruolo/Nome/Voto/Gf/Gs/Rp/Rs/Rf/Au/Amm/Esp/Ass, poi i giocatori). "6*" = senza voto.
// Accetta anche un foglio unico con colonne Nome, Squadra, Voto (e i bonus).
// ---------------------------------------------------------------------------
export interface VotoRow {
  nome: string;
  squadra: string;
  voto: number;
  /** fantavoto con bonus/malus standard */
  fv: number;
}

export const BONUS = { gf: 3, gs: -1, rp: 3, rs: -3, au: -2, amm: -0.5, esp: -1, ass: 1 };

export function parseVotiWorkbook(wb: XLSX.WorkBook, fileName = ''): { giornata: number; rows: VotoRow[] } {
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = rowsOf(ws);
  const title = rows.slice(0, 3).map((r) => r.map(str).join(' ')).join(' ') + ' ' + fileName;
  const gm = /giornata[\s_-]*(\d+)/i.exec(title);
  const out: VotoRow[] = [];
  let team = '';
  let col: Record<string, number> | null = null;
  for (const r of rows) {
    const cells = r.map(str);
    const low = cells.map((c) => c.toLowerCase());
    if (low.includes('nome') && low.includes('voto')) {
      col = Object.fromEntries(low.map((x, j) => [x, j]).filter(([x]) => x));
      continue;
    }
    const nonEmpty = cells.filter(Boolean);
    if (nonEmpty.length === 1 && !/\d/.test(nonEmpty[0])) {
      team = nonEmpty[0];
      continue;
    }
    if (!col) continue;
    const nome = cells[col['nome']];
    const votoS = cells[col['voto']];
    if (!nome || !votoS || votoS.includes('*')) continue;
    const voto = numOr(votoS, NaN);
    if (!Number.isFinite(voto)) continue;
    const g = (k: string) => numOr(r[col![k]]);
    const fv = voto + BONUS.gf * g('gf') + BONUS.gs * g('gs') + BONUS.rp * g('rp') + BONUS.rs * g('rs') + BONUS.au * g('au') + BONUS.amm * g('amm') + BONUS.esp * g('esp') + BONUS.ass * g('ass');
    out.push({ nome, squadra: col['squadra'] != null ? cells[col['squadra']] : team, voto, fv });
  }
  if (!out.length) throw new Error('Nessun voto trovato: servono le colonne Nome e Voto');
  return { giornata: gm ? Number(gm[1]) : 0, rows: out };
}

// ---------------------------------------------------------------------------
// Quotazioni Fantacalcio.it (.xlsx): fogli "Tutti" e "Ceduti"
// riga 1 titolo, riga 2 intestazioni Id, R, RM, Nome, Squadra, Qt.A, Qt.I, Diff., …, FVM, FVM M
// Ruoli classic e Mantra di Fantacalcio.it: servono solo a pesare l'FVM, mai come ruoli della lega.
// ---------------------------------------------------------------------------
export interface FcitRow {
  id: string;
  r: string;
  rm: string;
  nome: string;
  squadra: string;
  qtA: number;
  fvm: number;
  ceduto: boolean;
}

export function parseFcitWorkbook(wb: XLSX.WorkBook): { rows: FcitRow[]; stagione: string } {
  const out: FcitRow[] = [];
  let stagione = '';
  for (const sn of wb.SheetNames) {
    const low = sn.toLowerCase();
    const ceduto = low.startsWith('ceduti');
    if (low !== 'tutti' && !ceduto) continue;
    const rows = rowsOf(wb.Sheets[sn]);
    const { idx, col } = findHeader(rows, ['Id', 'Nome', 'Squadra', 'FVM']);
    if (!stagione) stagione = /(\d{4})\s*[-/ ]\s*(\d{2,4})/.exec(str(rows[0]?.[0]))?.slice(1, 3).join('/') ?? '';
    for (const r of rows.slice(idx + 1)) {
      const nome = str(r[col['nome']]);
      if (!nome) continue;
      out.push({
        id: str(r[col['id']]),
        r: str(r[col['r']]).toUpperCase(),
        rm: str(r[col['rm']]),
        nome,
        squadra: str(r[col['squadra']]),
        qtA: numOr(r[col['qt.a']]),
        fvm: numOr(r[col['fvm']]),
        ceduto,
      });
    }
  }
  if (!out.length) throw new Error('Nessuna quotazione trovata: serve il foglio "Tutti" con la colonna FVM');
  return { rows: out, stagione };
}
