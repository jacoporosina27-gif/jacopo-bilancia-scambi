import type { Player, Ruolo } from '../model/types';

/** Riga del listone Fantacalcio-Online (rendimento + età). */
export interface FcoRow {
  nomeCompleto: string;
  squadra: string;
  ruolo: Ruolo;
  eta: number | null;
  q: number;
}

/** Riga del listone FantaMaster (ruoli ufficiali + valore di svincolo). */
export interface FmRow {
  nome: string;
  squadra: string;
  ruolo: Ruolo;
  qf: number;
  trequartista: boolean;
}

export interface Stats {
  fcId: string;
  pv: number;
  g: number;
  fm: number;
  ppv: number;
  pfm: number;
  /** Media voto (senza bonus/malus), stagione in corso e precedente. */
  mv: number;
  pmv: number;
  gol?: number;
  ass?: number;
  rc?: number;
  rpiu?: number;
  rmeno?: number;
  prc?: number;
  prpiu?: number;
  prmeno?: number;
  rm?: string;
  fvm?: number;
  qtA?: number;
  rFc?: string;
  ceduto?: boolean;
}

export const EMPTY_STATS: Stats = { fcId: '', pv: 0, g: 0, fm: 0, ppv: 0, pfm: 0, mv: 0, pmv: 0 };

/** Alias manuali: nome FantaMaster → nome completo Fantacalcio-Online. */
export type Aliases = Record<string, string>;

export const DEFAULT_ALIASES: Aliases = {
  'Keita B': 'BALDE Keita',
  'Robinho J': 'DE SOUZA JÚNIOR Robson',
};

// ---------------------------------------------------------------------------
// Normalizzazione nomi
// ---------------------------------------------------------------------------

/** minuscole, senza accenti, apostrofi, punti, trattini e spazi */
export const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[\s'’`.-]/g, '');

const tokens = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’`.]/g, '').split(/[\s-]+/).filter(Boolean);

/** Parola in maiuscolo (tollera lettere accentate minuscole, es. "DOUCOURé"). */
const isUpperWord = (w: string) => {
  const b = w.replace(/[à-ÿ]/g, '');
  return b.length > 0 && b === b.toUpperCase() && b !== b.toLowerCase();
};

/** "MARTINEZ Lautaro" → cognome "MARTINEZ", nome "Lautaro"; "DE SOUZA JÚNIOR Robson" → cognome "DE SOUZA JÚNIOR". */
export function splitFco(full: string): { cognome: string; nome: string } {
  const w = full.trim().split(/\s+/);
  let i = 0;
  while (i < w.length && isUpperWord(w[i])) i++;
  if (i === 0) i = 1;
  return { cognome: w.slice(0, i).join(' '), nome: w.slice(i).join(' ') };
}

/** "Martinez L" → base "Martinez", iniziale "L"; "Pellegrino Ma" → "Pellegrino", "Ma". */
export function splitFm(nome: string): { base: string; iniziale: string } {
  const w = nome.trim().split(/\s+/);
  const last = w[w.length - 1].replace(/\.$/, '');
  if (w.length > 1 && last.length <= 2 && /^\p{Lu}\p{Ll}?$/u.test(last)) return { base: w.slice(0, -1).join(' '), iniziale: last };
  return { base: nome.trim(), iniziale: '' };
}

/** Punteggio di somiglianza tra un nome FantaMaster e un nome completo FCO (0 = incompatibili). */
export function score(fm: FmRow, fco: FcoRow): number {
  const { base, iniziale } = splitFm(fm.nome);
  const { cognome, nome } = splitFco(fco.nomeCompleto);
  const a = norm(base);
  const b = norm(cognome);
  const full = norm(fco.nomeCompleto);
  let s = 0;
  if (a === b) s = 100;
  else if (a === full) s = 95;
  else {
    const ta = tokens(base);
    const tf = new Set(tokens(fco.nomeCompleto));
    if (ta.length && ta.every((t) => tf.has(t))) s = 85; // "Nico Paz" ↔ "PAZ Nico"
    else if (tokens(cognome).some((t) => t === a) && a.length >= 3) s = 75; // "Floriani" ↔ "FLORIANI MUSSOLINI"
    else if (ta.length > 1 && ta.some((t) => t === b)) s = 70; // "Toni Fernandez" ↔ "FERNANDEZ Antonio"
    else if (a.length >= 4 && b.length >= 4 && (b.startsWith(a) || a.startsWith(b))) s = 60;
    else return 0;
  }
  if (iniziale) {
    const n = norm(nome);
    const ini = norm(iniziale);
    const others = tokens(fco.nomeCompleto).filter((t) => !tokens(base).includes(t));
    if (n.startsWith(ini)) s += 15;
    else if (others.some((t) => t.startsWith(ini))) s += 10; // "Floriani M" ↔ "FLORIANI MUSSOLINI Romano"
    else s -= 30;
  }
  if (fm.ruolo === fco.ruolo) s += 5;
  return s;
}

export interface MatchResult {
  /** nome FM → nome completo FCO */
  pairs: Map<string, string>;
  fmOnly: FmRow[];
  fcoOnly: FcoRow[];
}

const MIN_SCORE = 60;

/**
 * Abbina i due listoni: prima gli alias, poi per squadra con il punteggio migliore (assegnazione greedy),
 * infine i giocatori rimasti con cognome identico in un'altra squadra (trasferimenti non ancora allineati).
 */
export function matchListoni(fco: FcoRow[], fm: FmRow[], aliases: Aliases = {}): MatchResult {
  const pairs = new Map<string, string>();
  const usedFco = new Set<string>();
  const fcoByName = new Map(fco.map((r) => [r.nomeCompleto, r]));
  const all = { ...DEFAULT_ALIASES, ...aliases };
  for (const r of fm) {
    const al = all[r.nome];
    if (al && fcoByName.has(al) && !usedFco.has(al)) {
      pairs.set(r.nome, al);
      usedFco.add(al);
    }
  }
  const cand: { fm: string; fco: string; s: number }[] = [];
  const fcoByTeam = new Map<string, FcoRow[]>();
  for (const r of fco) fcoByTeam.set(r.squadra, [...(fcoByTeam.get(r.squadra) ?? []), r]);
  for (const r of fm) {
    if (pairs.has(r.nome)) continue;
    for (const c of fcoByTeam.get(r.squadra) ?? []) {
      const s = score(r, c);
      if (s >= MIN_SCORE) cand.push({ fm: r.nome, fco: c.nomeCompleto, s });
    }
  }
  cand.sort((x, y) => y.s - x.s);
  for (const c of cand) {
    if (pairs.has(c.fm) || usedFco.has(c.fco)) continue;
    pairs.set(c.fm, c.fco);
    usedFco.add(c.fco);
  }
  // fallback: altra squadra, solo cognome identico e unico
  for (const r of fm) {
    if (pairs.has(r.nome)) continue;
    const hits = fco.filter((c) => !usedFco.has(c.nomeCompleto) && score(r, { ...c, squadra: r.squadra }) >= 100);
    if (hits.length === 1) {
      pairs.set(r.nome, hits[0].nomeCompleto);
      usedFco.add(hits[0].nomeCompleto);
    }
  }
  return {
    pairs,
    fmOnly: fm.filter((r) => !pairs.has(r.nome)),
    fcoOnly: fco.filter((r) => !usedFco.has(r.nomeCompleto)),
  };
}

/** "MILIK Arek" → "Milik Arek" */
export function titleCase(s: string): string {
  return s.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
}

/**
 * Costruisce il listone unificato.
 * - abbinati: ruolo, squadra e qf da FantaMaster; età e quotazione da FCO
 * - solo FantaMaster: quotazione = quotazione FantaMaster, età sconosciuta
 * - solo FCO: nome dal nome completo, qf = 0, ruolo FCO
 */
export function buildPlayers(fco: FcoRow[], fm: FmRow[], aliases: Aliases, stats: Record<string, Stats>): { players: Player[]; match: MatchResult } {
  const match = matchListoni(fco, fm, aliases);
  const fcoByName = new Map(fco.map((r) => [r.nomeCompleto, r]));
  const players: Player[] = [];
  const mk = (base: Omit<Player, keyof Stats>): Player => ({ ...base, ...(stats[base.nome] ?? EMPTY_STATS) });
  for (const r of fm) {
    const c = match.pairs.get(r.nome);
    const f = c ? fcoByName.get(c) : undefined;
    players.push(mk({
      nome: r.nome,
      nomeCompleto: f?.nomeCompleto ?? '',
      squadra: r.squadra,
      ruolo: r.ruolo,
      trequartista: r.trequartista,
      eta: f?.eta ?? null,
      q: f ? f.q : r.qf,
      qf: r.qf,
    }));
  }
  for (const f of match.fcoOnly) {
    players.push(mk({
      nome: titleCase(f.nomeCompleto),
      nomeCompleto: f.nomeCompleto,
      squadra: f.squadra,
      ruolo: f.ruolo,
      trequartista: false,
      eta: f.eta,
      q: f.q,
      qf: 0,
    }));
  }
  players.sort((a, b) => b.q - a.q || a.nome.localeCompare(b.nome));
  return { players, match };
}
