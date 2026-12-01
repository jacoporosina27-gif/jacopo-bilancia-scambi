# Dati condivisi con la lega

I file di questa cartella sono i dati che vede chiunque apra il sito.
Per aggiornarli segui la procedura nel README principale ("Aggiornare i dati per tutta la lega").

| File | Contenuto |
|---|---|
| `info.json` | data dei dati pubblicati (`"data": "AAAA-MM-GG"`): aggiornala sempre |
| `listone.csv` | listone unificato (stesse colonne di `dati/giocatori_serie_a_2026_27.csv`) |
| `rose.csv` | rose: `squadra_fanta, crediti_residui, nome, squadra_serie_a, ruolo, costo_asta` (+ facoltativa `fuori_rosa` = SI) |
| `classifica.csv` | classifica della lega: `squadra_fanta, pg, v, p, s, gf, gs, punti, fantapunti_totali, penalita` |
| `calendario.csv` | facoltativo: `giornata, casa, trasferta` |
| `scambi_taratura.json` | scambi usati per la taratura |
| `config_lega.json` | pesi, rischio retrocessione, regole di punteggio e correzioni dei giocatori condivisi (si crea dall'app: "Salva come default della lega") |
