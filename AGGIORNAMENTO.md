# Aggiornamento per Claude Code (da usare se hai già iniziato con la versione precedente di PROMPT.md)

> Copia la cartella aggiornata sopra quella del progetto (o copia i file nuovi), poi scrivi a Claude Code:
> "Ho aggiornato PROMPT.md, regolamento.md e i dati. Leggi AGGIORNAMENTO.md, confronta con quello che hai già fatto e dimmi cosa devi cambiare prima di farlo."

## Cosa è cambiato
1. **Regole di punteggio** (`regolamento.md`, sezione "Punteggio della lega"): voti Gazzetta, gol a soglie 66 e +1 ogni 4, vittoria 3 / pareggio 1, e soprattutto il **modificatore difesa**: con almeno 4 difensori schierati, la media dei VOTI (non fantavoti) del portiere e dei 3 migliori difensori dà da 0 a +6 punti.
2. **Valutazione dei giocatori**: portieri e difensori con media voto alta valgono di più per via del modificatore. Nuovo termine `bonusMod` nel modello (sezione "Modello di valutazione" di PROMPT.md), con parametro KM regolabile e attivabile/disattivabile. Dopo averlo aggiunto, ricontrolla la taratura sugli scambi storici.
3. **Nuovi dati**:
   - `dati/classifica_lega.csv`: classifica della lega dopo 10 giornate.
   - Nuove colonne nel listone: `mv_2026_27`, `mv_2025_26`, `mv_stimata`, `fm_stimata`. L'app deve saperle ricalcolare dai file di statistiche (colonna `Mv`).
4. **Fase 4 nuova: classifica e formazioni** (punti 13–15 di PROMPT.md): proiezione della classifica finale con simulazione delle giornate rimanenti, scelta del modulo migliore tra 4-3-3, 4-4-2 e 3-4-3 con il modificatore, confronto tra media reale e simulata, ed "effetto sulla classifica" di uno scambio. La logica di riferimento è in `riferimento/simulazione_classifica.py`, insieme ai valori attesi da usare nei test.
5. **Pagina "Dati e regole"** (sezione "Aggiornare le informazioni" di PROMPT.md): tutto deve essere aggiornabile senza toccare il codice. Vale per listone, FantaMaster, statistiche, rose, classifica, calendario, rischio retrocessione, scambi di taratura, regole di punteggio, fattori manuali e parametri. Ogni import mostra un riepilogo delle differenze prima di essere applicato.
6. **Funzioni già richieste in precedenza** (controlla di averle): "Applica scambio" con annulla, modifiche manuali alle rose, cartella `public/dati/` condivisa con data dei dati e avviso di dati vecchi (punti 8b e 8c).
7. **Nuovi test**: la funzione del modificatore (casi limite) e la simulazione con seed fisso, entro ±3 punti dai valori di riferimento.

## Ordine consigliato
Prima aggiungi il modificatore al modello e i nuovi test (con i test vecchi ancora verdi, o spiegami perché cambiano), poi la pagina "Dati e regole", infine la Fase 4.
