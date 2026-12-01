/** Regole di punteggio della lega (modificabili dalla pagina "Dati e regole"). */
export interface Regole {
  /** Modificatore difesa: sotto `base` → 0; uguale a `base` → `eq`; poi fasce "fino a X → +bonus"; oltre l'ultima → `max`. */
  mod: { base: number; eq: number; fasce: [number, number][]; max: number; minDifensori: number };
  /** Gol: 0 sotto `soglia`, poi +1 ogni `passo` fantapunti. */
  gol: { soglia: number; passo: number };
  punti: { v: number; p: number; s: number };
  /** Moduli ammessi nella simulazione (difensori-centrocampisti-attaccanti). */
  moduli: string[];
}

export const REGOLE_DEFAULT: Regole = {
  mod: { base: 6, eq: 1, fasce: [[6.25, 2], [6.5, 3], [6.75, 4], [7, 5]], max: 6, minDifensori: 4 },
  gol: { soglia: 66, passo: 4 },
  punti: { v: 3, p: 1, s: 0 },
  moduli: ['4-3-3', '4-4-2', '3-4-3'],
};

/** Modificatore difesa dalla media dei voti (portiere + 3 migliori difensori). */
export function modificatore(media: number, r: Regole['mod'] = REGOLE_DEFAULT.mod): number {
  const m = Math.round(media * 1e6) / 1e6; // evita errori di arrotondamento (6.25 → 6.2500000001)
  if (m < r.base) return 0;
  if (m === r.base) return r.eq;
  for (const [fino, b] of r.fasce) if (m <= fino) return b;
  return r.max;
}

/**
 * Modificatore di una formazione: serve il portiere e almeno `minDifensori` difensori schierati;
 * conta la media dei voti del portiere e dei 3 migliori difensori.
 */
export function modificatoreSquadra(votoPortiere: number | null, votiDifensori: number[], r: Regole['mod'] = REGOLE_DEFAULT.mod): number {
  if (votoPortiere == null || votiDifensori.length < r.minDifensori) return 0;
  const top3 = [...votiDifensori].sort((a, b) => b - a).slice(0, 3);
  return modificatore((top3.reduce((a, b) => a + b, 0) + votoPortiere) / 4, r);
}

export function golDa(fantapunti: number, g: Regole['gol'] = REGOLE_DEFAULT.gol): number {
  return fantapunti < g.soglia ? 0 : Math.floor((fantapunti - g.soglia) / g.passo) + 1;
}

export function parseModulo(m: string): [number, number, number] | null {
  const x = /^(\d)-(\d)-(\d)$/.exec(m.trim());
  if (!x) return null;
  const v = [+x[1], +x[2], +x[3]] as [number, number, number];
  return v[0] + v[1] + v[2] === 10 ? v : null;
}
