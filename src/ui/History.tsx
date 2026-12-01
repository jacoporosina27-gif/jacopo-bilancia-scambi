import { historyOf, useApp } from '../store';

/** Andamento delle quotazioni di un giocatore negli import. */
export function History({ nome }: { nome: string }) {
  const { history } = useApp();
  const h = historyOf(history, nome);
  if (h.length < 2) return <div className="s">Storico quotazioni: un solo rilevamento ({h[0] ? new Date(h[0][0]).toLocaleDateString('it-IT') : '–'}).</div>;
  const first = h[0];
  const last = h[h.length - 1];
  const dq = last[1] - first[1];
  const dqf = last[2] - first[2];
  const sign = (x: number) => (x > 0 ? `+${x}` : `${x}`);
  return (
    <div className="hist">
      <div className="s">
        Storico quotazioni: quot. <b className={dq > 0 ? 'ok' : dq < 0 ? 'no' : ''}>{sign(dq)}</b> · FM <b className={dqf > 0 ? 'ok' : dqf < 0 ? 'no' : ''}>{sign(dqf)}</b> dal {new Date(first[0]).toLocaleDateString('it-IT')}
      </div>
      <ol className="histlist">
        {h.map(([d, q, qf]) => <li key={d}><span>{new Date(d).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })}</span> {q} · FM {qf}</li>)}
      </ol>
    </div>
  );
}
