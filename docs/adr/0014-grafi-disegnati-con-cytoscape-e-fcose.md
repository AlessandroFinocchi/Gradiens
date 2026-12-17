# I grafi si disegnano nel browser con Cytoscape.js

I grafi di notizie (PRD, sezione 8.1) sono la prima interazione ricca della dashboard: nodi da trascinare,
sezioni disegnate come riquadri o come nodi, frecce con etichetta, disposizione automatica che rispetta le
posizioni scelte a mano (`GRA-05`, `GRA-06`). ADR 0003 prevedeva che interazioni così costassero più fatica
che in una SPA, e quel momento è arrivato. Si usa una libreria di grafi solo nella pagina del grafo, senza
cambiare il resto della dashboard.

La pagina del grafo è un template Jinja2 come le altre. Dentro c'è una tela disegnata da **Cytoscape.js** (MIT). Il
server passa alla pagina i dati del grafo in JSON (notizie, sezioni, collegamenti e, per la visualizzazione scelta,
posizioni, lati delle frecce e tratti spostati). Uno script del progetto, `dashboard/static/grafo.js`, li disegna e
manda al server ogni modifica appena fatta: spostamenti, nuove frecce, cambi di sezione, cose tolte. Non c'è un
bottone "Salva". Pannelli, form e bottoni attorno alla tela restano HTML del server con htmx.

Cytoscape disegna i nodi e i riquadri delle sezioni (nodi composti, che si allargano con il contenuto), gestisce il
trascinamento dei nodi e lo zoom. Tutto il resto è codice dello script:
- **frecce** (`GRA-03`, `GRA-12`): uno strato SVG sopra la tela, che segue spostamento e zoom della vista. Una
  freccia va dal centro di un lato al centro di un lato: prima si provano le forme semplici di draw.io (a gomito,
  a L), e se attraversano un nodo si cerca il percorso con meno curve sugli incroci della griglia (A*, con la
  direzione nello stato). I tratti spostati a mano si salvano come punti assoluti sulla griglia, e il percorso ci
  passa aggiungendo gli angoli che servono quando i nodi si spostano. I lati automatici sono quelli che si guardano,
  oppure quelli dell'altro asse se il lato è già usato da un'altra freccia. L'etichetta va al centro del tratto più
  lungo, se ci sta;
- **griglia** (`GRA-13`): i nodi hanno lati pari in quadretti e centro su un incrocio; il trascinamento si
  arrotonda ai quadretti a partire dal punto in cui si è preso il nodo, e si ferma prima che due nodi si tocchino;
- **disposizione** (`GRA-05`, `GRA-06`): nella vista a riquadri, in ogni contenitore gli elementi collegati vanno in
  colonne nel verso delle frecce e gli altri in una griglia sotto, dall'interno verso l'esterno; nella vista a nodi,
  un albero a rientri (il contenuto di ogni sezione sotto di lei e più a destra, le notizie in fila, la radice fra le
  righe), così ogni freccia di appartenenza scende in una colonna libera e fa una sola curva. Sono calcoli
  deterministici: "Riordina" dà sempre lo stesso risultato. I nodi spostati a mano restano dove sono e quelli
  calcolati che finirebbero sopra un altro scendono fino al primo posto libero;
- **vista e selezione** (`GRA-14`): spostamento della vista col tasto destro, rotella, riquadro di selezione col
  sinistro, spostamento e cancellazione di più elementi.

Le due visualizzazioni sono due modi di disegnare gli stessi dati in Cytoscape:
- **a riquadri**: le sezioni sono nodi composti (il riquadro contiene i figli) e la radice è il riquadro
  più esterno;
- **a nodi**: radice e sezioni sono nodi normali, e l'appartenenza diventa una freccia tratteggiata generata
  dalla pagina, che non si salva come collegamento.

Decisione dell'utente del 25 nov 2026, tra le due proposte basate su Cytoscape.js. Aggiornata il 10 dic 2026 dopo le
preview: le frecce sono passate da Cytoscape allo strato SVG, e guide e disposizione da librerie a codice del
progetto (vedi le opzioni scartate).

## Opzioni considerate

- **fCoSE** (`cytoscape-fcose` con `cose-base` e `layout-base`, usato fino al 10 dic): tolto. È una disposizione a
  molle: parte da posizioni casuali, quindi "Riordina" dava ogni volta un risultato diverso, sparso, con le sezioni
  lontane fra loro; nella vista a nodi non dava un albero. Il suo vincolo `fixedNodeConstraint` teneva fermi i nodi
  spostati a mano, ma la stessa regola nel codice del progetto è un ciclo di poche righe.
- **Cytoscape.js con ELK** (disposizione a livelli nel verso delle frecce): scartata. È la stessa idea della
  disposizione a colonne del progetto, ma pesa circa 1,7 MB, è più lenta e non tiene fermi i nodi spostati a mano.
- **Frecce di Cytoscape a segmenti** (usate fino al 10 dic): scartate. Sparivano quando i nodi erano vicini
  (Cytoscape non disegna una freccia i cui punti cadono male rispetto ai bordi dei nodi) e non partono da un punto
  scelto di un lato.
- **cytoscape-grid-guide** (guide e griglia, usato fino al 10 dic): tolto, con la griglia sempre attiva non serve.
- **cytoscape-edge-editing per le pieghe**: scartata. Richiede Konva, circa 330 KB in più.
- **Frecce ad angolo retto di Cytoscape (`taxi`)**: scartata. Non passano per punti scelti dall'utente.
- **vis-network**: scartata, non ha nodi composti, quindi niente visualizzazione a riquadri.
- **SVG disegnato a mano o con D3 anche per i nodi**: scartata. Trascinamento, riquadri che si allargano con il
  contenuto, zoom e tocco andrebbero scritti da capo; Cytoscape li dà già.
- **React Flow**: scartata, richiede React e un passo di compilazione (ADR 0003).

## Conseguenze

- Un solo file JavaScript di terzi, salvato nella repository in `dashboard/static/` come htmx:
  `cytoscape.min.js` (3.35.0, circa 430 KB). Si carica solo nella pagina del grafo e si aggiorna a mano. Niente Node
  né compilazione.
- La pagina del grafo è l'unica con uno script del progetto non banale (`grafo.js`): disegno, griglia, percorsi delle
  frecce, gesti, disposizioni e invio delle modifiche. Le regole (cosa si può togliere da fuori casa, conservazione
  delle notizie) restano nel server.
- Percorsi delle frecce, lati automatici e disposizioni stanno in `static/grafo-calcoli.js`: funzioni pure che
  ricevono misure e posizioni invece di leggerle da Cytoscape, caricate dalla pagina prima di `grafo.js`. Si testano
  con `node --test` (già dentro Node: niente npm, `package.json` né compilazione). Un test pytest li lancia se `node`
  è nel `PATH` e li salta se manca, così `uv run pytest` resta l'unico comando; la CI installa Node, quindi lì girano
  sempre, su Windows e su Linux. Node serve solo a chi sviluppa, non a chi usa Gradiens (decisione dell'utente del
  10 dic; scartati Playwright, troppo pesante, e le sole prove a mano).
- Le rotte che salvano le modifiche del grafo rispondono in JSON alla tela; quelle che tolgono qualcosa
  controllano che la richiesta venga dal PC (`GRA-09`, `AMB-02`), come le altre azioni "solo dal PC".
- Posizioni dei nodi, lati delle frecce e tratti spostati si salvano nel database per grafo e per visualizzazione,
  come un testo JSON per visualizzazione nella tabella dei grafi, nella forma che usa `grafo.js` (decisione dell'utente
  del 10 dic). La pagina lo manda a ogni modifica; il server scarta i nodi e le frecce che non esistono più. Grafi,
  sezioni, notizie nei grafi e collegamenti sono invece tabelle, con le regole di `GRA-01` e `GRA-03` controllate dal
  database (una notizia una volta per grafo, una freccia per verso, frecce solo fra notizie dello stesso grafo).
- Sul telefono la tela si usa con le dita (un dito sullo spazio vuoto sposta la vista), ma non è garantito che lo
  spazio basti per grafi grandi; lo zoom con due dita va provato.
