# Contesto completo – Fanta Pluriennale e app "Bilancia degli scambi"

Questo documento raccoglie tutto quello che è stato ricavato nelle analisi fatte finora (1 dicembre 2026). Va letto insieme a `PROMPT.md` (cosa costruire), `regolamento.md` (regole della lega) e `dati/dati_lega_completi.xlsx` (tutti i dati in un unico Excel).

## 1. La lega
- 10 squadre: Rosina Kings, S.S. Internationale Clique, Dorniani, Municipio 6, MAINZ NA GIOIA, CAMERA A FABRE-GAS, F.C. Plantera esce solo di sera, Tac fc, Crimonese, U.S.popi popi. La squadra dell'utente è Dorniani.
- Fanta pluriennale (dynasty): i giocatori si tengono negli anni; si cambia solo con draft, aste, svincoli e scambi.
- Rose da 30: 4 P, 10 D, 9 C, 7 A.
- Ruoli ufficiali: quelli di **FantaMaster**, non quelli di Fantacalcio.it né di Fantacalcio-Online.
- Quotazioni: per il rendimento si usa quella di **Fantacalcio-Online** (secondo l'utente è più corretta); quella di **FantaMaster** è il valore di svincolo in crediti.

## 2. Regole che cambiano il valore di un giocatore
1. Il costo d'asta non conta: i crediti si azzerano dopo ogni asta e non ci sono ingaggi.
2. Svincolo volontario: si recupera metà della quotazione FantaMaster, quindi ogni giocatore vale almeno questo.
3. Un giocatore che lascia la Serie A (cessione definitiva all'estero o retrocessione della sua squadra) è perso, ma si recupera la quotazione FantaMaster piena.
4. Chi va in prestito all'estero o in una squadra B si può tenere fuori rosa (max 3 slot): non è perso. Il rischio vero è per chi è in prestito in Serie A da un club estero.
5. Pick: solo quelle del draft di settembre successivo (2 giri, pick 1–20, ordine inverso alla classifica). Una pick vale quanto il miglior svincolato atteso in quella posizione. Le pick del mini draft di febbraio non si scambiano.
6. Crediti negli scambi: valgono poco, servono solo se una finestra di svincolati/asta è aperta.

## 3. Punteggio e modificatore difesa
- Voti Gazzetta; 66 fantapunti = 1 gol, poi +1 ogni 4; vittoria 3, pareggio 1.
- Modificatore difesa: con almeno 4 difensori schierati, la media dei VOTI del portiere e dei 3 migliori difensori vale da 0 a +6 punti (< 6: 0; = 6: +1; ≤ 6,25: +2; ≤ 6,5: +3; ≤ 6,75: +4; ≤ 7: +5; > 7: +6).
- Effetto osservato in simulazione: vale circa +1,7 / +2,6 punti a giornata. Con il modificatore il 3-4-3 non conviene quasi mai: le squadre forti in difesa giocano 4-3-3, quelle con centrocampo forte 4-4-2.
- Conseguenza sul valore: portieri e difensori con media voto alta valgono più della loro quotazione. Stima: +1 di media voto di un votante ≈ +1 fantapunto a giornata ≈ +15 in scala quotazione.

## 4. Il modello di valutazione (sintesi)
Valore in "punti" di ciò che ogni parte cede, su 4 stagioni:
- rendimento = quotazione (mescolata con la "quotazione da statistiche" nella stagione in corso e, a metà peso, in quella dopo) × curva dell'età;
- meno il livello di rimpiazzo (peso 0,2);
- ogni anno il giocatore può uscire dalla lega (età, rischio retrocessione della sua squadra, eventuale prestito da club estero): in quel caso si incassa la quotazione FantaMaster;
- valore minimo = metà quotazione FantaMaster × 2 punti per credito;
- sconto 0,8 a stagione, separato per le due squadre (più basso per chi vuole vincere subito).

Formule esatte, parametri e test in `PROMPT.md`; parametri anche nel foglio `Parametri_modello`.

## 5. Statistiche e titolarità
- File Fantacalcio.it 2026/27 e 2025/26: partite a voto (Pv), media voto (Mv), fantamedia (Fm), gol, assist. L'Id è lo stesso tra stagioni.
- Titolarità stimata = partite a voto rispetto alle partite della squadra, con la stagione precedente al 35% di peso (per chi era in Serie A) o shrink verso il 50% (per i nuovi arrivati).
- La "quotazione da statistiche" (titolarità × fantamedia sopra la base di ruolo) ha correlazione 0,83–0,91 con la quotazione: le statistiche correggono i casi particolari, non ribaltano i valori.
- Limiti: l'Excel non distingue titolare/subentrato né le assenze per infortunio. Servono campi manuali: giornate saltate per infortunio/squalifica, override della titolarità, voci di mercato, correzione ±30%. Esempio: Lautaro (6/12 presenze per infortunio) passa da titolarità 58% a 95% indicando 6 giornate saltate.
- Le pagine dei singoli giocatori su Fantacalcio.it hanno titolare/entrato/infortunato in %, ma non sono scaricabili in blocco. Il comparatore richiede premium ed è pensato per la singola giornata: non usato.

## 6. Taratura sugli scambi storici
Con i pesi di default 4 scambi su 6 hanno scarto sotto il 20%:
- Pinamonti + pick 12 ↔ Ramon J + pick 9: pari.
- Akanji + Badiashile ↔ Hermoso + Lucumi: equilibrato.
- Kaiki + Pavard ↔ Zalewski + 5 crediti: vicino (direzione dei crediti da confermare).
- Pellegrino Ma ↔ Simeone: favorisce chi riceve Simeone, compensato dal pick swap non quantificato.
- Zhegrova ↔ Milla e De Gea + Mangas ↔ Vicario + Zortea: restano sbilanciati. Milla ha 32 anni e quotazione più bassa, ma batte i piazzati (bonus assist) e la lega lo valutava molto all'asta; probabilmente hanno pesato esigenze di rosa.
- La lega valuta poco il livello di rimpiazzo: chi cede due giocatori medi per uno buono non è penalizzato.

## 7. Forza delle squadre
- Valore pluriennale delle rose: Rosina Kings 1.344, Dorniani 1.273 (rosa più giovane, 23,9 anni), Municipio 6 1.207, poi Plantera, Clique, Crimonese, Camera, Popi popi, Tac fc, Mainz (942).
- Proiezione della classifica finale (28 giornate restanti, modificatore incluso): Rosina Kings ≈ 79 punti (67% di vittoria), Municipio 6 ≈ 73 (26%), Dorniani ≈ 68 (7%, 82% top 3), Clique ≈ 57, Camera ≈ 52, Mainz ≈ 50, Crimonese ≈ 45, Plantera ≈ 43, Tac fc ≈ 35, Popi popi ≈ 31 (60% di arrivare ultima).
- Confronto con la realtà: le medie simulate tornano per quasi tutte le squadre; la Clique sta rendendo più del previsto (77 reali contro 73 simulati).

## 8. Aggiornamento continuo
Cosa aggiornare e quando (dettaglio nella sezione "Aggiornare le informazioni" di `PROMPT.md`):
- ogni settimana: listone quotazioni, statistiche;
- dopo ogni giornata: classifica della lega;
- dopo scambi, draft, aste, svincoli: rose ("Applica scambio" o Excel della lega);
- dopo ogni scambio della lega: aggiungerlo agli scambi di taratura con il giudizio della lega;
- quando cambia la Serie A: rischio retrocessione; quando serve: infortuni, voci di mercato, prestiti.

## 9. Domande aperte
Vedi il foglio `Domande_aperte` dell'Excel: direzione dei 5 crediti (scambio Zalewski), pick swap Pellegrino/Simeone, criterio di parità in classifica, curva età dei portieri, prestiti in entrata, titolare/subentrato, calendario reale.

## 10. File
| File | Contenuto |
|---|---|
| `PROMPT.md` | cosa costruire, formule, fasi, test |
| `AGGIORNAMENTO.md` | solo le novità, se Claude Code aveva già iniziato |
| `regolamento.md` | regolamento della lega + punteggio + chiarimenti |
| `CONTESTO_COMPLETO.md` | questo documento |
| `dati/dati_lega_completi.xlsx` | tutti i dati in un unico Excel (13 fogli) |
| `dati/*.csv`, `dati/scambi_storici.json` | gli stessi dati in formato per il codice |
| `dati/fonti/` | Excel e PDF originali (Fantacalcio-Online, FantaMaster, Fantacalcio.it, rose della lega) |
| `riferimento/simulazione_classifica.py` | simulazione di riferimento della classifica |
| `prototipo/bilancia.html` | prototipo funzionante della bilancia degli scambi |
