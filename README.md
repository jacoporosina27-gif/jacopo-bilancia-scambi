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
- **Aggiorna dati**: carica i file nuovi, vedi l'anteprima delle differenze e conferma.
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

## Dove sono le cose
| Percorso | Contenuto |
|---|---|
| `src/model/model.ts` | Il modello (curva età, permanenza, statistiche, valore, pick, verdetto) |
| `src/model/model.test.ts` | Test: scambi storici uguali al prototipo, Martinez L, proprietà del modello |
| `src/data/base.ts` | Lettura dei CSV/JSON in `dati/`, i dati inclusi nell'app |
| `src/import/` | Lettura dei file (Excel, PDF) e abbinamento dei nomi, con i test sui file in `dati/fonti/` |
| `src/store.ts` | Stato dell'app e salvataggio nel browser (`localStorage`) |
| `src/pages/` | Le pagine |
| `dati/` | Listone, rose, scambi storici e file sorgente originali |
| `prototipo/bilancia.html` | Prototipo di riferimento |

Per aggiornare i dati inclusi nell'app senza import, sostituisci i CSV in `dati/` mantenendo le stesse colonne.

## Note sul modello
- Ogni elemento è valutato con lo **sconto della squadra che lo riceve**, per giocatori, pick e swap
  (il prototipo usava lo sconto di chi cede per i giocatori). Con i default (0.8 per entrambe) non cambia nulla.
- Portieri: opzione "curva età spostata di N anni" nei pesi, a 0 di default.
- Pick swap: chi lo ottiene riceve `valore(pick migliore) − valore(pick propria)`; se ha già la pick migliore vale 0.
