import { useState, type ReactNode } from 'react';
import { applyData, buildDerived, exportConfig, importConfig, parseConfig, setAlias, setState, today, useApp, useDerived, type ConfigFile, type DataSet } from '../store';
import { BASE_SOURCES } from '../data/base';
import type { Stats } from '../import/listone';
import { LegaSection } from './Lega';
import type { RoseImport } from '../import/parsers';
import type { FcoRow, FmRow } from '../import/listone';
import type { Player } from '../model/types';
import type { Rose } from '../data/base';
import { BASE_DATE } from '../data/base';

const fmtDate = (d?: string) => (d ? new Date(d).toLocaleDateString('it-IT') : `${new Date(BASE_DATE).toLocaleDateString('it-IT')} (dati inclusi)`);

type Kind = 'fco' | 'fm' | 'fcit' | 'rose' | 'stats' | 'statsPrev' | 'voti';

interface Pending {
  kind: Kind;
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

  async function load(kind: Kind, f: File) {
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
      } else if (kind === 'stats' || kind === 'statsPrev') {
        const { parseStatsWorkbook } = await import('../import/parsers');
        const { buildStats, relinkPrevious } = await import('../import/stats');
        const { rows, stagione } = parseStatsWorkbook(readWorkbook(buf));
        const current: Record<string, Stats> = data.stats ?? BASE_SOURCES.stats;
        if (kind === 'stats') {
          const res = buildStats(players, rows, data.statsPrev, current);
          setPending({ kind, file: f.name, patch: { stats: res.stats }, summary: statsSummary(players, current, res.stats, stagione, res.senzaStat.length, res.righeOrfane.map((r) => `${r.nome} (${r.squadra})`)) });
        } else {
          const st = relinkPrevious(current, rows);
          const linked = Object.values(st).filter((x) => x.ppv > 0).length;
          setPending({ kind, file: f.name, patch: { stats: st, statsPrev: rows }, summary: <p>Stagione {stagione || '?'}: {rows.length} righe · {linked} giocatori del listone agganciati per Id con presenze nella stagione precedente.</p> });
        }
      } else if (kind === 'fcit') {
        const { parseFcitWorkbook } = await import('../import/parsers');
        const { attachFcit } = await import('../import/stats');
        const { rows, stagione } = parseFcitWorkbook(readWorkbook(buf));
        const current: Record<string, Stats> = data.stats ?? BASE_SOURCES.stats;
        const res = attachFcit(players, current, rows);
        const diversi = players.filter((p) => res.stats[p.nome]?.rFc && ['P', 'D', 'C', 'A'].includes(res.stats[p.nome].rFc!) && res.stats[p.nome].rFc !== p.ruolo);
        const cedutiInRosa = players.filter((p) => res.stats[p.nome]?.ceduto && rose.owners[p.nome]);
        const ch = players.filter((p) => (current[p.nome]?.fvm ?? 0) !== (res.stats[p.nome]?.fvm ?? 0));
        setPending({ kind, file: f.name, patch: { stats: res.stats }, summary: (
          <div>
            <p>Stagione {stagione || '?'} · FVM abbinato a {res.abbinati} giocatori del listone · {ch.length} FVM cambiati · {res.senza.length} senza quotazione Fantacalcio.it</p>
            <p className="s">Ruolo Fantacalcio.it diverso da FantaMaster ({diversi.length}): il loro FVM viene convertito nel ruolo FantaMaster. {diversi.map((p) => `${p.nome} ${res.stats[p.nome].rFc}→${p.ruolo}`).join(', ')}</p>
            {cedutiInRosa.length > 0 && <p className="err">In rosa ma tra i “Ceduti” di Fantacalcio.it: {cedutiInRosa.map((p) => `${p.nome} (${rose.owners[p.nome]})`).join(', ')}. Se è una cessione definitiva all'estero, impostalo nelle correzioni del giocatore (voci di mercato → ceduto); se è un prestito, mettilo fuori rosa.</p>}
          </div>
        ) });
      } else if (kind === 'voti') {
        const { parseVotiWorkbook } = await import('../import/parsers');
        const { attachVoti } = await import('../import/forma');
        const { giornata, rows } = parseVotiWorkbook(readWorkbook(buf), f.name);
        const g = giornata || Number(prompt('Numero della giornata?') || 0);
        if (!g) throw new Error('Numero della giornata non trovato nel file');
        const { voti, orfani } = attachVoti(rows, players);
        setPending({ kind, file: f.name, patch: { voti: { ...data.voti, [g]: voti } }, summary: (
          <div>
            <p>Giornata {g}: {rows.length} voti · {Object.keys(voti).length} abbinati ai giocatori del listone{data.voti[g] ? ' · sostituisce la giornata già caricata' : ''}.</p>
            {orfani.length > 0 && <p className="s">Non abbinati: {orfani.slice(0, 40).map((r) => `${r.nome} (${r.squadra})`).join(', ')}{orfani.length > 40 ? '…' : ''}</p>}
          </div>
        ) });
      } else {
        const r = parseRoseWorkbook(readWorkbook(buf));
        const fuori = Object.fromEntries(Object.entries(rose.fuori ?? {}).filter(([n, v]) => v && r.owners[n] === rose.owners[n]));
        const nuovo: Rose = { owners: r.owners, teams: r.teams, crediti: r.crediti, fuori };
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
      return { ...s, data: { ...s.data, [k]: k === 'voti' ? {} : null, dates } };
    });

  const sources: [Kind, string, string, string][] = [
    ['fco', 'Listone Fantacalcio-Online', '.xlsx', 'Aggiorna età e quotazione (rendimento). Stesso formato di quotazioni_fantacalcio_online.xlsx.'],
    ['fm', 'Quotazioni e ruoli FantaMaster', '.pdf,.csv,.xlsx', 'Aggiorna ruoli, squadra e quotazione FantaMaster (valore di svincolo). PDF esportato da FantaMaster oppure CSV/Excel con colonne Nome, Squadra, Ruolo, Quotazione.'],
    ['fcit', 'Quotazioni Fantacalcio.it (FVM)', '.xlsx', 'Excel “Quotazioni Fantacalcio” (fogli Tutti e Ceduti): usa solo FVM e quotazione. I ruoli di Fantacalcio.it servono a convertire l’FVM nel ruolo FantaMaster, mai come ruoli della lega.'],
    ['rose', 'Rose della lega', '.xlsx', "Export dall'app della lega: un foglio per squadra, riga 1 \"NOME SQUADRA (X MILIONI)\"."],
    ['stats', 'Statistiche stagione in corso', '.xlsx', 'Statistiche Fantacalcio.it (foglio "Tutti"): partite a voto, media voto, fantamedia. Ogni settimana.'],
    ['statsPrev', 'Statistiche stagione precedente', '.xlsx', 'Stesso formato, stagione scorsa: si aggancia per Id. Una volta a inizio stagione.'],
    ['voti', 'Voti di una giornata (forma)', '.xlsx', 'Excel della sezione Voti di Fantacalcio.it, una giornata per file. Servono almeno 3 giornate: la forma confronta le ultime 5 con la fantamedia stagionale (max ±15%).'],
  ];

  return (
    <section className="band">
      <div className="wrap">
        <h2>Dati e regole</h2>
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
              {k === 'voti'
                ? Object.keys(data.voti).length > 0 && <VotiList />
                : k !== 'fcit' && data[k] && <button className="link" onClick={() => reset(k)}>{k === 'statsPrev' ? 'Rimuovi' : "Torna ai dati inclusi nell'app"}</button>}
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

        <div className="card" style={{ marginTop: 16 }}>
          <b>Pubblica il listone aggiornato</b>
          <p className="hint">Scarica il listone unificato con tutti gli import fatti qui (quotazioni, FantaMaster, statistiche, FVM) e mettilo in <code>public/dati/listone.csv</code> per condividerlo con la lega (vedi README).</p>
          <button onClick={async () => { const { listoneToCsv } = await import('../data/listoneCsv'); downloadText('listone.csv', listoneToCsv(players)); }}>Scarica listone.csv</button>
        </div>

        <LegaSection />

        <h2 style={{ marginTop: 32 }}>Condividi la configurazione</h2>
        <ConfigBox />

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

function VotiList() {
  const { data } = useApp();
  const { forma } = useDerived();
  const gs = Object.keys(data.voti).map(Number).sort((a, b) => a - b);
  const top = Object.entries(forma).sort((a, b) => b[1] - a[1]);
  return (
    <div className="s">
      Giornate caricate: {gs.map((g) => (
        <span key={g} className="tag">{g} <button className="link" aria-label={`Rimuovi giornata ${g}`}
          onClick={() => setState((s) => { const v = { ...s.data.voti }; delete v[g]; return { ...s, data: { ...s.data, voti: v } }; })}>✕</button></span>
      ))}
      {top.length > 0 && <div>In forma: {top.filter(([, f]) => f > 0).slice(0, 5).map(([n, f]) => `${n} +${Math.round(f * 100)}%`).join(', ') || '—'} · Fuori forma: {top.slice(-5).reverse().filter(([, f]) => f < 0).map(([n, f]) => `${n} ${Math.round(f * 100)}%`).join(', ') || '—'}</div>}
    </div>
  );
}

function downloadText(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function ConfigBox() {
  const [cfg, setCfg] = useState<ConfigFile | null>(null);
  const [parts, setParts] = useState({ settings: true, adj: true, data: false });
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  return (
    <div className="card">
      <p className="hint">Esporta pesi, correzioni dei giocatori (infortuni, prestiti, voci di mercato, ±30%) e alias in un file JSON da mandare alla lega. Chi lo importa vede gli stessi valori.</p>
      <div className="row">
        <button className="pri" onClick={() => download(`bilancia-config-${today()}.json`, JSON.stringify(exportConfig(false), null, 1))}>Esporta configurazione</button>
        <button onClick={() => download(`bilancia-completa-${today()}.json`, JSON.stringify(exportConfig(true)))}>Esporta anche dati e storico</button>
        <label className="file" style={{ flex: '0 0 auto', marginTop: 0 }}>
          <input type="file" accept=".json,application/json" onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            setErr(''); setDone('');
            if (!f) return;
            try { const c = parseConfig(await f.text()); setCfg(c); setParts({ settings: true, adj: true, data: !!c.data }); }
            catch (x) { setErr(x instanceof Error ? x.message : String(x)); }
          }} />
          <span>Importa da file…</span>
        </label>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {done && <p className="ok" role="status">{done}</p>}
      {cfg && (
        <div className="pending card" style={{ marginTop: 12 }}>
          <b>File del {new Date(cfg.esportato).toLocaleString('it-IT')}</b>
          <label className="chk"><input type="checkbox" checked={parts.settings} onChange={(e) => setParts({ ...parts, settings: e.target.checked })} /> Pesi e rischio retrocessione</label>
          <label className="chk"><input type="checkbox" checked={parts.adj} onChange={(e) => setParts({ ...parts, adj: e.target.checked })} /> Correzioni di {Object.keys(cfg.adj ?? {}).length} giocatori e {Object.keys(cfg.aliases ?? {}).length} alias (sostituiscono le tue)</label>
          {cfg.data && <label className="chk"><input type="checkbox" checked={parts.data} onChange={(e) => setParts({ ...parts, data: e.target.checked })} /> Dati importati e storico quotazioni (sostituiscono i tuoi)</label>}
          <div className="row">
            <button className="pri" onClick={() => { importConfig(cfg, parts); setCfg(null); setDone('Configurazione importata.'); }}>Applica</button>
            <button onClick={() => setCfg(null)}>Annulla</button>
          </div>
        </div>
      )}
    </div>
  );
}

function statsSummary(players: Player[], before: Record<string, Stats>, after: Record<string, Stats>, stagione: string, senza: number, orfane: string[]): ReactNode {
  const ch = players
    .map((p) => ({ p, a: before[p.nome], b: after[p.nome] }))
    .filter(({ a, b }) => b && (!a || a.pv !== b.pv || a.fm !== b.fm));
  return (
    <div>
      <p>Stagione {stagione || '?'} · {players.length - senza} giocatori con statistiche · {senza} senza riga (non hanno giocato o non abbinati) · {ch.length} con presenze o fantamedia cambiate</p>
      {ch.length > 0 && (
        <div className="scroll">
          <table className="compact">
            <thead><tr><th>Giocatore</th><th>Squadra</th><th className="num">Partite a voto</th><th className="num">Media voto</th><th className="num">Fantamedia</th></tr></thead>
            <tbody>
              {ch.sort((x, y) => Math.abs(y.b.fm - (y.a?.fm ?? 0)) - Math.abs(x.b.fm - (x.a?.fm ?? 0))).slice(0, 12).map(({ p, a, b }) => (
                <tr key={p.nome}><td>{p.nome}</td><td>{p.squadra}</td>
                  <td className="num">{a?.pv ?? 0}/{a?.g ?? 0} → <b>{b.pv}/{b.g}</b></td>
                  <td className="num">{a?.mv || '–'} → <b>{b.mv || '–'}</b></td>
                  <td className="num">{a?.fm || '–'} → <b>{b.fm || '–'}</b></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {orfane.length > 0 && <p className="s">Righe non abbinate a nessun giocatore del listone ({orfane.length}): {orfane.slice(0, 40).join(', ')}{orfane.length > 40 ? '…' : ''}</p>}
    </div>
  );
}
