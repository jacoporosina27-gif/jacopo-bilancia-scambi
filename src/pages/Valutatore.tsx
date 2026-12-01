import { useState } from 'react';
import { applyTrade, pickTable, setState, undoRose, useApp, useDerived } from '../store';
import type { TradeStorico } from '../data/base';
import { buildSimInput } from '../sim/input';
import { runSim } from '../sim/useSim';
import type { SimTeamResult } from '../sim/simula';
import { pct } from '../ui/format';
import { breakdown, itemValue, sideValue, verdict, type Universe } from '../model/model';
import type { Item, Side } from '../model/types';
import { PlayerEditor, adjTags } from '../ui/PlayerEditor';
import { PlayerExplain, PlayerInfo } from '../ui/PlayerExplain';
import { History } from '../ui/History';
import { f0 } from '../ui/format';

type K = 'A' | 'B';

function updateSide(k: K, fn: (s: Side) => Side) {
  setState((s) => ({ ...s, trade: { ...s.trade, [k]: fn(s.trade[k]) } }));
}

export function Scale({ va, vb, teamA, teamB }: { va: number; vb: number; teamA: string; teamB: string }) {
  const v = verdict(va, vb, teamA, teamB);
  // A cede di più → vantaggio a B → ago verso B (destra)
  const left = 50 + Math.max(-1, Math.min(1, v.s)) * 45;
  return (
    <div className="scale">
      <div className="tot"><div className="lab">{teamA} cede</div><div className="big">{f0(va)}</div></div>
      <div className="mid"><div className="big">⇄</div></div>
      <div className="tot r"><div className="lab">{teamB} cede</div><div className="big">{f0(vb)}</div></div>
      <div className="beam" aria-hidden="true">
        <div className="rail" /><div className="zone" /><div className="needle" style={{ left: `${left}%` }} />
      </div>
      <div className={`verd ${v.level}`} role="status">{v.label}</div>
    </div>
  );
}

export function Valutatore() {
  const { trade, settings: S } = useApp();
  const { u, rose } = useDerived();
  const va = sideValue(u, trade.A.items, S.dB);
  const vb = sideValue(u, trade.B.items, S.dA);
  return (
    <>
      <section className="band top">
        <div className="wrap">
          <h1>Bilancia degli scambi</h1>
          <p>Valore di ciò che ogni squadra cede, in punti: rendimento, età, rischio di perdere il giocatore, valore di svincolo FantaMaster, pick e crediti.</p>
          <Scale va={va} vb={vb} teamA={trade.A.team} teamB={trade.B.team} />
          <ApplyBar />
        </div>
      </section>
      <section className="band">
        <div className="wrap cols">
          <SideCard k="A" side={trade.A} u={u} teams={rose.teams} otherTeam={trade.B.team} />
          <SideCard k="B" side={trade.B} u={u} teams={rose.teams} otherTeam={trade.A.team} />
        </div>
        <div className="wrap">
          <EffettoClassifica />
          <p className="hint">Ogni elemento è valutato con lo sconto della squadra che lo riceve. Scarto sotto l'8% = equilibrato, sotto il 20% = leggermente a favore.</p>
        </div>
      </section>
    </>
  );
}

function SideCard({ k, side, u, teams, otherTeam }: { k: K; side: Side; u: Universe; teams: string[]; otherTeam: string }) {
  const { settings: S, pickOwners } = useApp();
  const { classifica } = useDerived();
  const picks = pickTable(classifica, pickOwners);
  const dRecv = k === 'A' ? S.dB : S.dA;
  const [g, setG] = useState('');
  const [pick, setPick] = useState(1);
  const [cr, setCr] = useState(5);
  const [swOwn, setSwOwn] = useState(10);
  const [swOther, setSwOther] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const roster = u.players
    .filter((p) => u.owners[p.nome] === side.team && !side.items.some((i) => i.t === 'g' && i.n === p.nome))
    .sort((a, b) => b.q - a.q);
  const add = (it: Item) => updateSide(k, (s) => ({ ...s, items: [...s.items, it] }));
  const remove = (i: number) => updateSide(k, (s) => ({ ...s, items: s.items.filter((_, j) => j !== i) }));

  return (
    <div className={`side ${k === 'B' ? 'b' : ''}`}>
      <label htmlFor={`t${k}`}>Squadra {k}</label>
      <select id={`t${k}`} value={side.team}
        onChange={(e) => updateSide(k, (s) => ({ team: e.target.value, items: s.items.filter((i) => i.t !== 'g') }))}>
        {teams.map((t) => <option key={t} disabled={t === otherTeam}>{t}</option>)}
      </select>

      <label htmlFor={`g${k}`}>Cede il giocatore</label>
      <div className="row">
        <select id={`g${k}`} value={g} onChange={(e) => setG(e.target.value)}>
          <option value="">Scegli dalla rosa…</option>
          {roster.map((p) => <option key={p.nome} value={p.nome}>{p.nome} · {p.ruolo} · {p.squadra} · quot. {p.q}</option>)}
        </select>
        <button className="pri" onClick={() => { if (g) { add({ t: 'g', n: g }); setG(''); } }}>Aggiungi</button>
      </div>

      <details className="more">
        <summary>Pick, pick swap, crediti</summary>
        <div className="row">
          <div>
            <label htmlFor={`p${k}`}>Cede la pick (draft di settembre)</label>
            <select id={`p${k}`} value={pick} onChange={(e) => setPick(+e.target.value)}>
              {picks.map((p) => <option key={p.n} value={p.n}>{p.n} ({p.giro}° giro){p.owner === side.team ? ' · sua' : ` · ora di ${p.owner}`}</option>)}
            </select>
          </div>
          <button onClick={() => add({ t: 'p', n: pick })}>Aggiungi pick</button>
        </div>
        <div className="row">
          <div>
            <label htmlFor={`so${k}`}>Pick swap: pick di {otherTeam}</label>
            <input id={`so${k}`} type="number" min={1} max={20} value={swOwn} onChange={(e) => setSwOwn(+e.target.value)} />
          </div>
          <div>
            <label htmlFor={`sm${k}`}>pick di {side.team}</label>
            <input id={`sm${k}`} type="number" min={1} max={20} value={swOther} onChange={(e) => setSwOther(+e.target.value)} />
          </div>
          <button onClick={() => add({ t: 'swap', own: clampPick(swOwn), other: clampPick(swOther) })}>Cedi lo swap</button>
        </div>
        <p className="hint">{otherTeam} ottiene la migliore tra le due pick. Ordine inverso alla classifica: ultimo = pick 1, primo = pick 10 (2° giro: 11–20).</p>
        <div className="row">
          <div>
            <label htmlFor={`c${k}`}>Cede crediti</label>
            <input id={`c${k}`} type="number" min={1} max={200} value={cr} onChange={(e) => setCr(+e.target.value)} />
          </div>
          <button onClick={() => add({ t: 'c', n: Math.max(1, cr || 0) })}>Aggiungi crediti</button>
        </div>
      </details>

      <ul className="items">
        {side.items.length === 0 && <li className="empty">Nessun elemento</li>}
        {side.items.map((it, i) => {
          const v = itemValue(u, it, dRecv);
          if (it.t === 'g') {
            const p = u.byName.get(it.n);
            if (!p) return <li key={i}><div className="n">{it.n} (non trovato)</div><div /><button className="x" onClick={() => remove(i)}>✕</button></li>;
            const a = u.adj[p.nome];
            const b = breakdown(p, dRecv, a, u);
            const tags = adjTags(a);
            const key = `${k}${i}`;
            return (
              <li key={i}>
                <div>
                  <div className="n">{p.nome} <span className="tag">{p.ruolo}</span></div>
                  <PlayerInfo p={p} />
                  {tags.length > 0 && <div className="s acc">{tags.join(' · ')}{a?.nota ? ` · “${a.nota}”` : ''}</div>}
                  {!tags.length && a?.nota && <div className="s acc">“{a.nota}”</div>}
                  <PlayerExplain p={p} b={b} S={u.S} />
                  <button className="link" onClick={() => setOpen(open === key ? null : key)}>
                    {open === key ? 'Chiudi correzioni' : 'Correzioni (prestito, infortuni, mercato, ±30%)'}
                  </button>
                  {open === key && <><History nome={p.nome} /><PlayerEditor p={p} adj={a} /></>}
                </div>
                <div className="v">{f0(v)}</div>
                <button className="x" onClick={() => remove(i)} aria-label={`Rimuovi ${p.nome}`}>✕</button>
              </li>
            );
          }
          const title = it.t === 'p' ? `Pick n° ${it.n} (draft di settembre)` : it.t === 'c' ? `${it.n} crediti` : `Pick swap: ${otherTeam} ${it.own} ↔ ${side.team} ${it.other}`;
          const sub = it.t === 'p' ? `valore del ${it.n}° miglior svincolato` : it.t === 'c' ? 'spendibili solo se una finestra è aperta' : it.other < it.own ? `${otherTeam} sale dalla ${it.own} alla ${it.other}` : `con queste posizioni lo swap non cambia nulla`;
          return (
            <li key={i}>
              <div><div className="n">{title}</div><div className="s">{sub}</div></div>
              <div className="v">{f0(v)}</div>
              <button className="x" onClick={() => remove(i)} aria-label="Rimuovi">✕</button>
            </li>
          );
        })}
      </ul>
      {side.items.length > 0 && <div className="sum">Totale ceduto da {side.team}: <b>{f0(sideValue(u, side.items, dRecv))}</b></div>}
    </div>
  );
}

const clampPick = (n: number) => Math.max(1, Math.min(20, Math.round(n) || 1));

function ApplyBar() {
  const { trade, roseUndo, taratura } = useApp();
  const { taratura: tar } = useDerived();
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState('');
  const [giudizio, setGiudizio] = useState('equo');
  const nA = trade.A.items.length;
  const nB = trade.B.items.length;
  const giocatori = [...trade.A.items, ...trade.B.items].filter((i) => i.t === 'g').length;
  const lastTrade = roseUndo.at(-1)?.label.startsWith('Scambio ') ? roseUndo.at(-1)!.label : null;
  if (!nA && !nB && !lastTrade && !msg) return null;
  return (
    <div className="applybar">
      {(nA > 0 || nB > 0) && (
        confirm ? (
          <>
            <span className="amsg">Sposto {giocatori} giocatori (e le pick) tra {trade.A.team} e {trade.B.team}. Confermi?</span>
            <button className="go" onClick={() => {
              const altro = nA + nB - giocatori;
              applyTrade(); setConfirm(false);
              setMsg(`Fatto: ${giocatori} giocatori spostati.` + (altro ? ' Le pick cambiano proprietario (pagina Rose); crediti e pick swap sono nel registro degli scambi.' : ''));
            }}>Sì, applica</button>
            <button className="ghost" onClick={() => setConfirm(false)}>No</button>
          </>
        ) : (
          <button className="go" disabled={!giocatori && !trade.A.items.concat(trade.B.items).some((i) => i.t === 'p')} onClick={() => { setConfirm(true); setMsg(''); }}>Applica scambio alle rose</button>
        )
      )}
      {lastTrade && <button className="ghost" onClick={() => { undoRose(); setMsg(`Annullato: ${lastTrade}`); }}>Annulla ultimo scambio</button>}
      {(nA > 0 && nB > 0) && (
        <>
          <select aria-label="Giudizio della lega" value={giudizio} onChange={(e) => setGiudizio(e.target.value)}>
            <option value="equo">giudizio della lega: equo</option>
            <option value={`a favore di ${trade.A.team}`}>a favore di {trade.A.team}</option>
            <option value={`a favore di ${trade.B.team}`}>a favore di {trade.B.team}</option>
          </select>
          <button className="ghost" onClick={() => {
            const t: TradeStorico = {
              data: new Date().toISOString().slice(0, 10), giudizio, teamA: trade.A.team, teamB: trade.B.team,
              itemsA: trade.A.items, itemsB: trade.B.items, note: '', testo: '',
            };
            setState((s) => ({ ...s, taratura: [...(taratura ?? tar), t] }));
            setMsg('Aggiunto agli scambi di taratura.');
          }}>Aggiungi alla taratura</button>
        </>
      )}
      {msg && <span className="amsg" role="status">{msg}</span>}
    </div>
  );
}

/** Rilancia la proiezione con le rose dopo lo scambio e confronta punti attesi e probabilità di vittoria. */
function EffettoClassifica() {
  const { trade, adj, regole, settings } = useApp();
  const { players, rose, classifica, calendario, u } = useDerived();
  const [res, setRes] = useState<{ key: string; before: SimTeamResult[]; after: SimTeamResult[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const ga = trade.A.items.filter((i) => i.t === 'g');
  const gb = trade.B.items.filter((i) => i.t === 'g');
  const key = JSON.stringify([trade, adj, regole, rose, settings]);
  if (!ga.length && !gb.length) return null;
  const run = async () => {
    setBusy(true);
    const after = { ...rose, owners: { ...rose.owners } };
    for (const i of ga) after.owners[i.n] = trade.B.team;
    for (const i of gb) after.owners[i.n] = trade.A.team;
    const base = { players, adj, classifica, calendario, regole, run: 2000, seed: 7, S: settings, cal: u.cal };
    const [b, a] = await runSim([buildSimInput({ ...base, rose }), buildSimInput({ ...base, rose: after })]);
    setRes({ key, before: b, after: a });
    setBusy(false);
  };
  const fresh = res && res.key === key;
  return (
    <div className="card effect">
      <b>Effetto sulla classifica di questa stagione</b>
      <p className="hint">Rilancia la proiezione (2.000 simulazioni) con le rose dopo lo scambio. Pick e crediti non contano qui: valgono per le stagioni future.</p>
      <button className="pri" onClick={run} disabled={busy}>{busy ? 'Simulazione in corso…' : fresh ? 'Ricalcola' : 'Calcola effetto sulla classifica'}</button>
      {res && (
        <div className="scroll" style={{ opacity: fresh ? 1 : 0.5 }}>
          <table className="compact">
            <thead><tr><th>Squadra</th><th className="num">Punti attesi</th><th className="num">Vittoria</th><th className="num">Top 3</th><th className="num">Media a giornata</th></tr></thead>
            <tbody>
              {[trade.A.team, trade.B.team].map((t) => {
                const b = res.before.find((x) => x.nome === t);
                const a = res.after.find((x) => x.nome === t);
                if (!a || !b) return null;
                const d = a.punti - b.punti;
                return (
                  <tr key={t}>
                    <td><b>{t}</b></td>
                    <td className="num">{b.punti.toFixed(1)} → <b>{a.punti.toFixed(1)}</b> <span className={d > 0.3 ? 'ok' : d < -0.3 ? 'no' : ''}>({d > 0 ? '+' : ''}{d.toFixed(1)})</span></td>
                    <td className="num">{pct(b.vittoria)} → <b>{pct(a.vittoria)}</b></td>
                    <td className="num">{pct(b.top3)} → <b>{pct(a.top3)}</b></td>
                    <td className="num">{b.media.toFixed(1)} → <b>{a.media.toFixed(1)}</b></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!fresh && <p className="s">Lo scambio è cambiato: ricalcola.</p>}
        </div>
      )}
    </div>
  );
}
