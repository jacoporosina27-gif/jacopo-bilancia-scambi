import { useState } from 'react';
import { useApp, useDerived } from '../store';
import { value } from '../model/model';
import { RUOLI } from '../model/types';
import { PlayerTable } from '../ui/PlayerTable';
import { f0 } from '../ui/format';

export function Rose() {
  const { settings: S } = useApp();
  const { u, rose } = useDerived();
  const d = (S.dA + S.dB) / 2;
  const [team, setTeam] = useState(rose.teams[0]);
  const all = rose.teams
    .map((t) => {
      const ps = u.players.filter((p) => u.owners[p.nome] === t);
      const byRole = Object.fromEntries(RUOLI.map((r) => [r, ps.filter((p) => p.ruolo === r).reduce((s, p) => s + value(p, d, u.adj[p.nome], u), 0)]));
      return { t, tot: Object.values(byRole).reduce((a, b) => a + b, 0), byRole, n: ps.length };
    })
    .sort((a, b) => b.tot - a.tot);
  const rows = u.players
    .filter((p) => u.owners[p.nome] === team)
    .map((p) => ({ p, v: value(p, d, u.adj[p.nome], u) }))
    .sort((a, b) => b.v - a.v);
  return (
    <section className="band">
      <div className="wrap">
        <h2>Classifica delle rose</h2>
        <div className="scroll">
          <table className="compact">
            <thead><tr><th>#</th><th>Squadra</th>{RUOLI.map((r) => <th key={r} className="num">{r}</th>)}<th className="num">Giocatori</th><th className="num">Totale</th></tr></thead>
            <tbody>
              {all.map((x, i) => (
                <tr key={x.t} className={x.t === team ? 'sel' : ''}>
                  <td>{i + 1}</td>
                  <td><button className="link name" onClick={() => setTeam(x.t)}>{x.t}</button></td>
                  {RUOLI.map((r) => <td key={r} className="num">{f0(x.byRole[r])}</td>)}
                  <td className="num">{x.n}</td>
                  <td className="num"><b>{f0(x.tot)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">Valori calcolati con lo sconto medio tra squadra A e B ({d.toFixed(2)}).</p>
        <h2 style={{ marginTop: 28 }}>Rosa</h2>
        <label htmlFor="rs">Squadra</label>
        <select id="rs" value={team} onChange={(e) => setTeam(e.target.value)} style={{ maxWidth: 420 }}>
          {rose.teams.map((t) => <option key={t}>{t}</option>)}
        </select>
        <p className="hint">Clicca un nome per la spiegazione del valore e le correzioni manuali.</p>
        <PlayerTable rows={rows} u={u} d={d} />
      </div>
    </section>
  );
}
