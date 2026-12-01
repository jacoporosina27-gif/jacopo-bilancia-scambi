import { useState } from 'react';
import { useApp, useDerived } from '../store';
import { buildSimInput } from '../sim/input';
import { useSim } from '../sim/useSim';
import { pct } from '../ui/format';

export function Proiezione() {
  const { adj, regole, settings, data } = useApp();
  const { players, rose, classifica, calendario, u } = useDerived();
  const [run, setRun] = useState(3000);
  const [mod, setMod] = useState(true);
  const [seed, setSeed] = useState(11);
  const key = JSON.stringify([run, mod, seed, regole, data.rose, data.classifica, data.calendario, data.stats, data.fco, data.fm, adj, settings.bonusSep, settings.rigOn, settings.mantraOn, settings.decayOn]);
  const { res, busy } = useSim(() => [buildSimInput({ players, rose, adj, classifica, calendario, regole, run, seed, mod, S: settings, cal: u.cal })], key);
  const r = res?.[0];
  const giocate = Math.max(...classifica.map((c) => c.pg));
  const maxPts = r ? Math.max(...r.map((x) => x.p90)) : 100;
  const minPts = r ? Math.min(...r.map((x) => x.p10), ...classifica.map((c) => c.punti)) : 0;
  const scale = (x: number) => ((x - minPts) / (maxPts - minPts || 1)) * 100;
  return (
    <section className="band">
      <div className="wrap">
        <h2>Proiezione della classifica finale</h2>
        <p className="hint">
          Parte dalla classifica dopo {giocate} giornate e simula le {38 - giocate} rimanenti {run.toLocaleString('it-IT')} volte
          ({calendario ? 'calendario reale' : 'girone all\'italiana casuale'}). Ogni giocatore gioca con probabilità pari alla titolarità stimata;
          ogni giornata si sceglie il modulo migliore tra {regole.moduli.join(', ')}{mod ? ' contando il modificatore difesa' : ''}.
          I fuori rosa non giocano. Classifica, calendario e regole si cambiano in <a href="#/dati">Dati e regole</a>.
        </p>
        <div className="row" style={{ maxWidth: 760 }}>
          <div>
            <label htmlFor="sim-n">Simulazioni</label>
            <select id="sim-n" value={run} onChange={(e) => setRun(+e.target.value)}>
              {[500, 1000, 3000, 10000].map((n) => <option key={n} value={n}>{n.toLocaleString('it-IT')}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="sim-seed">Seme casuale</label>
            <input id="sim-seed" type="number" value={seed} onChange={(e) => setSeed(+e.target.value || 1)} />
          </div>
          <label className="chk" style={{ flex: '1 1 220px' }}>
            <input type="checkbox" checked={mod} onChange={(e) => setMod(e.target.checked)} /> Modificatore difesa
          </label>
        </div>
        <p className="s">Nella barra: linea grigia = punti di oggi, banda = 80% dei casi, pallino = punti attesi.</p>
        {busy && <p className="s" role="status">Simulazione in corso…</p>}
        {r && (
          <div className="scroll" style={{ opacity: busy ? 0.6 : 1 }}>
            <table className="proj">
              <thead>
                <tr>
                  <th>#</th><th>Squadra</th><th className="num">Ora</th><th className="num">Attesi</th>
                  <th className="rangecol">Intervallo 10°–90° percentile</th>
                  <th className="num">Vittoria</th><th className="num">Top 3</th><th className="num">Ultimo</th>
                  <th className="num">Bonus difesa</th><th>Moduli</th>
                </tr>
              </thead>
              <tbody>
                {r.map((x, i) => {
                  const ora = classifica.find((c) => c.squadra === x.nome);
                  return (
                    <tr key={x.nome}>
                      <td>{i + 1}</td>
                      <td><b>{x.nome}</b></td>
                      <td className="num">{ora?.punti ?? '–'}</td>
                      <td className="num"><b>{x.punti.toFixed(0)}</b></td>
                      <td className="rangecol">
                        <div className="range" aria-label={`da ${x.p10} a ${x.p90} punti`}>
                          <span className="now" style={{ left: `${scale(ora?.punti ?? 0)}%` }} />
                          <span className="bar" style={{ left: `${scale(x.p10)}%`, width: `${scale(x.p90) - scale(x.p10)}%` }} />
                          <span className="dot" style={{ left: `${scale(x.punti)}%` }} />
                        </div>
                        <div className="s">{x.p10}–{x.p90}</div>
                      </td>
                      <td className="num">{pct(x.vittoria)}</td>
                      <td className="num">{pct(x.top3)}</td>
                      <td className="num">{pct(x.ultimo)}</td>
                      <td className="num">+{x.bonusDifesa.toFixed(1)}</td>
                      <td className="s">{Object.entries(x.moduli).slice(0, 3).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(' · ')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <h2 style={{ marginTop: 32 }}>Modello e realtà</h2>
        <p className="hint">Media fantapunti reale (fantapunti totali / giornate giocate) contro quella simulata con le rose attuali: chi sta andando sopra o sotto le attese.</p>
        {r && (
          <div className="scroll">
            <table className="compact">
              <thead><tr><th>Squadra</th><th className="num">Media reale</th><th className="num">Media simulata</th><th className="num">Differenza</th><th>Lettura</th></tr></thead>
              <tbody>
                {[...classifica].map((c) => {
                  const s = r.find((x) => x.nome === c.squadra);
                  const real = c.pg ? c.fantapunti / c.pg : 0;
                  const d = s ? real - s.media : 0;
                  return (
                    <tr key={c.squadra}>
                      <td>{c.squadra}</td>
                      <td className="num">{real.toFixed(1)}</td>
                      <td className="num">{s ? s.media.toFixed(1) : '–'}</td>
                      <td className={`num ${d > 1.5 ? 'ok' : d < -1.5 ? 'no' : ''}`}>{d > 0 ? '+' : ''}{d.toFixed(1)}</td>
                      <td className="s">{Math.abs(d) <= 1.5 ? 'in linea con le attese' : d > 0 ? 'rende più del previsto' : 'rende meno del previsto'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
