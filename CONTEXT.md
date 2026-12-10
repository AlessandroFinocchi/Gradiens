# Gradiens

Applicazione personale che raccoglie contenuti da YouTube, arXiv e siti web, li filtra con un LLM in base agli interessi dell'utente e li riassume.

## Linguaggio

**Esecuzione**:
Un singolo ciclo di raccolta, filtraggio e riassunto su tutte le fonti configurate, avviato a mano (dashboard, CLI, Telegram) o dalla programmazione giornaliera. Ogni esecuzione produce le proprie metriche.
_Evitare_: scraping, aggiornamento, run, job

**Notizia**:
Un singolo contenuto con data di pubblicazione proveniente da una fonte: un video YouTube, un paper arXiv o un articolo di un sito web.
_Evitare_: item, contenuto, post (come termine generale)

**Short**:
Video YouTube in formato breve. È una Notizia di tipo distinto dal video normale ("short YT" e "video YT" nei filtri), così da poterla filtrare separatamente.
_Evitare_: video breve, clip

**Pertinenza**:
Punteggio da 0 a 100 che misura quanto una Notizia corrisponde a un Interesse. Una notizia ne ha uno per ogni interesse a cui è pertinente, e viene mostrata se almeno uno supera la soglia.
_Evitare_: rilevanza, score, rank

**Profilo del sito**:
Descrizione salvata di come trovare gli articoli di un sito web: perimetro, feed, sitemap, sezioni incluse o escluse, piattaforma e strategia. Viene generato all'aggiunta del sito, è modificabile dall'utente e viene rigenerato solo in caso di guasti ripetuti.
_Evitare_: configurazione del sito, regole, adattatore

**Interesse**:
Qualcosa che interessa all'utente. È formato da un nome (usato nei filtri) e da una descrizione scritta dall'utente, che serve al filtro LLM.
_Evitare_: tema, categoria, tag

**Proposta di nuovo interesse**:
Un nuovo Interesse, con nome e descrizione, generato dall'LLM dalle notizie con il Cuore. Entra in vigore solo se l'utente lo approva. Il Raffinamento degli interessi è stato tolto il 10 dic 2026 (decisione 74).

**Argomento**:
Una storia precisa che si sviluppa nel tempo, come un singolo evento e la sua evoluzione (es. "Attacco ransomware alla ASL X", non "attacchi ransomware"). Raggruppa le notizie che ne seguono gli sviluppi e appare come timeline. Lo assegna l'LLM; fa eccezione il Tema.
_Evitare_: interesse, cluster, storia

**Tema**:
Argomento che l'utente crea o marca perché raccolga tutte le notizie su un soggetto ampio (es. "GTA 6"), con una descrizione facoltativa per l'LLM. L'LLM vi assegna ogni notizia che lo riguarda, anche se è un evento preciso. Non viene cancellato quando resta senza notizie, ma le sue notizie seguono la regola dei 7 giorni. A differenza dell'Interesse non filtra le notizie: le raggruppa.
_Evitare_: categoria, argomento generale

**Grafo**:
Insieme di notizie che l'utente collega a mano, con una radice che porta il nome del grafo, Sezioni e Collegamenti. A differenza dell'Argomento non lo assegna l'LLM e non segue un ordine di tempo. Una notizia in un grafo non viene cancellata dopo 7 giorni. Si mostra a riquadri o a nodi, a scelta per ogni grafo.
_Evitare_: mappa, rete, diagramma, mappa mentale

**Sezione**:
Parte di un Grafo con un titolo e un colore, che contiene notizie e altre sezioni. Ogni notizia o sezione sta in al più una sezione dello stesso grafo. Da non confondere con le sezioni delle Impostazioni o con la sezione Notizie della sidebar.
_Evitare_: gruppo, cartella, nodo intermedio

**Collegamento**:
Freccia che l'utente traccia da una notizia a un'altra dello stesso Grafo, con un'etichetta breve facoltativa. È distinta dall'appartenenza a una Sezione, che nella visualizzazione a nodi si disegna come freccia tratteggiata.
_Evitare_: arco, relazione, link

**Nota**:
Testo formattato che l'utente scrive su una Notizia; una sola per notizia, la stessa nel Grafo e nella pagina della notizia. Si cancella con la notizia.
_Evitare_: commento, annotazione, appunto

**Cuore**:
Segno che l'utente mette su una notizia che gli è interessata. Una notizia con il cuore entra nell'Archivio e contribuisce al Raffinamento degli Interessi.
_Evitare_: preferito, stella, mi piace, like

**Archivio**:
L'insieme delle notizie con il Cuore, conservate senza limite di tempo. Le notizie fuori dall'archivio e da ogni Grafo vengono cancellate 7 giorni dopo la pubblicazione.
_Evitare_: preferiti, salvate, storico

**Finestra di raccolta**:
Numero di giorni, da 1 a 7, prima di un'Esecuzione: per essere raccolta, una notizia deve essere stata pubblicata in quell'intervallo. È distinta dalla cancellazione, che avviene sempre dopo 7 giorni.
_Evitare_: periodo, intervallo di ricerca

**Coperto fino a**:
Per ogni sito, il momento fino a cui le notizie sono già state cercate. L'Esecuzione successiva cerca solo da lì in poi, sempre dentro la Finestra di raccolta; si riparte dalla finestra intera alla prima raccolta, dopo un guasto e dopo un cambio della finestra o del Profilo del sito (ADR 0011).
_Evitare_: ultima lettura, checkpoint

**Copertura parziale**:
Stato di un sito che ha raggiunto il tetto di pagine o di articoli prima di coprire il periodo da cercare: qualche notizia può mancare. Non è un guasto.
_Evitare_: errore, sito incompleto

**Accesso da fuori casa**:
La dashboard aperta da un dispositivo dell'utente che non è il PC su cui gira Gradiens, attraverso la sua rete Tailscale. Alcune azioni si fanno solo dal PC (ADR 0013).
_Evitare_: accesso remoto pubblico, accesso da internet

**Prova di funzionamento**:
Chiamata breve all'LLM fatta prima della raccolta quando la versione di Claude Code è cambiata; se fallisce, l'Esecuzione si ferma.
_Evitare_: prova di fumo, smoke test
