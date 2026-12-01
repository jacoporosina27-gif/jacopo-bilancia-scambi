import type { Rose, RigaClassifica, Calendario } from '../data/base';
import { stat, type Calibrazione } from '../model/model';
import type { Player, PlayerAdj, Settings } from '../model/types';
import type { Regole } from '../model/regole';
import type { SimInput, SimTeam } from './simula';

/** Prepara l'input della simulazione dalle rose (esclusi i fuori rosa) e dalla classifica. */
export function buildSimInput(o: {
  players: Player[];
  rose: Rose;
  adj: Record<string, PlayerAdj>;
  classifica: RigaClassifica[];
  calendario: Calendario | null;
  regole: Regole;
  run?: number;
  seed?: number;
  mod?: boolean;
  /** impostazioni del modello (bonus a parte, rigori, Mantra…) e calibrazione: senza, metodo del prototipo */
  S?: Settings;
  cal?: Calibrazione;
}): SimInput {
  const byName = new Map(o.players.map((p) => [p.nome, p]));
  const squadre: SimTeam[] = o.rose.teams.map((nome) => {
    const c = o.classifica.find((r) => r.squadra === nome);
    const giocatori = Object.entries(o.rose.owners)
      .filter(([n, t]) => t === nome && !o.rose.fuori?.[n])
      .map(([n]) => byName.get(n))
      .filter((p): p is Player => !!p)
      .map((p) => {
        const a = o.adj[p.nome];
        const s = stat(p, { inj: a?.inj, tit: a?.tit, S: o.S, cal: o.cal });
        return { ruolo: p.ruolo, fm: s.fmb, mv: s.mvb, tit: s.tit };
      });
    return { nome, giocatori, punti: c?.punti ?? 0, fantapunti: c?.fantapunti ?? 0 };
  });
  return {
    squadre,
    giocate: Math.max(0, ...o.classifica.map((r) => r.pg)),
    calendario: o.calendario,
    regole: o.regole,
    run: o.run,
    seed: o.seed,
    mod: o.mod,
  };
}
