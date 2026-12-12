# TARDIS vs Dalek

Tre giochi in uno, ambientati nell'universo di Doctor Who, selezionabili dal menu principale:

- **Asteroidi** — piloti il TARDIS attraverso un campo di Dalek alla deriva, li schivi (o li distruggi con il cacciavite sonico) e cerchi di sopravvivere il più a lungo possibile.
- **Space Invaders** — difendi la Terra da una formazione di Dalek in avvicinamento: TARDIS che si muove solo in orizzontale, bunker distruttibili, ondate sempre più veloci.
- **Solitario** — il classico Klondike con un mazzo illustrato a tema Who, con scelta del colore del dorso (TARDIS blu o Dalek rosso).

Progetto amatoriale, **non ufficiale e senza scopo di lucro**, creato per gioco personale. Nessuna affiliazione con la BBC: nessun logo, font o audio originale della serie è stato utilizzato — la grafica degli arcade e gli effetti sonori sono generati interamente via codice; le carte del Solitario provengono da un mazzo illustrato fornito dall'autore del progetto.

## Caratteristiche

- **Tre modalità di gioco**, con record salvato separatamente per ciascuna.
- **100% offline**: nessuna dipendenza esterna (nessuna CDN, nessun font remoto, nessun asset audio/video). Basta aprire `index.html` o servirlo da un qualsiasi web server statico.
- **Installabile come PWA**: `manifest.json` + `service-worker` (`sw.js`) con strategia cache-first, per installarlo su schermata Home e giocare anche senza connessione.
- **PC e tablet**: controlli da tastiera (frecce/WASD + spazio) e un pad virtuale touch (trascinabile) per i dispositivi con schermo tattile, layout responsive con supporto orientamento e "safe area" per notch/home indicator.
- **Grafica pixel-art su Canvas 2D** e **audio sintetizzato** via Web Audio API (nessun file audio da scaricare).
- Record personale salvato in locale (`localStorage`), nessun account o server richiesto.

## Come si gioca

### Asteroidi

| Azione | Tastiera | Touch |
|---|---|---|
| Ruota + spinta | ⬅️ ➡️ / A D ruotano, ⬆️ / W spinge | pad virtuale: trascina nella direzione voluta |
| Cacciavite sonico (spara) | Spazio | pulsante ⚡ |
| Pausa | P oppure Esc | icona pausa in alto |

Distruggi i Dalek grandi per farli scindere in unità più piccole e veloci (più punti, ma più difficili da colpire). Ogni tanto rilasciano un potenziamento: cacciavite rapido, scudo temporaneo o vita extra. Ogni 10.000 punti si ottiene una vita bonus.

### Space Invaders

| Azione | Tastiera | Touch |
|---|---|---|
| Movimento orizzontale | ⬅️ ➡️ / A D | pad virtuale: trascina a destra/sinistra |
| Cacciavite sonico (spara) | Spazio | pulsante ⚡ |
| Pausa | P oppure Esc | icona pausa in alto |

La formazione di Dalek avanza e scende sempre più in fretta man mano che ne restano di meno; usa i quattro bunker come riparo (si erodono ai colpi, sia tuoi che nemici) e non lasciarli arrivare in fondo allo schermo.

### Solitario

Regole Klondike classiche: costruisci le quattro pile in alto per seme dall'Asso al Re; nelle sette colonne le carte vanno in ordine decrescente alternando rosso e nero, e solo un Re può occupare una colonna vuota.

| Azione | Mouse / Touch | Tastiera |
|---|---|---|
| Spostare carte | trascina la carta (o la sequenza) sulla destinazione | — |
| Mossa automatica | tocca/clicca una carta scoperta: va in fondazione o sulla prima colonna valida | — |
| Pescare / rigirare il mazzo | tocca il mazzo in alto a sinistra | — |
| Annulla | pulsante ↶ | Ctrl+Z / U / Backspace |
| Cambiare dorso | anteprima del dorso nella barra (o nel menu) | — |
| Completa | pulsante «Completa ✨» quando tutte le carte sono scoperte | — |

Dal menu si sceglie il colore del dorso (TARDIS blu / Dalek rosso) e se pescare 1 o 3 carte alla volta. La partita in corso viene salvata automaticamente in `localStorage` e può essere ripresa con **Continua partita**; vengono registrati miglior tempo (per modalità di pesca), miglior punteggio e numero di vittorie. Punteggio in stile classico: +10 in fondazione, +5 da scarti a colonna, +5 per carta scoperta, −15 da fondazione a colonna, −100 a ogni giro del mazzo con pesca 1.

Comune agli arcade: Muto — icona altoparlante in alto.

## Eseguirlo in locale

Non serve alcuna build. Basta un web server statico qualsiasi, ad esempio:

```bash
npx http-server -p 8080
# oppure
python3 -m http.server 8080
```

poi apri `http://localhost:8080`. È anche possibile aprire `index.html` direttamente da file system (il service worker in quel caso non si registra, ma il gioco funziona comunque interamente offline perché non fa alcuna chiamata di rete).

## Struttura del progetto

```
index.html          Markup, HUD, schermate, controlli touch
css/style.css        Stile e layout responsive
js/game.js           Motore di gioco (loop, entità, input, audio, stati, menu)
js/solitaire.js      Solitario Klondike (DOM + CSS, drag & drop con Pointer Events)
assets/cards/         Carte del Solitario in WebP (generate con scripts/generate_cards.py)
manifest.json         Manifest PWA
sw.js                 Service worker (cache offline)
icons/                Icone PWA (generate con scripts/generate_icons.py)
scripts/generate_icons.py   Script di supporto (richiede Pillow) per rigenerare le icone
scripts/generate_cards.py   Converte le scansioni PNG dei mazzi in WebP leggeri (richiede Pillow)
```
