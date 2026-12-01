export type Ruolo = 'P' | 'D' | 'C' | 'A';
export const RUOLI: Ruolo[] = ['P', 'D', 'C', 'A'];

/** Un giocatore del listone (dati "oggettivi", aggiornati dagli import). */
export interface Player {
  /** Nome formato FantaMaster: chiave usata nelle rose. */
  nome: string;
  nomeCompleto: string;
  squadra: string;
  ruolo: Ruolo;
  trequartista: boolean;
  /** null = età sconosciuta (il modello usa 24, come il prototipo). */
  eta: number | null;
  /** Quotazione Fantacalcio-Online: misura il rendimento. */
  q: number;
  /** Quotazione FantaMaster: valore di svincolo in crediti. */
  qf: number;
  fcId: string;
  /** Statistiche stagione in corso: partite a voto, partite giocate dalla squadra, fantamedia. */
  pv: number;
  g: number;
  fm: number;
  /** Stagione precedente: partite a voto e fantamedia (0 = non era in Serie A). */
  ppv: number;
  pfm: number;
  /** Media voto stagione in corso e precedente (0 = non disponibile). */
  mv: number;
  pmv: number;
  /** Rigori calciati / segnati / sbagliati, stagione in corso e precedente. */
  gol?: number;
  ass?: number;
  rc?: number;
  rpiu?: number;
  rmeno?: number;
  prc?: number;
  prpiu?: number;
  prmeno?: number;
  /** Ruolo Mantra (Fantacalcio.it), es. "W;A". Usato solo per stimare i bonus, mai come ruolo. */
  rm?: string;
  /** Quotazioni Fantacalcio.it: FVM, quotazione attuale, ruolo classic Fantacalcio.it, ceduto. */
  fvm?: number;
  qtA?: number;
  rFc?: string;
  ceduto?: boolean;
}

export type Mercato = 'nessuna' | 'estero' | 'trattativa' | 'serieA' | 'rinnovato' | 'ceduto';

export const MERCATO_LABEL: Record<Mercato, string> = {
  nessuna: 'Nessuna voce',
  estero: "Voci dall'estero",
  trattativa: 'Trattativa avanzata con club estero',
  serieA: 'Possibile trasferimento in Serie A',
  rinnovato: 'Rinnovato / incedibile',
  ceduto: 'Ceduto all’estero a titolo definitivo',
};

/** Correzioni manuali salvate per giocatore. */
export interface PlayerAdj {
  /** Correzione sulla quotazione, da -0.3 a +0.3. */
  k?: number;
  nota?: string;
  /** In prestito da club estero (rischio di rientro alla fine della stagione). */
  loan?: boolean;
  /** Giornate saltate per infortunio/squalifica. */
  inj?: number;
  /** Titolarità forzata (0..1); null/undefined = stimata. */
  tit?: number | null;
  mercato?: Mercato;
  /** Forma impostata a mano (effetto finale sulla stagione in corso, prevale su quella calcolata). */
  forma?: number;
}

export interface Settings {
  N: number;
  w0: number;
  dA: number;
  dB: number;
  c: number;
  cu: number;
  rp: number;
  al: number;
  dq: number;
  /** Probabilità di retrocessione per squadra di Serie A. */
  rel: Record<string, number>;
  /** Spostamento della curva età dei portieri, in anni (0 = come gli altri). */
  gkShift: number;
  /** Modificatore difesa nel valore di portieri e difensori. */
  modOn: boolean;
  /** Punti (scala quotazione) per +1 di media voto sopra 6. */
  KM: number;
  /** Peso dell'FVM Fantacalcio.it (convertito nel ruolo FantaMaster) rispetto alla quotazione Fantacalcio-Online. */
  wF: number;
  /** Bonus (fantamedia − media voto) stimati a parte, con metà peso alla stagione precedente. */
  bonusSep: boolean;
  /** Rigorista: rigori tolti dai bonus e sostituiti dal valore atteso dei rigori futuri. */
  rigOn: boolean;
  /** Bonus di partenza per ruolo Mantra invece che per ruolo FantaMaster. */
  mantraOn: boolean;
  /** La stagione precedente pesa sempre meno man mano che si gioca. */
  decayOn: boolean;
  /** Moltiplicatore della forma (voti delle ultime giornate, o stagione in corso vs scorsa). */
  formaPeso: number;
  /** Effetto massimo della forma sulla stagione in corso (es. 0.3 = ±30%). */
  formaMax: number;
  /** Senza voti di giornata: forma dalla stagione in corso rispetto alla scorsa. */
  formaAuto: boolean;
}

export type Item =
  | { t: 'g'; n: string }
  | { t: 'p'; n: number }
  | { t: 'c'; n: number }
  /** Pick swap ceduto: chi lo riceve ottiene la migliore tra la sua pick (own) e quella di chi cede (other). */
  | { t: 'swap'; own: number; other: number };

export interface Side {
  team: string;
  items: Item[];
}
