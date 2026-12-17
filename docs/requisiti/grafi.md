# Grafi di notizie – requisiti in lavorazione

Funzione nuova proposta dall'utente il 25 novembre 2026. Qui si raccolgono le decisioni della fase 1
(requisiti), una domanda alla volta; a fase chiusa confluiscono nel PRD e in CONTEXT.md.

## Idea dell'utente

Grafi tra le notizie: un nodo radice identifica il grafo, ogni nodo è una notizia, e ci sono nodi intermedi
che definiscono sezioni del grafo. Si possono creare più grafi e aggiungere notizie a un grafo; dentro un
grafo si assegnano frecce in ingresso e in uscita. La disposizione dei nodi si fa sia in automatico sia a mano.

## Comprensione di partenza

- Il grafo è costruito a mano dall'utente, a differenza dell'Argomento, che è assegnato dall'LLM e lineare
  nel tempo. I due concetti restano distinti.

## Decisioni

1. **Conservazione** (25 nov): una notizia che sta in almeno un grafo non viene cancellata dopo 7 giorni,
   anche senza cuore. Il grafo non mette il cuore. Uscita dall'ultimo grafo, la notizia torna alla regola dei 7 giorni (`ESE-09`).
2. **Sezioni e visualizzazione** (25 nov): ci sono due visualizzazioni, e ogni grafo sceglie la sua
   (si può cambiare in qualsiasi momento):
   - **a riquadri**: la radice è il riquadro esterno con il titolo del grafo, le sezioni sono riquadri che
     contengono le loro notizie (e sottosezioni);
   - **a nodi**: radice e sezioni sono nodi con titolo personalizzabile e un colore diverso da quello delle
     notizie, collegati ai loro elementi da frecce tratteggiate di appartenenza.

   Ne segue che i dati sono gli stessi per le due visualizzazioni: ogni notizia o sezione ha al più una
   sezione genitore nel grafo (senza genitore sta sotto la radice), e l'appartenenza non è una freccia
   dell'utente ma si disegna come riquadro o come freccia tratteggiata. Le frecce dell'utente sono un'altra
   cosa e si disegnano allo stesso modo nelle due visualizzazioni. Esempi disegnati nella conversazione
   del 25 nov (grafo "Sicurezza degli agenti LLM").
3. **Frecce** (25 nov): una freccia va da una notizia a un'altra dello stesso grafo e può avere
   un'etichetta facoltativa, breve (es. "approfondisce", "smentisce").
4. **Tutto a mano** (25 nov): appartenenza alle sezioni e frecce le decide solo l'utente. Gradiens non le
   propone e non le assegna da sé (niente LLM).
5. **Disposizione** (25 nov): all'inizio il grafo si dispone da solo, e a ogni aggiunta si ricalcola la
   posizione dei soli nodi mai spostati. Un nodo spostato a mano tiene la sua posizione. Il bottone
   "Riordina" ricalcola tutto, anche le posizioni manuali, dopo una conferma. Le posizioni si salvano
   separatamente per ciascuna visualizzazione.
6. **Aggiunta delle notizie** (25 nov): da entrambi i lati. Dalla notizia (pagina della notizia ed elenchi
   di Notizie, Archivio e Timeline) con "Aggiungi a un grafo", scegliendo il grafo e, facoltativa, la
   sezione (senza sezione va sotto la radice). Dal grafo con una ricerca tra le notizie esistenti (ultimi
   7 giorni, archivio, notizie già in altri grafi). La pagina della notizia elenca i grafi in cui compare,
   con il link a ciascuno.
7. **Fuori casa ed eliminazione** (25 nov): da fuori casa si aggiunge e si modifica, si toglie solo dal PC
   (come per cuori, interessi e fonti, ADR 0013).
   - Da fuori casa e dal PC: vedere i grafi, creare un grafo, aggiungere notizie, sezioni e frecce,
     rinominare, cambiare colore ed etichetta, spostare i nodi, cambiare visualizzazione, "Riordina".
   - Solo dal PC: eliminare un grafo o una sezione, togliere una notizia da un grafo, togliere una freccia.
   - Eliminare un grafo chiede conferma e ricorda che le notizie senza cuore e in nessun altro grafo
     tornano alla regola dei 7 giorni.
   - Eliminare una sezione non elimina il contenuto: notizie e sottosezioni passano alla sezione che la
     conteneva (o sotto la radice), le frecce restano.
   - Togliere una notizia da un grafo toglie anche le sue frecce in quel grafo.

8. **Pagine** (25 nov): nella sidebar la pagina Grafi sta tra Timeline e Archivio. La pagina Grafi è un
   elenco compatto (nome, notizie, sezioni, visualizzazione, ultima modifica) con "Nuovo grafo", che chiede
   solo il nome. La pagina del grafo ha un indirizzo proprio, il disegno occupa quasi tutto lo spazio, in
   alto ci sono nome, visualizzazione, "Riordina", "Nuova sezione" e la ricerca; un clic su una notizia
   apre un riquadro laterale con titolo, fonte, data, link alla pagina della notizia e azioni sul nodo.

9. **Frecce spezzate** (25 nov, dopo la preview; *superata dalla decisione 12*): un doppio clic su una freccia aggiunge un punto di piega lì,
   che si trascina; un doppio clic sul punto lo toglie. I punti si vedono solo con la freccia selezionata. Le
   pieghe si salvano in proporzione ai due nodi, così seguono la freccia quando un nodo si sposta, e
   separatamente per ciascuna visualizzazione; "Riordina" le toglie. In più, un'opzione per grafo disegna
   tutte le frecce ad angolo retto (come lo stile ortogonale di draw.io), passando anche dalle pieghe.
10. **Aggancio dei nodi** (25 nov, dopo la preview; *superata dalla decisione 11*): nella barra del grafo si sceglie "Aggancia", ricordato per
    grafo: **guide** (predefinito, come draw.io: linee di allineamento con centri e bordi degli altri nodi e guide
    di distribuzione, il nodo si aggancia alla linea), **griglia** (il nodo si muove a scatti sulla griglia),
    **libero**. Tenendo premuto Alt l'aggancio si sospende per quel movimento.

11. **Griglia sempre** (10 dic, dopo la seconda preview): i nodi si agganciano sempre alla griglia dello sfondo, senza
    scelta; ogni nodo è largo e alto un numero pari di quadretti, così le frecce corrono sui lati dei quadretti e un
    nodo non ne occupa mai uno a metà. Tolti "Aggancia" e Alt.
12. **Frecce come in draw.io** (10 dic): sempre ad angolo retto (tolto "Angoli retti"); partono e arrivano solo al
    centro di un lato. Una freccia nuova si trascina da un pallino al centro di un lato. I lati restano fissi quando i
    nodi si spostano e si cambiano trascinando l'estremità su un altro lato. Il percorso è automatico e un tratto si
    sposta trascinandolo (tolte le pieghe a doppio clic e il bottone "Nuova freccia da qui").
13. **Etichette che non stanno** (10 dic): se nessun tratto della freccia è abbastanza lungo, l'etichetta non si mostra.
14. **Albero orizzontale** (10 dic; *superata dalla decisione 19*): nella vista a nodi la disposizione automatica è un albero da sinistra a destra (prima
    era sparsa). I nodi spostati a mano restano dove sono; un nodo nuovo va sotto i suoi fratelli, nel primo spazio
    libero.
15. **Vista e selezione** (10 dic): il tasto destro trascinato sposta la vista; il sinistro trascinato sullo spazio
    vuoto seleziona con un riquadro più elementi, che si spostano insieme o si tolgono insieme (anche con Canc, solo dal
    PC). Maiusc o Ctrl + clic aggiunge o toglie un elemento.
16. **Riordino compatto a riquadri** (10 dic): "Riordina" nella vista a riquadri dava un risultato sparso e diverso
    ogni volta (fCoSE); ora è una disposizione a colonne nel verso delle frecce, compatta e sempre uguale. Se un lato è
    già usato da un'altra freccia, la freccia nuova prende il lato dell'altro asse. Ogni modifica si salva da sola.
17. **Note della notizia** (10 dic): nel riquadro laterale di una notizia c'è una sezione "Note" con testo formattato
    (grassetto, corsivo, barrato, titoletto, elenchi, citazione, link). Scelte dell'utente: una sola nota per notizia,
    la stessa in ogni grafo e nella pagina della notizia; la nota non protegge la notizia dalla cancellazione dopo 7
    giorni.
18. **Dove va una notizia cercata** (10 dic, punto 1 delle scelte di dettaglio): nella sezione selezionata; se è
    selezionata una notizia, niente o più elementi, nella radice. Scelta dell'utente: lasciare la regola semplice invece
    di mettere la notizia nella sezione della notizia selezionata.
19. **Albero a rientri** (17 dic, da un disegno dell'utente): nella vista a nodi le notizie di una sezione stanno in fila,
    in orizzontale, sotto la sezione e rientrate a destra, tutte della stessa grandezza (lati sempre pari in quadretti).
    Le frecce di appartenenza scendono dal lato inferiore e arrivano al lato sinistro con una sola curva; dalla radice
    partono sia da sopra sia da sotto. Nella riga la freccia passa da una notizia alla successiva. I nodi mai spostati si
    ridispongono a ogni aggiunta, perché una notizia in più può alzare la riga e spostare quelle sotto; quelli spostati
    a mano restano fermi. I grafi già salvati tengono la disposizione vecchia fino alla prima aggiunta o a "Riordina".

Fase 1 chiusa il 25 novembre 2026: i requisiti sono nel PRD (sezione 8.1, codici `GRA-*`) e in CONTEXT.md.

## Fase 2

- **Libreria** (25 nov): Cytoscape.js con fCoSE, vedi [ADR 0014](../adr/0014-grafi-disegnati-con-cytoscape-e-fcose.md). Dal 10 dic
  solo Cytoscape.js: frecce, griglia e disposizioni sono codice del progetto.

## Fase 3 (preview)

Preview del 25 nov: [grafi.html](../../mockup/grafi.html), [grafo.html](../../mockup/grafo.html),
[notizia-grafi.html](../../mockup/notizia-grafi.html), con [grafi-comune.js](../../mockup/grafi-comune.js) e
[grafi.css](../../mockup/grafi.css). Usano lo stile e la sidebar della dashboard di oggi
(`src/gradiens/dashboard/static/stile.css`), non le preview del 2-6 nov, rimaste indietro. Cytoscape (e fino al 10 dic
fCoSE) viene dalla CDN con la versione bloccata; nel codice sarà un file della repo (ADR 0014). Si aprono con un
server locale sulla cartella della repo (configurazione `preview-mockup` in `.claude/launch.json`, porta 8791,
perché la 8765 è di Gradiens).

Verificato nel browser: le due visualizzazioni sugli stessi dati; un nodo spostato a mano resta fermo, alla
stessa coordinata, dopo l'aggiunta di una notizia e dopo un ricaricamento (`fixedNodeConstraint`, ADR 0014);
freccia nuova con etichetta; azioni per togliere disattivate con la simulazione dell'accesso da fuori casa;
tema chiaro e scuro.

Scelte di dettaglio fatte nella preview, da approvare:
- la ricerca aggiunge la notizia nella sezione selezionata, altrimenti sotto la radice; "Nuova sezione" la crea
  dentro la sezione selezionata;
- cambiare la sezione di una notizia (o il contenitore di una sezione) libera la sua posizione manuale nella
  visualizzazione a riquadri, perché il nodo deve finire dentro il riquadro nuovo; nella vista a nodi resta;
- togliere da un grafo una notizia che ha più di 7 giorni, senza cuore e in nessun altro grafo chiede una
  conferma, perché verrà cancellata alla pulizia;
- la radice nella vista a riquadri non si trascina (trascinandola si sposta la vista), altrimenti un
  trascinamento fisserebbe tutti i nodi;
- la freccia nuova si crea con "Nuova freccia da qui" nel riquadro laterale e poi un clic sulla notizia
  d'arrivo; l'etichetta si scrive subito dopo, nel riquadro della freccia.

Seconda preview (25 nov), con `GRA-12` e `GRA-13`: bottone "Angoli retti" e scelta "Aggancia" nella barra,
pieghe con doppio clic, "Togli le pieghe" nel riquadro della freccia. Verificato in JavaScript nel browser, nelle
due visualizzazioni: ogni piega disegnata cade nel punto salvato, segue la freccia quando un nodo si sposta,
gli angoli retti passano dalle pieghe; con le guide un nodo si allinea esattamente al centro di un altro, con la
griglia il centro cade su multipli di 20, con Alt non si aggancia, e la posizione salvata è quella agganciata.
Trovato e corretto: Cytoscape prende il verso della perpendicolare dalla retta tra i bordi dei due nodi, che si
inverte quando i nodi sono accavallati (funzione `verso` in `grafo.html`; da portare in `grafo.js`).

Terza preview (10 dic), con le decisioni 11-14. Le frecce non sono più disegnate da Cytoscape ma da uno strato SVG del
progetto sopra la tela (ADR 0014, aggiornato). Verificato nel browser: nodi e frecce sempre sulla griglia, ad angolo
retto e fuori dai nodi; su 3744 combinazioni di lati e posizioni vicine fra due notizie la freccia c'è sempre, tranne
quando i nodi si toccano, e per questo fra due nodi resta sempre almeno un quadretto (lo screenshot dell'utente con la
freccia sparita non si riproduce più); freccia nuova trascinata da un pallino; tratto spostato e salvato; estremità
spostata su un altro lato; etichetta nascosta fra due nodi vicini e mostrata quando c'è spazio; albero nella vista a
nodi e notizia nuova messa sotto i fratelli senza spostare gli altri; tema chiaro e scuro. Restava da decidere dove va una
notizia cercata quando è selezionata una notizia invece di una sezione (punto 1 delle scelte di dettaglio): vedi la
decisione 18.

Stessa preview, poco dopo (decisione 15): verificati nel browser il riquadro di selezione (dentro la radice nella vista a
riquadri e sullo spazio vuoto nella vista a nodi), lo spostamento del gruppo a scatti di griglia, Maiusc + clic, Canc
con il messaggio di conferma, la cancellazione di sezioni annidate e il blocco da fuori casa. Il tasto destro è provato
con eventi simulati (la vista si sposta, il menu del browser non compare); lo spostamento con un dito sul telefono non
è provato.

Decisione 16, verificata nel browser: la disposizione a riquadri dell'esempio è compatta, sulla griglia, senza frecce
che attraversano nodi né porte condivise; "Riordina" dopo uno spostamento a mano ridà le stesse posizioni; con quattro
notizie aggiunte (tre senza frecce, una in una sezione) nessun nodo ne tocca un altro. Lo zoom con la rotella, rotto
dalla decisione 15, funziona di nuovo.

Decisione 17, verificata nel browser: nel riquadro laterale grassetto (anche Ctrl+B), corsivo (Ctrl+I) ed elenco
puntato si salvano da soli; Canc dentro la nota cancella testo e non toglie la notizia dal grafo; Esc esce dalla nota
senza chiudere il riquadro; la pagina della notizia mostra la stessa nota. Il testo incollato perde script, immagini,
stili, tabelle e link non http/https. Nella preview la nota resta nel browser; nella fase 4 la salva il server, che la
ripulisce di nuovo con la stessa lista di tag ammessi prima di scriverla nel database.

**Preview approvata dall'utente il 10 dicembre 2026**: fase 3 chiusa. Le tre pagine in `mockup/` sono la base dei
template della fase 4 (fetta 9 di [piano-fase-4.md](../architettura/piano-fase-4.md)).
