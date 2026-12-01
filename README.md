# Bilancia degli scambi – fanta pluriennale

Web app che valuta se uno scambio della lega è equilibrato. Conta rendimento, età,
probabilità di restare in Serie A, valore di svincolo FantaMaster, pick e crediti.
Gira tutta nel browser, senza server: pesi, correzioni e rose restano salvati nel browser di chi la usa.

## Pagine
- **Scambio**: scegli le due squadre e aggiungi quello che cede ognuna (giocatori, pick, pick swap, crediti).
  Per ogni giocatore vedi la spiegazione del valore e puoi aggiungere correzioni: prestito da club estero,
  giornate saltate, titolarità, voci di mercato, forma, correzione ±30% con nota.
- **Pesi**: cursori del modello, rischio retrocessione per squadra, "Ripristina default".
- **Taratura**: i 6 scambi storici con il giudizio del modello, che si aggiorna muovendo i pesi.
- **Rose**: classifica delle rose per valore e dettaglio giocatore per giocatore.
- **Svincolati**: classifica per valore; i primi 20 corrispondono al valore delle pick 1–20.
- **Proiezione**: simula le giornate rimanenti (Web Worker) con titolarità, modulo migliore tra quelli ammessi e modificatore difesa; punti attesi con intervallo 10°–90°, % vittoria, top 3, ultimo posto, bonus difesa, moduli più usati; confronto tra media fantapunti reale e simulata. Nello **Scambio**, "Calcola effetto sulla classifica" rilancia la proiezione con le rose dopo lo scambio.
- **Dati e regole**: classifica (modificabile), calendario, regole di punteggio (modificatore difesa, soglie gol, punti, moduli), scambi di taratura, "Salva come default della lega".
- **Rose**: oltre ai valori, aggiungi giocatori (draft/asta), svincola, metti fuori rosa (max 3), sposta, annulla.
- **Scambio → Applica scambio alle rose** sposta i giocatori (con conferma e annulla); pick e crediti finiscono nel registro. "Aggiungi alla taratura" salva lo scambio con il giudizio della lega.
- **Caricamento file**: carica i file nuovi, vedi l'anteprima delle differenze e conferma.
  - Listone Fantacalcio-Online (`.xlsx`): età e quotazione.
  - Quotazioni FantaMaster (`.pdf` esportato da FantaMaster, oppure `.csv`/`.xlsx` con colonne Nome, Squadra, Ruolo, Quotazione): ruoli, squadra e valore di svincolo.
  - Rose della lega (`.xlsx` esportato dall'app della lega).
  - Abbinamento nomi tra le due fonti (squadra + cognome, iniziale per gli omonimi); i giocatori rimasti senza coppia si abbinano a mano e restano salvati come alias.
  - Statistiche Fantacalcio.it (`.xlsx`, foglio "Tutti"): stagione in corso ogni settimana, stagione precedente una volta (si aggancia per Id).
  - Voti delle singole giornate (Excel della sezione Voti): calcolano la forma, cioè la fantamedia delle ultime 5 contro quella stagionale, max ±15% sulla stagione in corso. Una forma impostata a mano prevale.
  - Esporta/importa la configurazione (pesi, correzioni, alias, volendo anche dati e storico) in JSON da condividere con la lega.
  - Ogni import delle quotazioni finisce nello storico, visibile nella scheda del giocatore (pagine Rose, Svincolati e Scambio → Correzioni).

## Comandi
Serve [Node.js](https://nodejs.org) 20 o più recente.

```bash
npm install          # solo la prima volta
npm run dev          # avvia l'app su http://localhost:5173
npm test             # esegue i test del modello
npm run build        # crea la versione da pubblicare nella cartella dist/
npm run build:single # crea un unico file dist-single/index.html da mandare a mano
```

## Pubblicare
### GitHub Pages (consigliato)
1. Crea un repository su GitHub e carica questa cartella (`git push` sul ramo `main`).
2. Su GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. A ogni push il workflow `.github/workflows/deploy.yml` esegue i test, costruisce l'app e la pubblica
   su `https://<utente>.github.io/<repository>/`.

### Netlify
Su app.netlify.com: "Add new site → Import from Git", scegli il repository.
Build command `npm run build`, publish directory `dist`.
In alternativa trascina la cartella `dist/` su app.netlify.com/drop.

## Aggiornare i dati per tutta la lega
I dati che vede chi apre il sito stanno in `public/dati/` (dettagli in `public/dati/LEGGIMI.md`).
Ogni utente può anche caricare file propri dalla pagina **Dati e regole**: restano solo nel suo browser.

Procedura per pubblicare dati nuovi:
1. Nell'app, pagina **Dati e regole**, carica i file nuovi (listone, FantaMaster, statistiche, rose) e controlla le anteprime.
2. Per i file CSV puoi anche sostituire direttamente quelli in `public/dati/` (`listone.csv`, `rose.csv`, `classifica.csv`, facoltativo `calendario.csv`). La classifica si scarica dall'app con "Scarica CSV".
3. Per pesi, regole, correzioni dei giocatori e scambi di taratura: **Dati e regole → Salva come default della lega** scarica `config_lega.json`; mettilo in `public/dati/` al posto di quello vecchio.
4. Apri `public/dati/info.json` e metti la data di oggi in `"data"`.
5. Carica le modifiche su GitHub (dal sito: apri la cartella `public/dati`, "Add file → Upload files", poi "Commit changes"; oppure `git add public/dati && git commit -m "Dati aggiornati" && git push`).
6. In 1–2 minuti il sito si ripubblica. Chi aveva dati caricati più vecchi vede l'avviso "Sono stati pubblicati dati più recenti" con il pulsante **Usa i dati pubblicati**.

## Dove sono le cose
| Percorso | Contenuto |
|---|---|
| `src/model/model.ts` | Il modello (curva età, permanenza, statistiche, valore, pick, verdetto) |
| `src/model/model.test.ts` | Test: scambi storici uguali al prototipo, Martinez L, proprietà del modello |
| `src/data/base.ts` | Lettura dei CSV/JSON in `dati/`, i dati inclusi nell'app |
| `src/import/` | Lettura dei file (Excel, PDF) e abbinamento dei nomi, con i test sui file in `dati/fonti/` |
| `src/sim/` | Simulazione della classifica (porting di `riferimento/simulazione_classifica.py`) e test con seed fisso |
| `src/store.ts` | Stato dell'app e salvataggio nel browser (`localStorage`) |
| `src/pages/` | Le pagine |
| `public/dati/` | Dati pubblicati e condivisi con la lega (inclusi nell'app a ogni pubblicazione) |
| `dati/` | Copie di riferimento, file sorgente originali (`dati/fonti/`) usati dai test |
| `riferimento/` | Simulazione Python di riferimento e valori attesi |
| `prototipo/bilancia.html` | Prototipo di riferimento |


## Note sul modello
- Ogni elemento è valutato con lo **sconto della squadra che lo riceve**, per giocatori, pick e swap
  (il prototipo usava lo sconto di chi cede per i giocatori). Con i default (0.8 per entrambe) non cambia nulla.
- Modificatore difesa (attivo di default, disattivabile in Pesi): ai portieri e ai difensori si aggiunge `KM × titolarità × (media voto stimata − 6)`, ×0,75 per i difensori, KM = 15. I test di parità con il prototipo usano le impostazioni `LEGACY` (senza modificatore né correzioni nuove).
- **Correzioni dall'analisi Da Cunha vs Zaccagni** (attive di default, ognuna disattivabile in Pesi):
  - *bonus a parte*: media voto e bonus (fantamedia − media voto) stimati separatamente, i bonus della stagione scorsa a metà peso;
  - *rigoristi*: i rigori sono tolti dai bonus e sostituiti dal valore atteso dei rigori futuri (quota dei rigori della squadra × rigori a partita della lega × 1,68);
  - *ruolo Mantra*: il bonus di partenza è quello medio del ruolo Mantra (punte, trequartisti, ali, mediani…), ricalcolato sui dati a ogni import;
  - *stagione scorsa che cala*: il suo peso si riduce di (38 − giornate giocate) / 38.
- **FVM Fantacalcio.it** (peso `wF`, default 0,7: è la fonte principale): la quotazione usata è un mix tra FVM e Fantacalcio-Online. Stesso ruolo nelle due fonti: q ≈ a + b·√FVM per ruolo. Ruolo diverso (i ruoli della lega restano FantaMaster): l'FVM dice quanto rende il giocatore tra quelli del suo ruolo Fantacalcio.it; quel rendimento viene confrontato con i giocatori del ruolo FantaMaster e prende la quotazione della stessa posizione. Così un “simil Soulé” (attaccante per Fantacalcio.it, centrocampista per FantaMaster) vale di più, perché tra i centrocampisti è tra i migliori. Tutto si ricalcola dai dati.
- **Forma attuale** (peso 2, massimo ±30% sulla stagione in corso): dai voti delle ultime 5 giornate importate; senza quelli, fantamedia di quest'anno rispetto alla scorsa (pesata sulle partite giocate). La forma impostata a mano prevale.
- Il listone pubblicato si rigenera dai file in `dati/fonti/` con `GENERA=1 npx vitest run scripts/genera-listone.test.ts`, oppure dall'app (Dati e regole → Scarica listone.csv).
- Portieri: opzione "curva età spostata di N anni" nei pesi, a 0 di default.
- Pick swap: chi lo ottiene riceve `valore(pick migliore) − valore(pick propria)`; se ha già la pick migliore vale 0.
