import { setState, useApp, useDerived } from '../store';
import { sideValue, verdict } from '../model/model';
import type { Item } from '../model/types';
import { SCAMBI_STORICI } from '../data/base';
import { WeightsPanel } from '../ui/WeightsPanel';
import { f0 } from '../ui/format';

const lab = (items: Item[]) =>
  items.map((it) => (it.t === 'g' ? it.n : it.t === 'p' ? `pick ${it.n}` : it.t === 'c' ? `${it.n} crediti` : `pick swap ${it.own}↔${it.other}`)).join(' + ');

export function Taratura() {
  const { settings: S, calSwap } = useApp();
  const { u } = useDerived();
  const trades = SCAMBI_STORICI.map((t, i) =>
    // Scambio Pellegrino ↔ Simeone: Rosina Kings cede anche un pick swap a Dorniani
    i === 5 ? { ...t, itemsA: [...t.itemsA, { t: 'swap' as const, own: calSwap.own, other: calSwap.other }] } : t,
  );
  let ok = 0;
  const rows = trades.map((t) => {
    const va = sideValue(u, t.itemsA, S.dB);
    const vb = sideValue(u, t.itemsB, S.dA);
    const v = verdict(va, vb, t.teamA, t.teamB);
    const good = Math.abs(v.s) < 0.2;
    if (good) ok++;
    return { t, va, vb, v, good };
  });
  return (
    <section className="band">
      <div className="wrap">
        <h2>Taratura sugli scambi già fatti</h2>
        <p className="hint">La lega considera questi 6 scambi “tutto sommato corretti”. Muovi i pesi: un buon modello li tiene vicini all'equilibrio.</p>
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Cede</th><th className="num">Valore</th><th>Cede</th><th className="num">Valore</th><th>Giudizio del modello ({ok}/6 entro il 20%)</th></tr></thead>
            <tbody>
              {rows.map(({ t, va, vb, v, good }, i) => (
                <tr key={i}>
                  <td><b>{t.teamA}</b> → {lab(t.itemsA)}</td>
                  <td className="num">{f0(va)}</td>
                  <td><b>{t.teamB}</b> → {lab(t.itemsB)}</td>
                  <td className="num">{f0(vb)}</td>
                  <td className={good ? 'ok' : 'no'}>{v.label}{t.note && <div className="hint">{t.note}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card" style={{ marginTop: 16 }}>
          <b>Pick swap Pellegrino ↔ Simeone</b>
          <p className="hint">Posizioni stimate a fine stagione: Dorniani 4° → pick 7, Rosina Kings 1° → pick 10. Dorniani ottiene la migliore delle due: con queste posizioni ha già la pick migliore, quindi lo swap vale 0. Vale qualcosa solo se Dorniani finisce sopra Rosina.</p>
          <div className="row">
            <div><label htmlFor="cs1">Pick di Dorniani</label>
              <input id="cs1" type="number" min={1} max={20} value={calSwap.own} onChange={(e) => setState((s) => ({ ...s, calSwap: { ...s.calSwap, own: Math.max(1, Math.min(20, +e.target.value || 1)) } }))} /></div>
            <div><label htmlFor="cs2">Pick di Rosina Kings</label>
              <input id="cs2" type="number" min={1} max={20} value={calSwap.other} onChange={(e) => setState((s) => ({ ...s, calSwap: { ...s.calSwap, other: Math.max(1, Math.min(20, +e.target.value || 1)) } }))} /></div>
          </div>
        </div>
        <h2 style={{ marginTop: 28 }}>Pesi del modello</h2>
        <div className="card"><WeightsPanel compact /></div>
      </div>
    </section>
  );
}
