import Papa from 'papaparse';
import { stat } from '../model/model';
import type { Player } from '../model/types';

/**
 * Listone unificato in CSV (stesso formato di public/dati/listone.csv), per pubblicare
 * i dati aggiornati dall'app. Le colonne "stimate" sono calcolate con il metodo del prototipo (per controllo).
 */
export function listoneToCsv(players: Player[]): string {
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const rows = players.map((p) => {
    const s = stat(p);
    // solo Fantacalcio-Online (non in FantaMaster): nome vuoto, come nel listone originale
    const fcoOnly = !p.qf && !!p.nomeCompleto;
    return {
      nome: fcoOnly ? '' : p.nome,
      nome_completo: p.nomeCompleto,
      squadra: p.squadra,
      ruolo: p.ruolo,
      trequartista: fcoOnly ? '' : p.trequartista ? 'SI' : 'NO',
      eta: p.eta ?? '',
      quotazione: p.q,
      quotazione_fantamaster: p.qf || '',
      prestito: '',
      scadenza_contratto: '',
      note: !p.nomeCompleto ? 'solo Fantamaster: età mancante, quotazione = Fantamaster' : fcoOnly ? 'non presente in Fantamaster: ruolo dal primo file' : '',
      fantacalcio_id: p.fcId,
      pv_2026_27: p.pv,
      giornate_squadra: p.g,
      fm_2026_27: p.fm,
      gol_2026_27: p.gol ?? '',
      assist_2026_27: p.ass ?? '',
      pv_2025_26: p.ppv,
      fm_2025_26: p.pfm,
      titolarita_stimata: r2(s.tit),
      quotazione_da_statistiche: Math.round(s.qs * 10) / 10,
      mv_2026_27: p.mv,
      mv_2025_26: p.pmv,
      mv_stimata: r2(s.mvb),
      fm_stimata: r2(s.fmb),
      ruolo_mantra: p.rm ?? '',
      rc_2026_27: p.rc ?? 0,
      rsegnati_2026_27: p.rpiu ?? 0,
      rsbagliati_2026_27: p.rmeno ?? 0,
      rc_2025_26: p.prc ?? 0,
      rsegnati_2025_26: p.prpiu ?? 0,
      rsbagliati_2025_26: p.prmeno ?? 0,
      fvm: p.fvm ?? '',
      qt_a_fantacalcio_it: p.qtA ?? '',
      ruolo_fantacalcio_it: p.rFc ?? '',
      ceduto: p.ceduto ? 'SI' : '',
    };
  });
  return Papa.unparse(rows) + '\n';
}
