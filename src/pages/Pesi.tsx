import { WeightsPanel } from '../ui/WeightsPanel';

export function Pesi() {
  return (
    <section className="band">
      <div className="wrap">
        <h2>Pesi del modello</h2>
        <div className="card"><WeightsPanel /></div>
        <h2 style={{ marginTop: 28 }}>Come funziona</h2>
        <div className="card prose">
          <p>Ogni giocatore vale la somma, sulle prossime stagioni, del rendimento sopra il livello di uno svincolato (quotazione corretta per l'età e, nella stagione in corso, mescolata con titolarità e fantamedia), scontata per stagione.</p>
          <p>Ogni anno può lasciare la lega (cessione all'estero o retrocessione): in quel caso il proprietario recupera la quotazione FantaMaster piena. Un giocatore non vale mai meno della metà della sua quotazione FantaMaster, che è quanto si recupera svincolandolo.</p>
          <p>Pick: valore dell'n-esimo miglior svincolato di oggi. Crediti: crediti × punti per credito × utilità.</p>
        </div>
      </div>
    </section>
  );
}
