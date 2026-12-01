import { setAdj } from '../store';
import { MERCATO_LABEL, type Mercato, type Player, type PlayerAdj } from '../model/types';
import { stat } from '../model/model';
import { pct, signedPct } from './format';

/** Correzioni manuali di un giocatore (salvate per giocatore, valgono in tutta l'app). */
export function PlayerEditor({ p, adj }: { p: Player; adj: PlayerAdj | undefined }) {
  const a = adj ?? {};
  const est = stat(p, a.inj).tit;
  const id = (k: string) => `${k}-${p.nome}`;
  return (
    <div className="editor">
      <label className="chk">
        <input type="checkbox" checked={!!a.loan} onChange={(e) => setAdj(p.nome, { loan: e.target.checked })} />
        In prestito da club estero
      </label>
      <div className="ed-grid">
        <div>
          <label htmlFor={id('inj')}>Giornate saltate per infortunio/squalifica</label>
          <input id={id('inj')} type="number" min={0} max={38} value={a.inj ?? 0}
            onChange={(e) => setAdj(p.nome, { inj: Math.max(0, Math.min(38, +e.target.value || 0)) })} />
        </div>
        <div>
          <label htmlFor={id('tit')}>Titolarità % (vuoto = stimata {pct(est)})</label>
          <input id={id('tit')} type="number" min={0} max={100} placeholder={String(Math.round(est * 100))}
            value={a.tit == null ? '' : Math.round(a.tit * 100)}
            onChange={(e) => setAdj(p.nome, { tit: e.target.value === '' ? null : Math.max(0, Math.min(100, +e.target.value)) / 100 })} />
        </div>
        <div>
          <label htmlFor={id('mk')}>Voci di mercato</label>
          <select id={id('mk')} value={a.mercato ?? 'nessuna'} onChange={(e) => setAdj(p.nome, { mercato: e.target.value as Mercato })}>
            {Object.entries(MERCATO_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={id('fo')}>Forma recente (solo stagione in corso) <output>{signedPct(a.forma ?? 0)}</output></label>
          <input id={id('fo')} type="range" min={-15} max={15} step={1} value={Math.round((a.forma ?? 0) * 100)}
            onChange={(e) => setAdj(p.nome, { forma: +e.target.value / 100 })} />
        </div>
        <div>
          <label htmlFor={id('k')}>Correzione sulla quotazione <output>{signedPct(a.k ?? 0)}</output></label>
          <input id={id('k')} type="range" min={-30} max={30} step={1} value={Math.round((a.k ?? 0) * 100)}
            onChange={(e) => setAdj(p.nome, { k: +e.target.value / 100 })} />
        </div>
        <div>
          <label htmlFor={id('nota')}>Nota (rigorista, piazzati, cambio ruolo…)</label>
          <input id={id('nota')} type="text" value={a.nota ?? ''} onChange={(e) => setAdj(p.nome, { nota: e.target.value })} />
        </div>
      </div>
    </div>
  );
}

/** Etichette brevi per le correzioni attive. */
export function adjTags(a: PlayerAdj | undefined): string[] {
  if (!a) return [];
  const t: string[] = [];
  if (a.loan) t.push('prestito da estero');
  if (a.inj) t.push(`${a.inj} giornate saltate`);
  if (a.tit != null) t.push(`titolarità ${pct(a.tit)}`);
  if (a.mercato && a.mercato !== 'nessuna') t.push(MERCATO_LABEL[a.mercato].toLowerCase());
  if (a.forma) t.push(`forma ${signedPct(a.forma)}`);
  if (a.k) t.push(`correzione ${signedPct(a.k)}`);
  return t;
}
