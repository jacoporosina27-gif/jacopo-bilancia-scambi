# Prompt per Claude Code – App "Bilancia degli scambi" (fanta pluriennale)

> Come usarlo: apri Claude Code nella cartella che contiene questo file e scrivi
> "Leggi PROMPT.md e tutti i file della cartella, poi costruisci l'app seguendo le fasi. Prima di scrivere codice riassumimi il piano e fammi le domande che ti servono."

---

## Obiettivo
Costruisci una web app per la mia lega di fantacalcio pluriennale (10 squadre) che valuta se uno scambio è equilibrato o se una delle due parti ci guadagna. Nel pluriennale i giocatori si tengono negli anni, quindi contano anche età, probabilità di restare in Serie A e valore di svincolo, non solo il rendimento di questa stagione.

Devono usarla anche gli altri della lega: niente server, deve girare nel browser e si deve poter pubblicare gratis (GitHub Pages o Netlify).

## Stack consigliato
- Vite + React + TypeScript, nessun backend.
- SheetJS (`xlsx`) per leggere gli Excel caricati dall'utente.
- Stato salvato in `localStorage` (rose, correzioni manuali, pesi, flag prestito).
- Vitest per i test del modello.
- Se hai alternative più semplici da mantenere per un non programmatore, proponile prima di partire.

## File nella cartella
| File | Contenuto |
|---|---|
| `regolamento.md` | Regolamento della lega + chiarimenti dati in chat. È la fonte di verità per le regole. |
| `CONTESTO_COMPLETO.md` | Tutto ciò che è emerso nelle analisi (regole, modificatore, statistiche, taratura, forza delle squadre, domande aperte). Leggilo per primo. |
| `dati/dati_lega_completi.xlsx` | Tutti i dati in un unico Excel, un foglio per argomento (per consultazione; il codice usa i CSV). |
| `dati/giocatori_serie_a_2026_27.csv` | Listone unificato (602 righe). Colonne: `nome` (formato FantaMaster, chiave usata nelle rose), `nome_completo` (Fantacalcio-Online), `squadra`, `ruolo` (P/D/C/A, da FantaMaster = ruoli ufficiali della lega), `trequartista` (SI/NO), `eta`, `quotazione` (Fantacalcio-Online, misura il rendimento), `quotazione_fantamaster` (valore di svincolo in crediti), `prestito`, `scadenza_contratto` (vuote), `note`, poi statistiche: `fantacalcio_id`, `pv_*`, `fm_*`, `mv_*`, `gol_2026_27`, `assist_2026_27`, `giornate_squadra`, e i valori stimati `titolarita_stimata`, `fm_stimata`, `mv_stimata`, `quotazione_da_statistiche` (per controllo: l'app li deve ricalcolare dai file sorgente). |
| `dati/rose_lega.csv` | Rose attuali: `squadra_fanta`, `crediti_residui`, `nome`, `squadra_serie_a`, `ruolo`, `costo_asta`. Tutti i 300 nomi esistono nel listone (colonna `nome`). |
| `dati/scambi_storici.json` | 6 scambi che la lega considera "tutto sommato corretti": servono per la pagina di taratura e per i test. |
| `dati/fonti/` | File originali: `quotazioni_fantacalcio_online.xlsx` (listone con età), `quotazioni_fantamaster.pdf` (ruoli e quotazioni FantaMaster), `statistiche_fantacalcio_2026_27.xlsx` e `statistiche_fantacalcio_2025_26.xlsx` (statistiche stagionali Fantacalcio.it), `rose_lega.xlsx` (export dall'app della lega, un foglio per squadra, riga 1 = "NOME SQUADRA (X MILIONI)", riga 2 = intestazioni Nome/Squadra/Ruolo/Costo). Servono per scrivere gli importatori. |
| `dati/classifica_lega.csv` | Classifica del campionato della lega dopo 10 giornate (punti, V/P/S, gol fatti/subiti, fantapunti totali, penalità). |
| `riferimento/simulazione_classifica.py` | Simulazione di riferimento (Python) della classifica finale con modificatore difesa: è la logica da portare nell'app (Fase 4). Usa le colonne `fm_stimata`, `mv_stimata`, `titolarita_stimata` del listone. |
| `prototipo/bilancia.html` | Prototipo funzionante in un unico file: è il riferimento per il modello (le formule nello script sono quelle da replicare) e per l'interfaccia. |

## Regole che il modello deve rispettare (riassunto)
1. Rosa da 30 giocatori: 4P, 10D, 9C, 7A.
2. Se un giocatore lascia la Serie A (cessione definitiva all'estero o retrocessione della sua squadra) il proprietario lo perde ma recupera in crediti la quotazione FantaMaster piena.
3. Prestiti all'estero e squadre B: il giocatore si può tenere fuori rosa (max 3 slot), quindi NON è perso.
4. Svincolo volontario: si recupera metà della quotazione FantaMaster → ogni giocatore vale almeno questo.
5. Il costo d'asta è irrilevante (crediti azzerati, nessun ingaggio).
6. Pick scambiabili: solo quelle del draft di settembre successivo, 2 giri da 10 = pick 1–20, ordine inverso alla classifica. Scambi secchi o pick swap. Le pick del mini draft di febbraio non sono scambiabili.
7. Crediti negli scambi: si azzerano dopo ogni asta, valgono poco.

## Modello di valutazione (replica esatta del prototipo)
Unità: "punti". Parametri con i valori di partenza (tarati sugli scambi storici):

| Parametro | Default | Significato |
|---|---|---|
| `N` | 4 | stagioni considerate |
| `w0` | 0.65 | quota della stagione in corso ancora da giocare (aggiornabile in base alla giornata: (38 − giornate giocate)/38) |
| `dA`, `dB` | 0.8 | sconto per stagione, separato per le due squadre (più basso = vuole vincere subito; più alto = ricostruisce) |
| `c` | 2 | punti per 1 credito FantaMaster |
| `cu` | 0.5 | utilità dei crediti scambiati |
| `rp` | 0.2 | peso del livello di rimpiazzo |
| `al` | 0.5 | peso delle statistiche (titolarità × fantamedia) sul rendimento della stagione in corso; metà nella stagione successiva, zero dopo |
| `dq` | 1 | qualità del draft rispetto agli svincolati di oggi |
| `rel[squadraSerieA]` | vedi sotto | probabilità di retrocessione in questa stagione |

Default retrocessione (classifica inizio dicembre 2026, da rendere modificabile): Venezia .45, Parma .40, Sassuolo .35, Udinese .35, Fiorentina .30, Lecce .25, Monza .25, Torino .12, Cagliari .08, Genoa .08, Frosinone .05, Atalanta .03, Bologna .03, Napoli .02, Juventus .01, altre 0.

Funzioni:
- Curva età `m(a)`: interpolazione lineare tra i punti (17,.70) (19,.78) (21,.88) (23,.97) (25,1) (29,1) (30,.96) (31,.91) (32,.85) (33,.77) (34,.68) (35,.58) (37,.40) (40,.20); costante fuori dagli estremi. Per i portieri valuta se spostare la curva di +2/3 anni (oggi non c'è: proponilo come opzione).
- Probabilità annua di non essere ceduto all'estero `stay0(a)`: ≤21 → .92, ≤29 → .94, ≤31 → .88, ≤33 → .80, oltre → .70.
- Rimpiazzo per ruolo `R[ruolo]`: quotazione del 4° miglior svincolato del ruolo (2° per i portieri) × `rp`. Svincolati = giocatori del listone non presenti in nessuna rosa.
- Valore di un giocatore (quotazione `q`, quotazione FantaMaster `qf`, età `a`, squadra `sq`, sconto `d`, flag `prestitoDaEstero`):
  ```
  alive = 1; kv = 0
  per t = 0..N-1:
      w    = (t == 0) ? w0 : 1
      al_t = (t == 0) ? al : (t == 1) ? al/2 : 0
      perf = (q*(1-al_t) + qs*al_t) * m(a+t) / m(a)        // qs: vedi "Statistiche" sotto
      kv  += d^t * w * alive * max(0, perf - R[ruolo])
      rel  = (t == 0) ? rel[sq] : min(0.5*rel[sq] + 0.03, 0.3)
      st   = stay0(a+t) * (1 - rel);  se t == 0 e prestitoDaEstero: st *= 0.35
      se t < N-1: kv += d^(t+1) * alive * (1 - st) * c * qf * m(a+t+1)/m(a)   // esce dalla lega → recupero quotazione FM piena
      alive *= st
  kv += d^N * alive * 0.5 * c * qf * m(a+N)/m(a)     // valore residuo oltre l'orizzonte
  valore = max(kv, 0.5 * c * qf)                       // svincolo volontario
  ```
- Statistiche (dai file Fantacalcio.it, colonne `Pv` partite a voto, `Fm` fantamedia; l'`Id` è lo stesso tra stagioni e serve ad agganciare la stagione precedente). I RUOLI vanno sempre presi da FantaMaster, mai da questi file.
  ```
  g    = partite giocate dalla squadra (max Pv tra i giocatori di quella squadra) − giornate saltate per infortunio/squalifica (input manuale)
  se ha giocato in Serie A la scorsa stagione (ppv > 0):
      w    = 0.35 * ppv * g / 38
      tit  = (pv + w) / (g + 0.35 * g)
      fmMix = (pv*fm + w*pfm) / (pv + w)            // pesato, poi shrink sotto
  altrimenti:
      tit  = (pv + 3) / (g + 6)                      // shrink verso 50%
  tit   = min(1, tit)
  fmb   = (pv*fm [+ w*pfm] + 4*FB[ruolo]) / (pv [+ w] + 4)   FB = {P:5, D:6, C:6.2, A:6.5}
  qs    = a[ruolo] * tit * max(0, fmb - b[ruolo])          a,b = P(15.7,4) D(14.2,4.85) C(17.2,5) A(14.1,4.5)
  ```
  `qs` è la "quotazione implicita dalle statistiche" (correlazione con la quotazione 0.83–0.91 per ruolo). Nel modello: `perf_t = (q*(1-al_t) + qs*al_t) * m(a+t)/m(a)` con `al_0 = al`, `al_1 = al/2`, poi 0. Le colonne già calcolate sono in `giocatori_serie_a_2026_27.csv` (`titolarita_stimata`, `quotazione_da_statistiche`) per controllo.
- Limite noto: l'Excel non distingue titolare/subentrato né le assenze per infortunio. Per questo serve il campo manuale "giornate saltate per infortunio/squalifica" (es. Lautaro: 6/12 presenze per infortunio, con 6 giornate saltate la titolarità stimata passa dal 58% al 95%) e un override manuale della titolarità %.
- Fattori di contesto manuali per giocatore (da salvare e mostrare sulla scheda): voci di mercato {nessuna ×1; voci estero: stay anno 1 ×0.75; trattativa avanzata estero: ×0.4; possibile trasferimento in Serie A: titolarità incerta, `al` ridotto per quel giocatore; rinnovato/incedibile: stay ×1.03, max 1}; forma recente (se importate le giornate) `±15%` max solo sulla stagione in corso; correzione libera ±30%.
- Modificatore difesa (vedi `regolamento.md`): quasi tutte le squadre giocano con 4 difensori, quindi portieri e difensori con VOTO medio alto valgono più della loro quotazione. Aggiungi al rendimento di P e D, per ogni stagione t:
  ```
  bonusMod = KM * tit * max(0, mvb - 6.0) * quota      // mvb = colonna mv_stimata (media voto stimata, stesso metodo di fmb)
  quota    = 1 per i portieri (il titolare conta sempre), 0.75 per i difensori (contano solo i 3 migliori)
  KM       = 15 (≈ 1 fantapunto a giornata espresso in scala quotazione: la regressione dà q ≈ 14–17 × punti a partita)
  ```
  Logica: +1 di media voto di un votante sposta la media dei 4 di +0.25 = circa +1 punto di bonus a giornata. Parametro attivabile/disattivabile e con KM regolabile. Ricontrolla la taratura sugli scambi storici dopo averlo aggiunto e dimmi come cambia.
- Pick n: valore dell'n-esimo miglior svincolato (calcolato con lo stesso modello, sconto della squadra che RICEVE la pick) × `dq`.
- Pick swap: la squadra che lo ottiene riceve `valore(pick migliore) − valore(pick propria)`; serve un input per le due posizioni stimate.
- Crediti: `crediti × c × cu`.
- Ogni giocatore ha una correzione manuale `k` da −30% a +30% che moltiplica `q` (rigorista, piazzati, infortunio, cambio ruolo…), con una nota testuale visibile.
- Ogni lato vale la somma di ciò che cede. Scarto `s = (A − B) / max(A, B)`. Verdetto: |s| < 8% "Equilibrato"; < 20% "Leggermente a favore di X"; altrimenti "Nettamente a favore di X", dove X è la squadra che riceve di più.

## Funzioni dell'app
### Fase 1 – parità con il prototipo
1. Valutatore di scambi: due squadre della lega, per ognuna aggiungi giocatori dalla sua rosa, pick, pick swap, crediti; flag "in prestito da club estero" e correzione manuale per giocatore; totali grandi, indicatore a bilancia, verdetto, spiegazione per ogni giocatore (rendimento, età, rischio uscita, valore minimo di svincolo).
2. Pannello pesi con cursori e tabella del rischio retrocessione; pulsante "ripristina default".
3. Pagina "Taratura": i 6 scambi di `scambi_storici.json` con il giudizio del modello che si aggiorna muovendo i pesi.
4. Pagina "Rose": valore di ogni giocatore e totale per squadra, classifica delle rose.
5. Pagina "Svincolati": classifica per valore, con evidenza delle prime 20 posizioni (= valore delle pick).

### Fase 2 – aggiornamento dati volta per volta
6. Import del listone Fantacalcio-Online (`.xlsx`, stesso formato di `dati/fonti/quotazioni_fantacalcio_online.xlsx`): aggiorna età e quotazione.
7. Import quotazioni/ruoli FantaMaster: dal PDF esportato (stesso formato di `dati/fonti/quotazioni_fantamaster.pdf`, testo estraibile; usa pdf.js) o da CSV se disponibile.
8. Import delle rose dall'export della lega (`.xlsx`, formato di `dati/fonti/rose_lega.xlsx`).
9. Abbinamento nomi tra le fonti: per squadra + cognome normalizzato (minuscole, senza accenti/apostrofi, spazi rimossi) con iniziale del nome per i casi ambigui ("Martinez L" ↔ "MARTINEZ Lautaro"), bonus se il ruolo coincide; mostra i non abbinati e permetti un abbinamento manuale salvato come alias. Casi già noti: "Keita B" = "BALDE Keita", "Robinho J" = "DE SOUZA JÚNIOR Robson", "Delprato" = "DEL PRATO Enrico", "N'Dri" = "N’DRI Konan".
8b. Pulsante "Applica scambio" nel valutatore: sposta giocatori e pick tra le due rose (con conferma e annullamento), così dopo uno scambio non serve ricaricare l'Excel. Più modifiche manuali alla rosa: aggiungi giocatore (draft, asta, svincolati), svincola, sposta fuori rosa (max 3 slot, regola dei giocatori fuori Serie A).
8c. Dati condivisi con la lega: oltre al `localStorage`, i file dati (listone, rose, statistiche) stanno in una cartella `public/dati/` del progetto. Quando io aggiorno quei file e ripubblico il sito, tutti gli altri vedono i dati nuovi. Mostra la data dei dati in uso e avvisa se il `localStorage` di chi usa l'app è più vecchio dei dati pubblicati (pulsante "usa i dati pubblicati"). Scrivimi nel README la procedura passo passo per aggiornare e ripubblicare.
10. Data di aggiornamento visibile e storico delle quotazioni per giocatore (salva ogni import), così si vede l'andamento.

### Fase 3 – andamento in campo
11. Import delle statistiche stagionali Fantacalcio.it (formato di `dati/fonti/statistiche_fantacalcio_2026_27.xlsx` e `_2025_26.xlsx`: foglio "Tutti", riga 1 titolo, riga 2 intestazioni Id, R, Rm, Nome, Squadra, Pv, Mv, Fm, Gf, Gs, Rp, Rc, R+, R-, Ass, Amm, Esp, Au). Formule nella sezione del modello. Abbinamento ai giocatori per squadra + cognome, poi per Id tra le stagioni.
11b. Campi manuali per giocatore: giornate saltate per infortunio/squalifica, titolarità % (override), voci di mercato, correzione ±30%.
11c. Forma: se carico i voti di singole giornate (Excel della sezione Voti), confronta la fantamedia delle ultime 5 con quella stagionale; effetto max ±15% solo sulla stagione in corso.
### Fase 4 – classifica e formazioni
13. Pagina "Proiezione classifica": parte dalla classifica attuale (`dati/classifica_lega.csv`, aggiornabile) e simula le giornate rimanenti migliaia di volte (Web Worker per non bloccare la pagina). Per ogni giornata e squadra: ogni giocatore gioca con probabilità = titolarità; tra i disponibili si sceglie il modulo migliore tra 4-3-3, 4-4-2, 3-4-3 (lista modificabile) includendo il modificatore difesa atteso; voto ~ mv_stimata + rumore (arrotondato a 0,5), fantavoto = voto + (fm_stimata − mv_stimata) + rumore bonus; somma + modificatore → gol con soglie 66/+4 → 3/1/0 punti. Calendario: quello reale se lo carico, altrimenti girone all'italiana casuale. Output per squadra: punti finali attesi con intervallo 10°–90° percentile, % vittoria, % top 3, % ultimo posto, media fantapunti, bonus difesa medio, moduli più usati. Valori di riferimento (vedi `riferimento/simulazione_classifica.py`): Rosina Kings ≈ 79 punti e ≈ 67% di vittoria, Municipio 6 ≈ 73, Dorniani ≈ 68, U.S. popi popi ≈ 31.
14. Confronto modello/realtà: per ogni squadra, media fantapunti reale (fantapunti totali / giornate) contro media simulata, per vedere chi sta andando sopra o sotto le attese.
15. Nel valutatore di scambi: "Effetto sulla classifica": rilancia la proiezione con le rose dopo lo scambio e mostra come cambiano punti attesi e probabilità di vittoria delle due squadre (oltre al valore pluriennale).
12. Esporta/importa la configurazione (pesi, correzioni, flag) come file JSON, per condividerla con la lega.

## Aggiornare le informazioni (deve essere possibile senza toccare il codice)
Tutto ciò che è stato ricavato in fase di analisi deve essere aggiornabile dall'app, da una pagina "Dati e regole":

| Cosa | Quando | Come |
|---|---|---|
| Listone Fantacalcio-Online (età, quotazione) | prima di valutare uno scambio, o ogni settimana | carica `.xlsx` |
| Quotazioni e ruoli FantaMaster | dopo ogni aggiornamento FantaMaster, prima delle aste | carica PDF/CSV |
| Statistiche stagione (Pv, Mv, Fm) | ogni settimana | carica `.xlsx` Fantacalcio.it |
| Statistiche stagione precedente | una volta a inizio stagione | carica `.xlsx` |
| Rose | dopo draft/aste/svincoli (Excel) o dopo uno scambio ("Applica scambio") | carica `.xlsx` o modifica in app |
| Classifica della lega | dopo ogni giornata | modifica la tabella in app o carica CSV |
| Calendario della lega (facoltativo) | a inizio stagione | carica CSV squadra casa/trasferta per giornata |
| Rischio retrocessione Serie A | quando cambia la classifica di Serie A | tabella modificabile |
| Scambi storici di taratura | dopo ogni scambio fatto nella lega | "Aggiungi alla taratura" con giudizio della lega (equo / a favore di…) |
| Regole di punteggio | se la lega le cambia | tabella modificatore difesa, soglie gol (66/+4), moduli ammessi, punti V/P/S |
| Fattori manuali per giocatore | quando servono | infortuni, titolarità, voci di mercato, prestito da estero, correzione ±30% |
| Parametri del modello | quando voglio | cursori + "ripristina default" + "salva come default della lega" |

Ogni import mostra un riepilogo prima di applicarlo (giocatori nuovi, spariti, cambi di squadra/ruolo, nomi non abbinati) e salva data e versione. Con la condivisione via cartella `public/dati/` (punto 8c), io aggiorno i file e ripubblico, gli altri vedono i dati nuovi.

## Test obbligatori (Vitest)
- Con i default sopra e i dati attuali, i valori degli scambi storici devono coincidere con il prototipo (±1 punto). Valori di riferimento (con `al` = 0.5): Pinamonti + pick 12 = 94, Ramon J + pick 9 = 99 · Zhegrova 39, Milla 20 · De Gea + Mangas 48, Vicario + Zortea 76 · Akanji + Badiashile 62, Hermoso + Lucumi 70 · Kaiki + Pavard 48, Zalewski + 5 crediti 58 · Pellegrino Ma 54, Simeone 60. Con `al` = 0 tornano 96/97, 38/19, 49/78, 66/70, 49/57, 50/60.
- Martinez L (Inter): con 0 giornate di infortunio titolarità ≈ 58%, con 6 ≈ 95%, e il valore sale. Se un tuo valore differisce, verifica contro `prototipo/bilancia.html` prima di cambiare il test.
- Modificatore difesa: funzione `modificatore(media)` con i casi 5.9→0, 6→1, 6.1→2, 6.5→3, 6.6→4, 7→5, 7.1→6; nessun bonus con 3 difensori.
- Simulazione (seed fisso, 3.000 run): punti attesi entro ±3 dai valori di riferimento della Fase 4; con modificatore attivo il 3-4-3 è scelto meno del 15% delle volte da tutte le squadre.
- Valore mai sotto `0.5 × c × qf`.
- Un giocatore con flag prestito da estero vale meno dello stesso senza flag.
- Il rischio retrocessione abbassa il valore.

## Cose da chiedermi se non sono chiare
- Direzione dei 5 crediti nello scambio Kaiki + Pavard ↔ Zalewski (assunto: li ha dati Rosina Kings).
- Quantificazione del pick swap nello scambio Pellegrino ↔ Simeone.
- Se i portieri vanno trattati diversamente (ne gioca uno solo).

Lavora per fasi, fammi vedere la Fase 1 funzionante prima di passare alla 2, e scrivi un README con i comandi per avviare l'app e pubblicarla.
