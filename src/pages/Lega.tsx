import { useState } from 'react';
import { exportConfig, setState, today, useApp, useDerived } from '../store';
import { classificaToCsv, parseCalendario, parseClassifica, type RigaClassifica } from '../data/base';
import { REGOLE_DEFAULT, parseModulo, type Regole } from '../model/regole';

function download(name: string, text: string, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const setData = (patch: Record<string, unknown>, key: string) =>
  setState((s) => ({ ...s, data: { ...s.data, ...patch, dates: { ...s.data.dates, [key]: today() } } }));

/** Classifica, calendario, regole di punteggio, scambi di taratura, default della lega. */
export function LegaSection() {
  return (
    <>
      <h2 style={{ marginTop: 32 }}>Classifica della lega</h2>
      <ClassificaEditor />
      <h2 style={{ marginTop: 32 }}>Calendario della lega</h2>
      <CalendarioBox />
      <h2 style={{ marginTop: 32 }}>Regole di punteggio</h2>
      <RegoleEditor />
      <h2 style={{ marginTop: 32 }}>Scambi di taratura</h2>
      <TaraturaEditor />
      <h2 style={{ marginTop: 32 }}>Default della lega</h2>
      <DefaultLega />
    </>
  );
}

const COLS: [keyof RigaClassifica, string][] = [['pg', 'G'], ['v', 'V'], ['p', 'P'], ['s', 'S'], ['gf', 'GF'], ['gs', 'GS'], ['punti', 'Punti'], ['fantapunti', 'Fantapunti'], ['penalita', 'Penalità']];

function ClassificaEditor() {
  const { data } = useApp();
  const { classifica } = useDerived();
  const [rows, setRows] = useState<RigaClassifica[] | null>(null);
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState<RigaClassifica[] | null>(null);
  const edit = rows ?? classifica;
  const sorted = [...edit].sort((a, b) => b.punti - a.punti || b.fantapunti - a.fantapunti);
  return (
    <div className="card">
      <p className="hint">Aggiornala dopo ogni giornata: modifica i numeri e salva, oppure carica un CSV (squadra_fanta, pg, v, p, s, gf, gs, punti, fantapunti_totali, penalita). I punti includono già le penalità. Ultimo aggiornamento: {data.dates.classifica ? new Date(data.dates.classifica).toLocaleDateString('it-IT') : 'dati pubblicati'}.</p>
      <div className="scroll">
        <table className="compact edit">
          <thead><tr><th>Squadra</th>{COLS.map(([, l]) => <th key={l} className="num">{l}</th>)}</tr></thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.squadra}>
                <td>{r.squadra}</td>
                {COLS.map(([k, l]) => (
                  <td key={k} className="num">
                    <input aria-label={`${l} ${r.squadra}`} type="number" step={k === 'fantapunti' ? 0.5 : 1} value={r[k] as number}
                      onChange={(e) => setRows(edit.map((x) => (x.squadra === r.squadra ? { ...x, [k]: +e.target.value } : x)))} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row">
        {rows && <button className="pri" onClick={() => { setData({ classifica: rows }, 'classifica'); setRows(null); }}>Salva classifica</button>}
        {rows && <button onClick={() => setRows(null)}>Annulla modifiche</button>}
        <label className="file" style={{ flex: '0 0 auto', marginTop: 0 }}>
          <input type="file" accept=".csv" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''; setErr('');
            if (!f) return;
            try { setPreview(parseClassifica(await f.text())); } catch (x) { setErr(x instanceof Error ? x.message : String(x)); }
          }} />
          <span>Carica CSV…</span>
        </label>
        <button onClick={() => download('classifica.csv', classificaToCsv(edit), 'text/csv')}>Scarica CSV</button>
        {data.classifica && <button className="link" onClick={() => setState((s) => ({ ...s, data: { ...s.data, classifica: null } }))}>Torna alla classifica pubblicata</button>}
      </div>
      {err && <p className="err">{err}</p>}
      {preview && (
        <div className="pending card" style={{ marginTop: 12 }}>
          <b>Anteprima classifica</b>
          <p>{preview.length} squadre · giornate giocate {Math.max(...preview.map((r) => r.pg))}
            {preview.some((r) => !classifica.find((c) => c.squadra === r.squadra)) && <> · <span className="err">squadre nuove o con nome diverso: {preview.filter((r) => !classifica.find((c) => c.squadra === r.squadra)).map((r) => r.squadra).join(', ')}</span></>}</p>
          <p className="s">{preview.map((r) => { const o = classifica.find((c) => c.squadra === r.squadra); return `${r.squadra} ${o ? `${o.punti}→` : ''}${r.punti}`; }).join(' · ')}</p>
          <div className="row"><button className="pri" onClick={() => { setData({ classifica: preview }, 'classifica'); setPreview(null); }}>Applica</button><button onClick={() => setPreview(null)}>Annulla</button></div>
        </div>
      )}
    </div>
  );
}

function CalendarioBox() {
  const { data } = useApp();
  const { calendario, rose } = useDerived();
  const [err, setErr] = useState('');
  const g = calendario ? Object.keys(calendario).length : 0;
  return (
    <div className="card">
      <p className="hint">Facoltativo. CSV con colonne giornata, casa, trasferta (una riga per partita). Senza calendario la proiezione usa un girone all'italiana casuale.</p>
      <p className="s">{calendario ? `Calendario caricato: ${g} giornate${data.dates.calendario ? ` (${new Date(data.dates.calendario).toLocaleDateString('it-IT')})` : ' (pubblicato)'}` : 'Nessun calendario: girone casuale.'}</p>
      <div className="row">
        <label className="file" style={{ flex: '0 0 auto', marginTop: 0 }}>
          <input type="file" accept=".csv" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''; setErr('');
            if (!f) return;
            try {
              const cal = parseCalendario(await f.text());
              const sconosciute = [...new Set(Object.values(cal).flat(2))].filter((t) => !rose.teams.includes(t));
              if (sconosciute.length) throw new Error(`Squadre non presenti nelle rose: ${sconosciute.join(', ')}`);
              if (confirm(`Calendario con ${Object.keys(cal).length} giornate. Applicare?`)) setData({ calendario: cal }, 'calendario');
            } catch (x) { setErr(x instanceof Error ? x.message : String(x)); }
          }} />
          <span>Carica calendario…</span>
        </label>
        {data.calendario && <button className="link" onClick={() => setState((s) => ({ ...s, data: { ...s.data, calendario: null } }))}>Rimuovi</button>}
      </div>
      {err && <p className="err">{err}</p>}
    </div>
  );
}

function RegoleEditor() {
  const { regole } = useApp();
  const [r, setR] = useState<Regole | null>(null);
  const x = r ?? regole;
  const set = (patch: Partial<Regole>) => setR({ ...x, ...patch });
  const moduliOk = x.moduli.every((m) => parseModulo(m));
  return (
    <div className="card">
      <div className="cols">
        <div>
          <b>Modificatore difesa</b>
          <p className="hint">Con almeno {x.mod.minDifensori} difensori schierati, media dei VOTI del portiere e dei 3 migliori difensori.</p>
          <table className="compact edit">
            <tbody>
              <tr><td>Sotto</td><td><input type="number" step={0.05} value={x.mod.base} onChange={(e) => set({ mod: { ...x.mod, base: +e.target.value } })} aria-label="Soglia minima" /></td><td>→ 0</td></tr>
              <tr><td>Uguale a {x.mod.base}</td><td /><td>→ +<input type="number" value={x.mod.eq} onChange={(e) => set({ mod: { ...x.mod, eq: +e.target.value } })} aria-label="Bonus alla soglia" style={{ width: 60 }} /></td></tr>
              {x.mod.fasce.map(([th, b], i) => (
                <tr key={i}>
                  <td>Fino a</td>
                  <td><input type="number" step={0.05} value={th} aria-label={`Fascia ${i + 1}`} onChange={(e) => set({ mod: { ...x.mod, fasce: x.mod.fasce.map((f, j) => (j === i ? [+e.target.value, f[1]] : f)) } })} /></td>
                  <td>→ +<input type="number" value={b} aria-label={`Bonus fascia ${i + 1}`} style={{ width: 60 }} onChange={(e) => set({ mod: { ...x.mod, fasce: x.mod.fasce.map((f, j) => (j === i ? [f[0], +e.target.value] : f)) } })} /></td>
                </tr>
              ))}
              <tr><td>Oltre</td><td>{x.mod.fasce.at(-1)?.[0]}</td><td>→ +<input type="number" value={x.mod.max} aria-label="Bonus massimo" style={{ width: 60 }} onChange={(e) => set({ mod: { ...x.mod, max: +e.target.value } })} /></td></tr>
              <tr><td>Difensori minimi</td><td><input type="number" min={3} max={5} value={x.mod.minDifensori} aria-label="Difensori minimi" onChange={(e) => set({ mod: { ...x.mod, minDifensori: +e.target.value } })} /></td><td /></tr>
            </tbody>
          </table>
        </div>
        <div>
          <b>Gol e punti</b>
          <div className="ed-grid">
            <div><label htmlFor="g-s">Soglia primo gol (fantapunti)</label><input id="g-s" type="number" value={x.gol.soglia} onChange={(e) => set({ gol: { ...x.gol, soglia: +e.target.value } })} /></div>
            <div><label htmlFor="g-p">Un gol in più ogni</label><input id="g-p" type="number" value={x.gol.passo} onChange={(e) => set({ gol: { ...x.gol, passo: +e.target.value } })} /></div>
            <div><label htmlFor="p-v">Punti vittoria</label><input id="p-v" type="number" value={x.punti.v} onChange={(e) => set({ punti: { ...x.punti, v: +e.target.value } })} /></div>
            <div><label htmlFor="p-p">Punti pareggio</label><input id="p-p" type="number" value={x.punti.p} onChange={(e) => set({ punti: { ...x.punti, p: +e.target.value } })} /></div>
          </div>
          <label htmlFor="mods">Moduli ammessi (separati da virgola)</label>
          <input id="mods" value={x.moduli.join(', ')} onChange={(e) => set({ moduli: e.target.value.split(',').map((m) => m.trim()).filter(Boolean) })} />
          {!moduliOk && <p className="err">Formato modulo: D-C-A con somma 10 (es. 4-3-3)</p>}
        </div>
      </div>
      <div className="row">
        {r && <button className="pri" disabled={!moduliOk} onClick={() => { setState((s) => ({ ...s, regole: r })); setR(null); }}>Salva regole</button>}
        {r && <button onClick={() => setR(null)}>Annulla</button>}
        <button onClick={() => setR(REGOLE_DEFAULT)}>Regole di default</button>
      </div>
    </div>
  );
}

function TaraturaEditor() {
  const { taratura } = useApp();
  const { taratura: tar } = useDerived();
  const lab = (it: { t: string; n?: string | number; own?: number; other?: number }) => (it.t === 'g' ? it.n : it.t === 'p' ? `pick ${it.n}` : it.t === 'c' ? `${it.n} crediti` : `swap ${it.own}↔${it.other}`);
  return (
    <div className="card">
      <p className="hint">Si aggiungono dal valutatore con “Aggiungi alla taratura”. Qui cambi il giudizio della lega o li togli.</p>
      <ul className="plain" style={{ maxHeight: 'none' }}>
        {tar.map((t, i) => (
          <li key={i} className="unm">
            <span><b>{t.teamA}</b> → {t.itemsA.map(lab).join(' + ')} ↔ <b>{t.teamB}</b> → {t.itemsB.map(lab).join(' + ')} <span className="s">{t.data}</span></span>
            <span className="row" style={{ margin: 0 }}>
              <select aria-label="Giudizio della lega" value={t.giudizio} onChange={(e) => setState((s) => ({ ...s, taratura: tar.map((x, j) => (j === i ? { ...x, giudizio: e.target.value } : x)) }))}>
                <option value="equo">equo</option>
                <option value={`a favore di ${t.teamA}`}>a favore di {t.teamA}</option>
                <option value={`a favore di ${t.teamB}`}>a favore di {t.teamB}</option>
              </select>
              <button className="x" aria-label="Togli dalla taratura" onClick={() => setState((s) => ({ ...s, taratura: tar.filter((_, j) => j !== i) }))}>✕</button>
            </span>
          </li>
        ))}
      </ul>
      {taratura && <button className="link" onClick={() => setState((s) => ({ ...s, taratura: null }))}>Torna agli scambi pubblicati</button>}
      <button className="link" style={{ marginLeft: 12 }} onClick={() => download('scambi_taratura.json', JSON.stringify(tar.map((t) => ({ data: t.data, squadra_a: t.teamA, cede_a: t.itemsA.map(lab), squadra_b: t.teamB, cede_b: t.itemsB.map(lab), giudizio_lega: t.giudizio, note: t.note })), null, 2), 'application/json')}>Scarica scambi_taratura.json</button>
    </div>
  );
}

function DefaultLega() {
  return (
    <div className="card">
      <p className="hint">
        Salva pesi, rischio retrocessione, regole di punteggio, correzioni dei giocatori, alias e scambi di taratura come <b>default della lega</b>:
        scarica <code>config_lega.json</code>, mettilo nella cartella <code>public/dati/</code> del progetto e ripubblica (vedi README).
        Da quel momento chi apre il sito per la prima volta parte da questi valori, e “Ripristina default” torna a questi.
      </p>
      <button className="pri" onClick={() => {
        const c = exportConfig(false);
        download('config_lega.json', JSON.stringify(c, null, 1), 'application/json');
      }}>Salva come default della lega</button>
    </div>
  );
}
