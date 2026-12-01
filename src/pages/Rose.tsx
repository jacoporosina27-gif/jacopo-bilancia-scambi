import { useState } from 'react';
import { assignPlayer, pickTable, setState, toggleFuori, undoRose, useApp, useDerived } from '../store';
import { pickValue } from '../model/model';
import { freeAgents } from '../model/model';
import { MAX_FUORI } from '../data/base';
import { value } from '../model/model';
import { RUOLI, type Player } from '../model/types';

const QUOTE = { P: 4, D: 10, C: 9, A: 7 } as const;

function RoleCount({ rows, fuori }: { rows: Player[]; fuori: Record<string, boolean> }) {
  const inRosa = rows.filter((p) => !fuori[p.nome]);
  const nf = rows.length - inRosa.length;
  return (
    <p className="s">
      In rosa: {RUOLI.map((r) => {
        const n = inRosa.filter((p) => p.ruolo === r).length;
        return <span key={r} className={n !== QUOTE[r] ? 'no' : ''}>{r} {n}/{QUOTE[r]} </span>;
      })}
      · fuori rosa {nf}/3 (prestiti all'estero o squadre B: non contano nei 30 e non sono persi)
    </p>
  );
}
import { PlayerTable } from '../ui/PlayerTable';
import { f0 } from '../ui/format';

export function Rose() {
  const { settings: S, roseUndo, pickOwners } = useApp();
  const { u, rose, classifica } = useDerived();
  const picks = pickTable(classifica, pickOwners);
  const [msg, setMsg] = useState('');
  const [nuovo, setNuovo] = useState('');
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
        <details className="box" style={{ marginTop: 16 }}>
          <summary>Tutte le pick del draft di settembre</summary>
          <p className="hint">Ordine inverso alla classifica attuale (a parità conta il totale fantapunti); il numero diventa definitivo a fine stagione. Le pick cedute con “Applica scambio” cambiano proprietario qui; puoi anche correggerle a mano.</p>
          <div className="scroll">
            <table className="compact">
              <thead><tr><th className="num">Pick</th><th>Giro</th><th>Spetta a</th><th>Ora di</th></tr></thead>
              <tbody>
                {picks.map((p) => (
                  <tr key={p.n}>
                    <td className="num">{p.n}</td><td>{p.giro}°</td><td>{p.origine}</td>
                    <td>
                      <select aria-label={`Proprietario pick ${p.n}`} value={p.owner} style={{ minHeight: 34, padding: '2px 8px' }}
                        onChange={(e) => setState((s) => ({ ...s, pickOwners: { ...s.pickOwners, [p.n]: e.target.value } }))}>
                        {rose.teams.map((t) => <option key={t}>{t}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <h2 style={{ marginTop: 28 }}>Rosa</h2>
        <label htmlFor="rs">Squadra</label>
        <select id="rs" value={team} onChange={(e) => setTeam(e.target.value)} style={{ maxWidth: 420 }}>
          {rose.teams.map((t) => <option key={t}>{t}</option>)}
        </select>
        <RoleCount rows={rows.map((r) => r.p)} fuori={rose.fuori ?? {}} />
        <p className="s">
          Pick del draft di settembre (ordine dalla classifica attuale):{' '}
          {picks.filter((p) => p.owner === team).map((p) => (
            <span key={p.n} className="tag">n° {p.n}{p.origine !== team ? ` (da ${p.origine})` : ''} · {Math.round(pickValue(u, p.n, d))} pt</span>
          ))}
          {picks.filter((p) => p.owner === team).length === 0 && ' nessuna'}
          {picks.filter((p) => p.origine === team && p.owner !== team).map((p) => <span key={p.n} className="tag">n° {p.n} ceduta a {p.owner}</span>)}
        </p>
        <div className="row" style={{ maxWidth: 720 }}>
          <div>
            <label htmlFor="add-p">Aggiungi un giocatore (draft, asta, svincolati)</label>
            <select id="add-p" value={nuovo} onChange={(e) => setNuovo(e.target.value)}>
              <option value="">Scegli tra gli svincolati…</option>
              {freeAgents(u.players, u.owners).sort((a, b) => b.q - a.q).map((p) => <option key={p.nome} value={p.nome}>{p.nome} · {p.ruolo} · {p.squadra} · quot. {p.q}</option>)}
            </select>
          </div>
          <button className="pri" onClick={() => { if (nuovo) { assignPlayer(nuovo, team, `Aggiunto ${nuovo} a ${team}`); setMsg(`${nuovo} aggiunto a ${team}`); setNuovo(''); } }}>Aggiungi</button>
          {roseUndo.length > 0 && <button onClick={() => { const l = roseUndo.at(-1)!.label; undoRose(); setMsg(`Annullato: ${l}`); }}>Annulla: {roseUndo.at(-1)!.label}</button>}
        </div>
        {msg && <p className="ok" role="status">{msg}</p>}
        <p className="hint">Clicca un nome per la spiegazione del valore, le correzioni manuali e le azioni sulla rosa (svincola, fuori rosa, sposta).</p>
        <PlayerTable rows={rows} u={u} d={d} fuori={rose.fuori} actions={(p) => (
          <>
            <button onClick={() => { assignPlayer(p.nome, null, `Svincolato ${p.nome}`); setMsg(`${p.nome} svincolato: recupera metà della quotazione FM (${p.qf / 2} crediti)`); }}>Svincola</button>
            <button onClick={() => { const e = toggleFuori(p.nome); setMsg(e ?? (rose.fuori?.[p.nome] ? `${p.nome} reintegrato in rosa` : `${p.nome} fuori rosa (max ${MAX_FUORI})`)); }}>
              {rose.fuori?.[p.nome] ? 'Reintegra in rosa' : 'Metti fuori rosa'}
            </button>
            <select aria-label={`Sposta ${p.nome} in un'altra squadra`} value="" onChange={(e) => { if (e.target.value) { assignPlayer(p.nome, e.target.value, `Spostato ${p.nome} a ${e.target.value}`); setMsg(`${p.nome} spostato a ${e.target.value}`); } }} style={{ maxWidth: 260 }}>
              <option value="">Sposta in…</option>
              {rose.teams.filter((t) => t !== team).map((t) => <option key={t}>{t}</option>)}
            </select>
          </>
        )} />
      </div>
    </section>
  );
}
