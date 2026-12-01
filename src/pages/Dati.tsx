import { useState, type ReactNode } from 'react';
import { applyData, buildDerived, setAlias, setState, today, useApp, useDerived, type DataSet } from '../store';
import type { RoseImport } from '../import/parsers';
import type { FcoRow, FmRow } from '../import/listone';
import type { Player } from '../model/types';
import type { Rose } from '../data/base';
import { BASE_DATE } from '../data/base';

const fmtDate = (d?: string) => (d ? new Date(d).toLocaleDateString('it-IT') : `${new Date(BASE_DATE).toLocaleDateString('it-IT')} (dati inclusi)`);

interface Pending {
  kind: 'fco' | 'fm' | 'rose';
  file: string;
  patch: Partial<Omit<DataSet, 'dates'>>;
  summary: ReactNode;
}

export function Dati() {
  const { data, aliases } = useApp();
  const { players, match, rose } = useDerived();
  const [date, setDate] = useState(today());
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load(kind: Pending['kind'], f: File) {
    setError('');
    setPending(null);
    setBusy(true);
    try {
      const { parseFcoWorkbook, parseFmLines, parseFmWorkbook, parseRoseWorkbook, pdfToLines, readWorkbook } = await import('../import/parsers');
      const buf = new Uint8Array(await f.arrayBuffer());
      if (kind === 'fco') {
        const rows = parseFcoWorkbook(readWorkbook(buf));
        setPending({ kind, file: f.name, patch: { fco: rows }, summary: diffSummary(players, { ...data, fco: rows }, aliases) });
      } else if (kind === 'fm') {
        const rows: FmRow[] = f.name.toLowerCase().endsWith('.pdf') ? parseFmLines(await pdfToLines(buf)) : parseFmWorkbook(readWorkbook(buf));
        if (!rows.length) throw new Error('Nessun giocatore trovato: il PDF deve avere il testo estraibile (non una scansione)');
        setPending({ kind, file: f.name, patch: { fm: rows }, summary: diffSummary(players, { ...data, fm: rows }, aliases) });
      } else {
        const r = parseRoseWorkbook(readWorkbook(buf));
        const nuovo: Rose = { owners: r.owners, teams: r.teams, crediti: r.crediti };
        setPending({ kind, file: f.name, patch: { rose: nuovo }, summary: roseSummary(players, rose, r) });
      }
    } catch (e) {
      setError(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  const reset = (k: keyof DataSet['dates']) =>
    setState((s) => {
      const dates = { ...s.data.dates };
      delete dates[k];
      return { ...s, data: { ...s.data, [k]: null, dates } };
    });

  const sources: [Pending['kind'], string, string, string][] = [
    ['fco', 'Listone Fantacalcio-Online', '.xlsx', 'Aggiorna età e quotazione (rendimento). Stesso formato di quotazioni_fantacalcio_online.xlsx.'],
    ['fm', 'Quotazioni e ruoli FantaMaster', '.pdf,.csv,.xlsx', 'Aggiorna ruoli, squadra e quotazione FantaMaster (valore di svincolo). PDF esportato da FantaMaster oppure CSV/Excel con colonne Nome, Squadra, Ruolo, Quotazione.'],
    ['rose', 'Rose della lega', '.xlsx', "Export dall'app della lega: un foglio per squadra, riga 1 \"NOME SQUADRA (X MILIONI)\"."],
  ];

  return (
    <section className="band">
      <div className="wrap">
        <h2>Aggiorna i dati</h2>
        <p className="hint">Carica i file: vedi un'anteprima delle differenze e confermi. I dati restano in questo browser; ogni import di quotazioni viene salvato nello storico.</p>
        <div className="row" style={{ maxWidth: 360 }}>
          <div>
            <label htmlFor="imp-date">Data dell'aggiornamento</label>
            <input id="imp-date" type="date" value={date} onChange={(e) => setDate(e.target.value || today())} />
          </div>
        </div>
        <div className="cards3">
          {sources.map(([k, title, accept, desc]) => (
            <div className="card" key={k}>
              <b>{title}</b>
              <p className="hint">{desc}</p>
              <p className="s">Ultimo aggiornamento: {fmtDate(data.dates[k])}</p>
              <label className="file">
                <input type="file" accept={accept} disabled={busy}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) load(k, f); e.target.value = ''; }} />
                <span>Scegli file…</span>
              </label>
              {data[k] && <button className="link" onClick={() => reset(k)}>Torna ai dati inclusi nell'app</button>}
            </div>
          ))}
        </div>
        {busy && <p className="s">Lettura del file…</p>}
        {error && <p className="err" role="alert">{error}</p>}
        {pending && (
          <div className="card pending">
            <b>Anteprima: {pending.file}</b>
            {pending.summary}
            <div className="row">
              <button className="pri" onClick={() => { applyData(pending.patch, pending.kind, date); setPending(null); }}>Applica aggiornamento del {new Date(date).toLocaleDateString('it-IT')}</button>
              <button onClick={() => setPending(null)}>Annulla</button>
            </div>
          </div>
        )}

        <h2 style={{ marginTop: 32 }}>Abbinamento nomi</h2>
        <p className="hint">
          I due listoni si abbinano per squadra e cognome (con l'iniziale del nome per gli omonimi). Qui trovi i giocatori rimasti senza coppia:
          scegli a mano il corrispondente e l'abbinamento viene salvato come alias.
        </p>
        <Unmatched fmOnly={match.fmOnly} fcoOnly={match.fcoOnly} />
        {Object.keys(aliases).length > 0 && (
          <>
            <h3>Alias salvati</h3>
            <ul className="plain">
              {Object.entries(aliases).map(([fm, fco]) => (
                <li key={fm}>{fm} = {fco} <button className="link" onClick={() => setAlias(fm, null)}>rimuovi</button></li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

function Unmatched({ fmOnly, fcoOnly }: { fmOnly: FmRow[]; fcoOnly: FcoRow[] }) {
  const [all, setAll] = useState(false);
  // solo FantaMaster con qf > 1 o con candidati in squadra sono i più interessanti
  const list = all ? fmOnly : fmOnly.filter((r) => fcoOnly.some((c) => c.squadra === r.squadra) || r.qf > 1);
  return (
    <div className="cols">
      <div className="card">
        <b>In FantaMaster ma non in Fantacalcio-Online ({fmOnly.length})</b>
        <p className="hint">Senza abbinamento usano la quotazione FantaMaster come rendimento ed età sconosciuta.</p>
        <ul className="plain">
          {list.map((r) => {
            const cands = [...fcoOnly].sort((a, b) => Number(b.squadra === r.squadra) - Number(a.squadra === r.squadra));
            return (
              <li key={r.nome} className="unm">
                <span>{r.nome} <span className="tag">{r.ruolo}</span> <span className="s">{r.squadra} · FM {r.qf}</span></span>
                <select aria-label={`Abbina ${r.nome}`} value="" onChange={(e) => e.target.value && setAlias(r.nome, e.target.value)}>
                  <option value="">Abbina a…</option>
                  {cands.map((c) => <option key={c.nomeCompleto} value={c.nomeCompleto}>{c.nomeCompleto} ({c.squadra}, {c.ruolo})</option>)}
                </select>
              </li>
            );
          })}
        </ul>
        {!all && list.length < fmOnly.length && <button className="link" onClick={() => setAll(true)}>Mostra tutti</button>}
      </div>
      <div className="card">
        <b>In Fantacalcio-Online ma non in FantaMaster ({fcoOnly.length})</b>
        <p className="hint">Senza abbinamento hanno quotazione FantaMaster 0 e ruolo preso da Fantacalcio-Online.</p>
        <ul className="plain">
          {fcoOnly.map((c) => <li key={c.nomeCompleto}>{c.nomeCompleto} <span className="tag">{c.ruolo}</span> <span className="s">{c.squadra} · quot. {c.q}</span></li>)}
        </ul>
      </div>
    </div>
  );
}

function diffSummary(before: Player[], data: DataSet, aliases: Record<string, string>): ReactNode {
  const { players, match } = buildDerived(data, aliases);
  const old = new Map(before.map((p) => [p.nome, p]));
  const changes = players
    .map((p) => ({ p, o: old.get(p.nome) }))
    .filter(({ p, o }) => !o || o.q !== p.q || o.qf !== p.qf || o.ruolo !== p.ruolo || o.squadra !== p.squadra || o.eta !== p.eta);
  const nuovi = changes.filter((c) => !c.o);
  const usciti = before.filter((p) => !players.some((x) => x.nome === p.nome));
  const top = changes.filter((c) => c.o).sort((a, b) => Math.abs(b.p.q - b.o!.q) + Math.abs(b.p.qf - b.o!.qf) - Math.abs(a.p.q - a.o!.q) - Math.abs(a.p.qf - a.o!.qf)).slice(0, 15);
  return (
    <div>
      <p>
        {players.length} giocatori · {changes.length - nuovi.length} modificati · {nuovi.length} nuovi · {usciti.length} non più presenti ·
        senza abbinamento: {match.fmOnly.length} solo FantaMaster, {match.fcoOnly.length} solo FCO
      </p>
      {top.length > 0 && (
        <div className="scroll">
          <table className="compact">
            <thead><tr><th>Giocatore</th><th>Squadra</th><th className="num">Quot.</th><th className="num">FM</th><th>Altro</th></tr></thead>
            <tbody>
              {top.map(({ p, o }) => (
                <tr key={p.nome}>
                  <td>{p.nome}</td><td>{p.squadra}</td>
                  <td className="num">{o!.q} → <b>{p.q}</b></td>
                  <td className="num">{o!.qf} → <b>{p.qf}</b></td>
                  <td className="s">{[o!.ruolo !== p.ruolo && `ruolo ${o!.ruolo}→${p.ruolo}`, o!.squadra !== p.squadra && `da ${o!.squadra}`, o!.eta !== p.eta && `età ${o!.eta ?? '?'}→${p.eta ?? '?'}`].filter(Boolean).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {nuovi.length > 0 && <p className="s">Nuovi: {nuovi.slice(0, 30).map((c) => c.p.nome).join(', ')}{nuovi.length > 30 ? '…' : ''}</p>}
      {usciti.length > 0 && <p className="s">Non più presenti: {usciti.slice(0, 30).map((p) => p.nome).join(', ')}{usciti.length > 30 ? '…' : ''}</p>}
    </div>
  );
}

const QUOTE = { P: 4, D: 10, C: 9, A: 7 } as const;

function roseSummary(players: Player[], prev: Rose, r: RoseImport): ReactNode {
  const byName = new Map(players.map((p) => [p.nome, p]));
  const missing = Object.keys(r.owners).filter((n) => !byName.has(n));
  const moved = Object.entries(r.owners).filter(([n, t]) => prev.owners[n] && prev.owners[n] !== t);
  const added = Object.keys(r.owners).filter((n) => !prev.owners[n]);
  const removed = Object.keys(prev.owners).filter((n) => !r.owners[n]);
  return (
    <div>
      <p>{r.teams.length} squadre · {Object.keys(r.owners).length} giocatori · {moved.length} cambi di squadra · {added.length} nuovi in rosa · {removed.length} usciti dalle rose</p>
      <div className="scroll">
        <table className="compact">
          <thead><tr><th>Squadra</th><th className="num">Crediti</th><th className="num">P</th><th className="num">D</th><th className="num">C</th><th className="num">A</th></tr></thead>
          <tbody>
            {r.teams.map((t) => {
              const cnt = { P: 0, D: 0, C: 0, A: 0 };
              for (const p of r.rosters[t]) {
                const ru = (byName.get(p.nome)?.ruolo ?? p.ruolo) as keyof typeof cnt;
                if (ru in cnt) cnt[ru]++;
              }
              return (
                <tr key={t}>
                  <td>{t}{!prev.teams.includes(t) && <span className="tag acc">nuova</span>}</td>
                  <td className="num">{r.crediti[t]}</td>
                  {(['P', 'D', 'C', 'A'] as const).map((k) => <td key={k} className={`num ${cnt[k] !== QUOTE[k] ? 'no' : ''}`}>{cnt[k]}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {moved.length > 0 && <p className="s">Cambi di squadra: {moved.map(([n, t]) => `${n} (${prev.owners[n]} → ${t})`).join(', ')}</p>}
      {added.length > 0 && <p className="s">Nuovi in rosa: {added.join(', ')}</p>}
      {removed.length > 0 && <p className="s">Usciti dalle rose: {removed.join(', ')}</p>}
      {missing.length > 0 && <p className="err">Non trovati nel listone (non verranno valutati finché non aggiorni FantaMaster): {missing.join(', ')}</p>}
    </div>
  );
}
