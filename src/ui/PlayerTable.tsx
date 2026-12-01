import { Fragment, useState, type ReactNode } from 'react';
import type { Player } from '../model/types';
import type { Universe } from '../model/model';
import { breakdown } from '../model/model';
import { PlayerEditor, adjTags } from './PlayerEditor';
import { PlayerExplain } from './PlayerExplain';
import { History } from './History';
import { f0, pct } from './format';

export interface Row {
  p: Player;
  v: number;
  badge?: string;
}

/** Tabella giocatori con riga espandibile (spiegazione + correzioni). */
export function PlayerTable({ rows, u, d, showOwner, actions, fuori }: { rows: Row[]; u: Universe; d: number; showOwner?: boolean; actions?: (p: Player) => ReactNode; fuori?: Record<string, boolean> }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="scroll">
      <table className="stack ptable">
        <thead>
          <tr>
            <th>Giocatore</th><th>Ruolo</th><th>Squadra</th>{showOwner && <th>Rosa</th>}
            <th className="num">Età</th><th className="num">Quot.</th><th className="num">FM</th>
            <th className="num">Presenze</th><th className="num">Fantamedia</th><th className="num">Titol.</th><th className="num">Valore</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ p, v, badge }) => {
            const a = u.adj[p.nome];
            const isOpen = open === p.nome;
            const tags = adjTags(a);
            const b = isOpen ? breakdown(p, d, a, u) : null;
            return (
              <Fragment key={p.nome}>
                <tr className={badge ? 'top20' : ''}>
                  <td>
                    <button className="link name" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.nome)}>{p.nome}</button>
                    {badge && <span className="tag acc">{badge}</span>}
                    {fuori?.[p.nome] && <span className="tag">fuori rosa</span>}
                    {(tags.length > 0 || a?.nota) && <span className="tag" title={[...tags, a?.nota].filter(Boolean).join(' · ')}>✎</span>}
                  </td>
                  <td>{p.ruolo}</td><td>{p.squadra}</td>{showOwner && <td>{u.owners[p.nome] ?? '—'}</td>}
                  <td className="num">{p.eta ?? '?'}</td><td className="num">{p.q}</td><td className="num">{p.qf}</td>
                  <td className="num">{p.pv}/{p.g}</td><td className="num">{p.fm || '–'}</td>
                  <td className="num">{pct(breakdownTit(p, u))}</td>
                  <td className="num"><b>{f0(v)}</b></td>
                </tr>
                {isOpen && b && (
                  <tr className="detail"><td colSpan={showOwner ? 11 : 10}>
                    <PlayerExplain p={p} b={b} S={u.S} />
                    {actions && <div className="row actions">{actions(p)}</div>}
                    <History nome={p.nome} />
                    <PlayerEditor p={p} adj={a} />
                  </td></tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function breakdownTit(p: Player, u: Universe) {
  return breakdown(p, 0.8, u.adj[p.nome], u).stat.tit;
}
