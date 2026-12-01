import { leagueDefaults, setSettings, setState, useApp, useDerived } from '../store';
import { REL_DEFAULT } from '../model/model';
import type { Settings } from '../model/types';

type BoolKey = 'modOn' | 'bonusSep' | 'rigOn' | 'mantraOn' | 'decayOn' | 'formaAuto';
type NumKey = Exclude<keyof Settings, 'rel' | BoolKey>;
const FLAGS: [BoolKey, string][] = [
  ['modOn', 'Modificatore difesa nel valore di portieri e difensori'],
  ['bonusSep', 'Bonus (fantamedia − media voto) stimati a parte, stagione scorsa a metà peso'],
  ['rigOn', 'Rigoristi: rigori tolti dai bonus e sostituiti dal valore atteso dei rigori futuri'],
  ['mantraOn', 'Bonus di partenza per ruolo Mantra (ali, trequartisti, punte, mediani…)'],
  ['decayOn', 'La stagione scorsa pesa sempre meno man mano che si gioca'],
  ['formaAuto', 'Senza voti di giornata, forma = fantamedia di quest’anno rispetto alla scorsa'],
];
const SLIDERS: [NumKey, string, number, number, number, string?][] = [
  ['wF', 'Peso dell’FVM Fantacalcio.it nella quotazione', 0, 1, 0.1, '0 = solo Fantacalcio-Online, 1 = solo FVM (pesato nel ruolo FantaMaster)'],
  ['formaPeso', 'Peso della forma attuale', 0, 4, 0.25, 'moltiplica la forma (ultime giornate, o stagione in corso vs scorsa)'],
  ['formaMax', 'Effetto massimo della forma sulla stagione in corso', 0.05, 0.5, 0.05, 'es. 0,3 = fino a ±30% del rendimento di quest’anno'],
  ['N', 'Stagioni considerate', 2, 6, 1],
  ['w0', 'Quota di stagione ancora da giocare', 0.2, 1, 0.05, '(38 − giornate giocate) / 38'],
  ['dA', 'Sconto squadra A', 0.5, 1, 0.05],
  ['dB', 'Sconto squadra B', 0.5, 1, 0.05],
  ['c', 'Punti per 1 credito FantaMaster', 0.5, 3, 0.1],
  ['cu', 'Utilità dei crediti negli scambi', 0, 1, 0.05],
  ['rp', 'Livello del rimpiazzo (svincolati)', 0, 1.5, 0.05],
  ['al', 'Peso statistiche (titolarità × fantamedia)', 0, 1, 0.05],
  ['dq', 'Qualità del draft rispetto agli svincolati di oggi', 0.5, 1.5, 0.05],
  ['gkShift', 'Portieri: curva età spostata di (anni)', 0, 3, 1, 'i portieri calano più tardi; 0 = come gli altri'],
  ['KM', 'Modificatore difesa: punti per +1 di media voto', 0, 30, 1, 'bonus = KM × titolarità × (media voto stimata − 6), ×0,75 per i difensori'],
];

export function WeightsPanel({ compact = false }: { compact?: boolean }) {
  const { settings: S } = useApp();
  const { squadre } = useDerived();
  return (
    <div>
      <div className="grid">
        {SLIDERS.map(([k, l, a, b, st, hint]) => (
          <div key={k}>
            <label htmlFor={`s_${k}`}>{l} <output>{S[k]}</output></label>
            <input type="range" id={`s_${k}`} min={a} max={b} step={st} value={S[k]}
              onChange={(e) => setSettings({ [k]: +e.target.value })} />
            {hint && <div className="hint">{hint}</div>}
          </div>
        ))}
      </div>
      {FLAGS.map(([k, l]) => (
        <label className="chk" key={k}>
          <input type="checkbox" checked={S[k]} disabled={(k === 'rigOn' || k === 'mantraOn') && !S.bonusSep}
            onChange={(e) => setSettings({ [k]: e.target.checked })} />
          {l}
        </label>
      ))}
      <p className="hint">
        Sconto: quanto conta una stagione futura rispetto a quella in corso, per la squadra che <b>riceve</b>.
        Più basso se vuole vincere subito, più alto se ricostruisce.
      </p>
      <div className="row" style={{ marginTop: 8 }}>
        <label className="chk" htmlFor="giornate" style={{ flex: '0 0 auto' }}>Giornate giocate</label>
        <input id="giornate" type="number" min={0} max={38} style={{ maxWidth: 100 }}
          value={Math.round(38 - S.w0 * 38)}
          onChange={(e) => setSettings({ w0: Math.round(((38 - Math.max(0, Math.min(38, +e.target.value))) / 38) * 100) / 100 })} />
        <button onClick={() => setState((s) => ({ ...s, settings: leagueDefaults().settings }))}>Ripristina default</button>
        {!compact && (
          <button onClick={() => { if (confirm('Cancellare tutte le correzioni manuali dei giocatori?')) setState((s) => ({ ...s, adj: {} })); }}>
            Azzera correzioni giocatori
          </button>
        )}
      </div>
      <details style={{ marginTop: 14 }} open={!compact}>
        <summary>Rischio retrocessione per squadra di Serie A (probabilità questa stagione)</summary>
        <div className="rel">
          {squadre.map((sq) => (
            <label key={sq}>
              {sq}
              <input type="number" min={0} max={1} step={0.05} value={S.rel[sq] ?? 0}
                onChange={(e) => setSettings({ rel: { ...S.rel, [sq]: Math.max(0, Math.min(1, +e.target.value || 0)) } })} />
            </label>
          ))}
        </div>
        <p className="hint">
          Valori iniziali dalla classifica di inizio dicembre 2026. Chi retrocede lascia la lega: il proprietario recupera la quotazione FantaMaster piena.
          <button className="link" onClick={() => setSettings({ rel: Object.fromEntries(squadre.map((s) => [s, REL_DEFAULT[s] ?? 0])) })}>Ripristina retrocessioni</button>
        </p>
      </details>
    </div>
  );
}

