import { useState } from 'react';
import { assignPlayer, useApp, useDerived } from '../store';
import { freeAgents, value } from '../model/model';
import { RUOLI, type Ruolo } from '../model/types';
import { PlayerTable } from '../ui/PlayerTable';
import { f0 } from '../ui/format';

export function Svincolati() {
  const { settings: S } = useApp();
  const { u, rose } = useDerived();
  const d = (S.dA + S.dB) / 2;
  const [ruolo, setRuolo] = useState<Ruolo | ''>('');
  const [n, setN] = useState(60);
  const ranked = freeAgents(u.players, u.owners)
    .map((p) => ({ p, v: value(p, d, u.adj[p.nome], u) }))
    .sort((a, b) => b.v - a.v)
    .map((r, i) => ({ ...r, badge: i < 20 ? `pick ${i + 1}` : undefined }));
  const rows = (ruolo ? ranked.filter((r) => r.p.ruolo === ruolo) : ranked).slice(0, n);
  return (
    <section className="band">
      <div className="wrap">
        <h2>Svincolati</h2>
        <p className="hint">
          I primi 20 per valore danno il valore delle pick (pick n = n-esimo miglior svincolato × qualità del draft {S.dq}).
          Rimpiazzo usato dal modello: P {f0(u.R.P)}, D {f0(u.R.D)}, C {f0(u.R.C)}, A {f0(u.R.A)}.
        </p>
        <div className="row" style={{ maxWidth: 520 }}>
          <div>
            <label htmlFor="sr">Ruolo</label>
            <select id="sr" value={ruolo} onChange={(e) => setRuolo(e.target.value as Ruolo | '')}>
              <option value="">Tutti</option>
              {RUOLI.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="sn">Mostra</label>
            <select id="sn" value={n} onChange={(e) => setN(+e.target.value)}>
              {[30, 60, 120, 1000].map((x) => <option key={x} value={x}>{x === 1000 ? 'tutti' : `primi ${x}`}</option>)}
            </select>
          </div>
        </div>
        <PlayerTable rows={rows} u={u} d={d} actions={(p) => (
          <select aria-label={`Assegna ${p.nome} a una squadra`} value="" onChange={(e) => e.target.value && assignPlayer(p.nome, e.target.value, `Aggiunto ${p.nome} a ${e.target.value}`)} style={{ maxWidth: 300 }}>
            <option value="">Assegna a una squadra (draft/asta)…</option>
            {rose.teams.map((t) => <option key={t}>{t}</option>)}
          </select>
        )} />
      </div>
    </section>
  );
}
