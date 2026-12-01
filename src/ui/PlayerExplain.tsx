import type { Breakdown } from '../model/model';
import type { Player, Settings } from '../model/types';
import { f0, pct } from './format';

export function PlayerInfo({ p }: { p: Player }) {
  return (
    <div className="s">
      {p.squadra} · {p.eta == null ? 'età ?' : `${p.eta} anni`} · quot. {p.q} · FM {p.qf}
    </div>
  );
}

/** Spiegazione del valore: rendimento, età, rischio uscita, minimo di svincolo. */
export function PlayerExplain({ p, b, S }: { p: Player; b: Breakdown; S: Settings }) {
  const atFloor = b.value <= b.floor + 1e-9;
  return (
    <div className="explain">
      <div className="s">
        Statistiche: {p.pv}/{p.g} partite a voto (scorsa stagione {p.ppv}/38), media voto {p.mv || '–'}, fantamedia {p.fm || '–'} · titolarità{' '}
        {pct(b.stat.tit)} · quotazione da statistiche {f0(b.stat.qs)}
      </div>
      <ul className="parts">
        <li><span>Rendimento in {S.N} stagioni</span><b>{f0(b.perf)}</b></li>
        {b.modPart > 0.5 && <li><span>di cui modificatore difesa (media voto stimata {b.stat.mvb.toFixed(2)})</span><b>+{f0(b.modPart)}</b></li>}
        <li><span>Recupero quotazione FM se lascia la Serie A</span><b>{f0(b.exit)}</b></li>
        <li><span>Valore residuo oltre l'orizzonte</span><b>{f0(b.residual)}</b></li>
        <li className={atFloor ? 'hl' : ''}><span>Minimo garantito (svincolo a metà FM)</span><b>{f0(b.floor)}</b></li>
      </ul>
      <div className="s">
        Rischio di perderlo entro {S.N} stagioni (estero o retrocessione): <b>{pct(b.pExit)}</b>
        {b.eta >= 30 ? ' · età in calo' : b.eta <= 22 ? ' · in crescita' : ''}
        {atFloor ? ' · vale il minimo di svincolo' : ''}
      </div>
    </div>
  );
}
