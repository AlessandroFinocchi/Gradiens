# Gradiens – Documento dei requisiti (PRD)

Versione 1.4 del 6 novembre 2026. Questo documento riunisce in un unico testo il [prompt originale](prompt-originale.md) e le 43 decisioni del [registro dell'intervista](decisioni-intervista.md). Se c'è un contrasto con il prompt originale, vale questo documento. I termini in grassetto sono definiti in [CONTEXT.md](../../CONTEXT.md).

Ogni requisito ha un codice (es. `ESE-03`). I test e le verifiche citano questi codici.

## 1. Scopo

Gradiens è un'applicazione personale, con un solo utente. Raccoglie contenuti da YouTube, arXiv e siti web, li filtra con un LLM in base agli **interessi** dell'utente e li riassume in italiano, così che le notizie si possano leggere velocemente e già filtrate.

## 2. Ambiente

- `AMB-01` L'applicazione gira su un computer dell'utente, con Windows 11 o con Linux, con le stesse funzioni. L'installazione usata ogni giorno è oggi un portatile Linux (Debian 13); il PC di casa con Windows 11 e RTX 3070 8 GB resta supportato. Da fuori casa si raggiunge tramite Tailscale. Vedi [ADR 0001](../adr/0001-esecuzione-sul-pc-di-casa.md) e [ADR 0013](../adr/0013-dashboard-da-fuori-casa-con-tailscale-serve.md). *(Aggiornato il 15 novembre 2026.)*
- `AMB-02` L'applicazione non è esposta su internet. La dashboard ascolta solo sul PC (`127.0.0.1`). Da fuori casa, se l'accesso è attivo nelle Impostazioni, la raggiungono solo i dispositivi della rete Tailscale dell'utente, tramite Tailscale Serve sullo stesso PC, con HTTPS; le richieste senza l'identità di Tailscale (per esempio quelle di Tailscale Funnel) si rifiutano. Serve entra da una seconda porta locale, e vale "dal PC" solo una richiesta arrivata sulla porta principale. Si fanno solo dal PC: spegnere Gradiens, cambiare l'avvio all'accensione, creare o togliere le icone, cambiare il bot o la chat Telegram, togliere i cuori, eliminare interessi e fonti, togliere qualcosa da un grafo (`GRA-09`), alzare i tetti (paper arXiv, pagine e articoli dei siti, finestra di raccolta). Da fuori casa si legge, si mette il cuore, si avvia un'esecuzione, si aggiungono fonti e interessi, si costruiscono i grafi. Vedi [ADR 0013](../adr/0013-dashboard-da-fuori-casa-con-tailscale-serve.md). *(Aggiornato il 25 novembre 2026.)*
- `AMB-03` Il codice funziona su Windows e su Linux e non usa dipendenze specifiche di un sistema operativo, così si può spostare su un server. Fa eccezione solo la registrazione dell'avvio all'accensione (`AMB-04`), che ha un ramo per ciascun sistema. I test automatici girano su entrambi.
- `AMB-04` Nelle Impostazioni un interruttore decide come si avvia Gradiens:
  - **all'accensione del PC**: parte da solo, senza bisogno di accedere al sistema né di accendere il monitor. Basta accendere il PC e lanciare l'esecuzione dal bot Telegram;
  - **a mano**, con `gradiens avvia`. È il valore predefinito.

  Quando l'interruttore viene disattivato, la registrazione nel sistema operativo viene rimossa. Su Windows cambiare l'interruttore richiede una conferma di amministratore sullo schermo del PC, quindi si fa stando al PC e non da remoto (vedi [ADR 0005](../adr/0005-avvio-all-accensione-con-attivita-pianificata.md)). Su Linux si usa un servizio utente di systemd; se il sistema chiede la password di amministratore per farlo partire senza accesso, la dashboard mostra il comando da lanciare in un terminale (vedi [ADR 0007](../adr/0007-avvio-all-accensione-su-linux-con-systemd.md)).
- `AMB-05` Una persona senza familiarità con l'informatica deve poter accendere e spegnere Gradiens e vederne lo stato (spento, acceso, esecuzione in corso) con una piccola interfaccia grafica, senza usare il terminale, su Windows e su Linux. I comandi `gradiens avvia`, `stato` e `spegni` restano. È una piccola finestra, il pannello di controllo, che si apre da un'icona sul desktop e nel menu delle applicazioni. L'icona si crea e si toglie con un interruttore nella sezione Avvio delle Impostazioni, e l'ultimo passo della configurazione iniziale propone di crearla. Vedi [ADR 0009](../adr/0009-pannello-di-controllo-con-tkinter.md).

## 3. Interessi

- `INT-01` Un **interesse** ha un nome, usato nei filtri, e una descrizione scritta dall'utente, che il filtro LLM usa per valutare le notizie.
- `INT-02` Dalle Impostazioni l'utente aggiunge, modifica, rinomina ed elimina gli interessi. Deve sempre esistere almeno un interesse.
- `INT-03` Il filtro funziona qualunque sia la lingua della notizia e qualunque sia la lingua in cui è scritto l'interesse.
- `INT-04` *Tolto il 10 dic 2026 (decisione 74).* Era il **raffinamento**: un testo aggiuntivo all'interesse, proposto dall'LLM dalle notizie con il cuore e da approvare.
- `INT-05` *Tolto il 10 dic 2026 (decisione 74).* Era la modifica a mano del raffinamento.
- `INT-06` Se le notizie con il cuore rivelano un tema che nessun interesse copre, l'LLM propone un nuovo interesse. Dopo almeno 3 cuori nuovi, l'LLM riceve gli interessi e quelle notizie con i loro punteggi e decide se c'è un tema nuovo. Anche questa proposta va approvata dall'utente.
- `INT-07` Aggiungere un interesse (anche approvando una proposta) o modificarne la descrizione vale solo per le notizie valutate da quel momento in poi. Le notizie già valutate tengono i loro punteggi e non si rivalutano.
- `INT-08` Rinominare un interesse ne cambia solo l'etichetta.
- `INT-09` Eliminare un interesse cancella i suoi punteggi di **pertinenza**:
  - le notizie che non hanno più nessun punteggio sopra la soglia escono dalle pagine Notizie;
  - le notizie in archivio restano, con l'etichetta "interesse eliminato".

## 4. Fonti

### 4.1 YouTube

- `YT-01` L'utente aggiunge un canale incollando un suo indirizzo qualsiasi (`@nome`, `/channel/ID` o il link di un video). L'applicazione ricava il canale da sola.
- `YT-02` Vengono raccolti i video nuovi dei canali configurati. Gli **Short** sono inclusi e sono un tipo di notizia distinto dal video normale.
- `YT-03` Valgono come trascrizione anche i sottotitoli generati automaticamente da YouTube.
- `YT-04` Le dirette e le anteprime si elaborano solo quando sono disponibili, cioè dopo la trasmissione.
- `YT-05` I video senza trascrizione:
  - non vengono valutati e non diventano notizie;
  - compaiono solo nel resoconto dell'esecuzione, canale per canale, con lo stato "trascrizione assente" (o un altro problema, se è diverso) e il link al video.
- `YT-06` Se YouTube limita le richieste (blocca l'IP per qualche ora), l'esecuzione smette di chiedergli trascrizioni al primo blocco. I video rimasti non sono errori né si perdono: si riprovano alle esecuzioni successive, anche se nel frattempo sono usciti dal feed del canale, finché restano nella finestra di raccolta. Resoconto, Home, messaggio Telegram e CLI dicono quanti sono (aggiunto il 28 nov).

### 4.2 arXiv

- `ARX-01` L'utente sceglie le categorie arXiv nelle Impostazioni (es. `cs.CR`, `cs.AI`). Le categorie sono facoltative, come canali e siti: basta una fonte di qualsiasi tipo (`UI-11`). A ogni categoria può dare un nome facoltativo (es. "Crittografia e Sicurezza" per `cs.CR`), che la dashboard mostra al posto del codice: nel filtro delle fonti, nelle notizie dell'elenco e nella pagina della notizia. Un paper appartiene a tutte le categorie scelte in cui arXiv lo elenca, non a una sola: la dashboard e Telegram le mostrano tutte, e il filtro delle fonti lo trova con ognuna, una volta sola. Le sue categorie non scelte non si salvano. *(Aggiornato il 16 dicembre 2026, decisione 77.)*
- `ARX-02` I paper nuovi delle categorie scelte passano dal pre-filtro dal più recente, a blocchi, finché i promossi raggiungono il tetto di ogni categoria (`ARX-03`); gli altri entrano nel registro delle notizie già viste (ADR 0010).
- `ARX-03` Ogni categoria ha un tetto configurabile, 30 all'inizio, di paper elaborati per esecuzione; non c'è un tetto totale. Se il tetto viene superato si elaborano i paper più recenti della categoria e il resoconto segnala "tetto raggiunto". Un paper in più categorie scelte (`ARX-01`) conta nel tetto di ognuna e si elabora se c'è posto in almeno una. I paper oltre il tetto entrano nel registro delle notizie già viste e non si riprendono nelle esecuzioni successive. *(Aggiornato il 17 dicembre 2026, decisione 78.)*
- `ARX-04` Per un paper, il contenuto che l'LLM valuta e riassume è l'abstract restituito dall'API di arXiv, insieme al titolo. Il PDF non si scarica. Per leggere il paper intero c'è il link all'originale.

### 4.3 Siti web

**Aggiunta e profilo**

- `WEB-01` Per aggiungere un sito basta il suo indirizzo, senza configurazioni scritte apposta per quel sito. L'indirizzo può essere la home page o una sezione.
- `WEB-02` All'aggiunta, l'applicazione analizza il sito una volta e salva un **profilo del sito** che contiene:
  - perimetro;
  - feed;
  - sitemap;
  - sezioni;
  - piattaforma riconosciuta;
  - dove si trova la data degli articoli;
  - strategia scelta.

  L'utente vede un'anteprima degli articoli che il sito produrrebbe.
- `WEB-03` Nelle Impostazioni il profilo è visibile e modificabile. L'utente può:
  - includere o escludere sezioni e feed;
  - aggiungere a mano un feed o una sezione;
  - impostare limiti di pagine e di articoli.
- `WEB-04` L'LLM può intervenire solo sul profilo del sito, mai durante le esecuzioni: le esecuzioni usano le regole salvate e non consumano token per la scoperta. Oggi lo fa su richiesta dell'utente: il bottone "Chiedi aiuto all'LLM" propone quali sezioni usare e cosa escludere, con un tetto stimato di 10.000 token per richiesta, e le proposte entrano nel profilo solo se l'utente le applica ([ADR 0012](../adr/0012-llm-del-profilo-del-sito-nel-backend.md)). *(Aggiornato il 17 novembre 2026, decisioni 19 e 58 di `docs/miglioramenti/decisioni.md`.)*
- `WEB-05` Lo scraping è sempre fatto dal codice dell'applicazione e non viene mai affidato agli strumenti di navigazione di un provider LLM.

**Perimetro**

- `WEB-06` Se l'indirizzo è una home page, il perimetro è l'intero dominio, sottodomini compresi.
- `WEB-07` I domini esterni trovati durante l'analisi compaiono nel profilo come "siti collegati", disattivati. L'utente li può attivare.
- `WEB-08` Un feed ospitato su un altro dominio (feedburner, Substack) si usa per trovare gli articoli, se il sito lo collega, ma non allarga il perimetro. Di un feed valgono le voci del sito, quelle sull'host del feed stesso (es. `nome.substack.com`) e quelle dei siti collegati attivati (`WEB-07`); le voci di altri domini si scartano (decisione 18 di `docs/miglioramenti/decisioni.md`, 13 nov 2026).
- `WEB-09` Se l'indirizzo è una sezione, l'esplorazione resta dentro la sezione: le sue pagine successive e le sue sottosezioni, senza sottodomini. Gli articoli che la sezione elenca valgono anche se il loro indirizzo è fuori dal percorso della sezione (casi e3rehab, ACN).

**Scoperta degli articoli**

- `WEB-10` La scoperta procede a cascata, dalla strategia più affidabile ed economica alla più costosa, e combina i risultati:
  1. feed RSS/Atom (dai tag `rel="alternate"`, dai link nella pagina e dai percorsi comuni);
  2. sitemap (da robots.txt e dai percorsi comuni, news sitemap comprese);
  3. API della piattaforma (es. l'API REST di WordPress);
  4. esplorazione controllata dell'HTML statico (menu, sezioni, paginazione) con profondità limitata, che si ferma quando gli articoli diventano più vecchi della finestra di raccolta.
- `WEB-11` La cascata gestisce questi casi, emersi dalla [verifica dei siti](verifica-siti-esempio-2026-11-02.md):
  - un feed che risponde con HTML non è un feed;
  - i feed possono stare su altri domini o sottodomini, e i loro indirizzi possono non avere il protocollo (`//host/…`);
  - gli elementi di un feed possono non essere in ordine di data;
  - la pagina di partenza può non contenere tutti gli articoli della finestra.
- `WEB-12` Le strategie di scoperta e di estrazione sono moduli intercambiabili. Si possono aggiungere nuove piattaforme o adattatori per un singolo sito senza toccare il resto.
- `WEB-13` La prima versione non ha un browser headless. Un sito che mostra i contenuti solo tramite JavaScript riceve lo stato "richiede JavaScript", con il suggerimento di inserire a mano l'indirizzo di un feed.

**Estrazione e date**

- `WEB-14` Il testo principale si estrae con una libreria di tipo readability. Titolo, autore, data e sezione si prendono dai metadati della pagina (JSON-LD, Open Graph, `<time>`).
- `WEB-15` La data di pubblicazione si cerca in quest'ordine: feed o sitemap, metadati della pagina, URL, data relativa nell'elenco (es. "2 giorni fa"). Se non si trova, la notizia riceve lo stato "data incerta".
- `WEB-16` Le pagine si leggono correttamente qualunque sia la codifica (es. ISO-8859-1) e la lingua.

**Scraping rispettoso**

- `WEB-17` Il robots.txt si controlla prima di qualsiasi altra richiesta al sito, comprese quelle all'API della piattaforma.
- `WEB-18` Ogni dominio ha un limite di richieste, con pause tra una e l'altra. Le richieste usano uno User-Agent identificabile ma generico, senza dati personali. Sono previsti timeout, nuovi tentativi e cache HTTP (ETag e Last-Modified).
- `WEB-19` A ogni esecuzione ogni sito ha un tetto di pagine e un tetto di articoli.
- `WEB-20` Paywall, captcha e protezioni anti-bot non si aggirano. Si usa ciò che è pubblico, si cerca un canale ufficiale alternativo (es. il feed RSS dell'ACN) oppure si segnala il limite.

**Esclusioni**

- `WEB-21` Le offerte commerciali si escludono nel profilo, escludendo la sezione o il percorso. All'analisi del sito l'applicazione propone già come escluse le sezioni commerciali.
- `WEB-22` I contenuti sponsorizzati mescolati agli articoli li riconosce il pre-filtro LLM.
- `WEB-23` Nelle Impostazioni ci sono due interruttori globali, entrambi attivi per default: "Escludi contenuti sponsorizzati e offerte" ed "Escludi articoli a pagamento". Se il secondo è disattivo, gli articoli a pagamento vengono mostrati con il riassunto della parte pubblica e lo stato "contenuto parziale (paywall)". L'interruttore "Escludi contenuti sponsorizzati e offerte" vale per gli articoli dei siti e per i paper arXiv, **non per i video YouTube** (tipi video e short): un video che il pre-filtro segnala come sponsorizzato passa comunque alla valutazione completa, che decide con gli interessi (decisione 36 di `docs/miglioramenti/decisioni.md`, 15 nov 2026).

**Rigenerazione e stati**

- `WEB-24` Il profilo si rigenera in automatico solo dopo guasti veri per 3 esecuzioni di fila. Sono guasti veri:
  - un feed che risponde con un errore (es. 404) o con HTML;
  - un errore di lettura;
  - un feed fermo mentre la sitemap mostra articoli più recenti.

  "Zero articoli nuovi", da solo, non fa mai scattare la rigenerazione.

  Il nuovo profilo sostituisce il vecchio solo se la nuova analisi trova almeno una strategia che funziona; i feed aggiunti a mano non contano, perché si copiano dal vecchio profilo. Altrimenti (sito che non risponde, bloccato o cambiato) si tiene il profilo di prima, il sito resta in errore con la spiegazione e tra gli avvisi della Home, e la rigenerazione si riprova ogni 3 guasti di fila (decisione 21 di `docs/miglioramenti/decisioni.md`, 13 nov 2026).
- `WEB-25` Dopo la rigenerazione il sito ha lo stato "profilo rigenerato" e si vedono le differenze rispetto al profilo precedente. La rigenerazione conserva le modifiche manuali dell'utente. Un feed aggiunto a mano che smette di funzionare viene segnalato ma non rimosso. Nelle Impostazioni un bottone permette di rigenerare il profilo a mano, con la stessa regola di `WEB-24`: se la nuova analisi non trova nessuna strategia che funziona, il profilo non cambia e la finestra lo dice.
- `WEB-26` Ogni sito ha uno stato visibile, per esempio:
  - "ok";
  - "nessun articolo nuovo", che è un esito normale e non un errore;
  - "accesso bloccato";
  - "richiede JavaScript";
  - "profilo rigenerato";
  - "nessuna strategia funzionante";
  - "copertura parziale": il sito ha raggiunto il tetto di pagine o di articoli (`WEB-19`) prima di coprire il periodo da cercare, quindi qualche articolo può mancare. Non è un guasto (`WEB-24`). Il periodo da cercare va dalla raccolta precedente a oggi, sempre dentro la finestra di raccolta (`ESE-03`): ogni sito ricorda fino a quando è stato coperto e riparte dalla finestra intera alla prima raccolta, dopo un guasto e dopo un cambio della finestra o del profilo (ADR 0011, decisioni 17, 34 e 37 di `docs/miglioramenti/decisioni.md`).

  Ogni notizia ha uno stato visibile, per esempio "ok", "data incerta", "contenuto parziale (paywall)", "errore di estrazione".

### 4.4 Duplicati

- `DUP-01` Una notizia si riconosce dal suo indirizzo, normalizzato: https, senza frammento né parametri di tracciamento, per arXiv senza il numero di versione. Un registro delle notizie già viste impedisce di rielaborare lo stesso indirizzo, quindi due notizie con lo stesso link non coesistono. Notizie con indirizzi diversi coesistono, anche se raccontano la stessa cosa da fonti diverse.
- `DUP-02` Un articolo che incorpora o linka un video YouTube e il video stesso restano due notizie separate: non si uniscono.
- `DUP-03` Notizie diverse sullo stesso evento non sono duplicati: restano separate e vanno nello stesso **argomento**.

## 5. Esecuzione

**Avvio**

- `ESE-01` Un'**esecuzione** si avvia in quattro modi:
  - dal bottone in dashboard. Nella Home si scelgono le sorgenti da raccogliere (Siti web, YouTube, arXiv; all'inizio tutte); nelle pagine Notizie il bottone raccoglie solo la sorgente della pagina, per esempio per ripetere YouTube dopo un blocco (`YT-06`). Resoconto, Home e messaggio Telegram dicono quando un'esecuzione ha raccolto solo alcune sorgenti. Le pagine aperte vedono partire anche l'esecuzione programmata: l'avanzamento e il sottotitolo di Home e pagine Notizie si aggiornano da soli (aggiunto il 30 nov);
  - dalla CLI;
  - dal comando `/aggiorna` del bot Telegram;
  - dalla programmazione giornaliera, il cui orario si configura nelle Impostazioni (predefinito alle 7:00, nell'ora del PC). La programmazione la gestisce l'applicazione stessa mentre è in funzione, e si può mettere in pausa (`TG-10`). Se all'orario Gradiens non era in funzione, l'esecuzione si recupera appena parte: se l'orario di oggi è già passato e da allora non è partita nessuna esecuzione, di qualunque tipo, se ne avvia una, una sola anche dopo più giorni di spegnimento. Non conta un'esecuzione fallita per mancanza di rete: l'esecuzione aspetta la rete fino a 15 minuti, e se fallisce lo stesso la giornata si recupera al successivo avvio di Gradiens. Con la programmazione in pausa non si recupera niente. Al ritorno all'ora solare un orario tra le 2:00 e le 2:59 si ripete, ma l'esecuzione parte una volta sola.
- `ESE-02` Gira una sola esecuzione alla volta. Se ne viene richiesta un'altra mentre una è in corso, la richiesta viene rifiutata con il messaggio "esecuzione già in corso".

**Raccolta e filtro**

- `ESE-03` Si raccolgono solo le notizie pubblicate nella **finestra di raccolta**, che si configura nelle Impostazioni da 1 a 7 giorni (valore predefinito 7). Per le notizie con data incerta conta la data di scoperta.
- `ESE-04` **Pre-filtro**: l'LLM legge a blocchi titolo e sommario delle notizie nuove (dei paper arXiv solo quelli che servono a riempire i tetti delle categorie, `ARX-02`) e scarta quelle fuori tema e quelle escluse (vedi `WEB-22` e `WEB-23`). Le notizie delle fonti con soglia 0 (`ESE-06`) non passano dal pre-filtro. *(Aggiornato il 26 novembre 2026.)*
- `ESE-05` **Valutazione completa**: per le notizie che passano il pre-filtro si scarica il testo completo o la trascrizione. L'LLM assegna un punteggio di pertinenza da 0 a 100 per ogni interesse pertinente, quindi una notizia può corrispondere a più interessi. Nella stessa fase l'LLM:
  - scrive il riassunto in italiano. Il riassunto deve essere corretto e completo: riporta solo ciò che c'è nel contenuto, senza aggiunte, e ne copre tutti i punti principali, non solo l'inizio. Se il contenuto è parziale, il riassunto lo dice;
  - traduce il titolo in italiano, se la notizia è in un'altra lingua.

  L'argomento si assegna dopo, con un passo unico per tutte le notizie mostrate dall'esecuzione (`ESE-08`).
- `ESE-06` Una notizia viene mostrata se almeno uno dei suoi punteggi raggiunge o supera la soglia. La soglia generale si configura nelle Impostazioni e per default vale 60. Ogni fonte (sito, canale YouTube, categoria arXiv) può avere una soglia sua, da 0 a 100, che vale al posto di quella generale; vuota, vale la generale. Per un paper in più categorie scelte (`ARX-01`) vale la soglia più bassa tra le loro (decisione 77). Con la soglia 0 la fonte salta anche il pre-filtro (`ESE-04`): tutte le sue notizie nuove si valutano, si riassumono e si mostrano, anche quelle lontane da ogni interesse; quando si filtra per interesse compaiono solo quelle con un punteggio per quell'interesse. La soglia 0 consuma più quota, quindi da fuori casa non si imposta (`AMB-02`). La soglia di una fonte vale anche per le notizie già salvate: cambiandola, quelle sopra la nuova soglia compaiono o spariscono (decisione 73). *(Aggiornato il 26 novembre 2026.)*
- `ESE-07` Delle notizie scartate si conserva solo l'indirizzo, nel registro delle notizie già viste.

**Argomenti**

- `ESE-08` Dopo la valutazione, in un passo unico, l'LLM assegna ogni notizia mostrata dall'esecuzione a un argomento esistente, oppure ne crea uno nuovo, oppure non le assegna nessun argomento. Vede insieme tutte le notizie dell'esecuzione, così quelle sullo stesso evento finiscono nello stesso argomento. Una notizia appartiene al massimo a un argomento. Un argomento è un singolo evento e la sua evoluzione, non un tema generale. Vedi [ADR 0008](../adr/0008-argomenti-assegnati-a-fine-esecuzione.md).
- `ESE-08b` Fanno eccezione i **temi**: argomenti che l'utente crea o marca come tema perché raccolgano tutte le notizie su un soggetto ampio (es. "GTA 6"). L'LLM li vede in un elenco a parte, con il nome e la descrizione facoltativa scritta dall'utente, e vi assegna ogni notizia che riguarda il tema, anche se è un evento preciso: tra un tema e un argomento-evento vince il tema. I temi si mandano sempre all'LLM, senza il limite dei 30 giorni e dei 100 argomenti. L'LLM non crea temi e non li toglie. Vedi [ADR 0015](../adr/0015-temi-scelti-dall-utente.md). *(Aggiunto il 27 novembre 2026.)*

**Cancellazione delle notizie**

- `ESE-09` All'inizio di ogni esecuzione, e comunque almeno una volta al giorno, si cancellano le notizie più vecchie di 7 giorni che non sono in **archivio** né in un **grafo** (`GRA-08`). Il limite resta di 7 giorni qualunque sia la finestra di raccolta, quindi fuori dall'archivio e dai grafi non compaiono mai notizie più vecchie di 7 giorni. Per le notizie con data incerta conta la data di scoperta. *(Aggiornato il 25 novembre 2026.)*
- `ESE-10` Un argomento che resta senza notizie viene cancellato. Un tema no: resta finché l'utente non lo elimina o non gli toglie il segno di tema (`ESE-08b`). Le notizie di un tema seguono la regola dei 7 giorni come le altre.

**Metriche e interruzione**

- `ESE-11` Ogni esecuzione registra la durata totale e le metriche, divise per tipo di fonte:
  - tempo di raccolta (le fonti si leggono in parallelo e pre-filtro e valutazione mescolano fonti diverse, quindi una durata per fonte che si sommi al totale non esiste);
  - notizie esaminate (quelle nuove nella finestra di raccolta);
  - scartate dal pre-filtro;
  - scartate dalla valutazione;
  - escluse;
  - mostrate;
  - errori;
  - token usati e costo stimato in dollari, divisi per ruolo. Per Claude Code e per i modelli locali si mostrano solo i token, perché non hanno un costo a consumo.

  Non c'è nessun tetto di spesa.
- `ESE-12` Se l'applicazione viene spenta durante un'esecuzione, l'esecuzione viene segnata come "interrotta". Ciò che è già stato elaborato si conserva, e le notizie rimaste si riprendono all'esecuzione successiva, se sono ancora nella finestra.
- `ESE-13` Un'esecuzione fallita viene segnalata con il suo motivo, nella dashboard e su Telegram.

## 6. Provider LLM

- `LLM-01` I provider LLM sono intercambiabili, dietro un'unica interfaccia. Aggiungere un provider (es. Gemini) non richiede modifiche al resto dell'applicazione.
- `LLM-02` La prima versione supporta tre provider:
  - **Claude Code**, che è il default: l'app usa la modalità senza interfaccia (`claude -p`) di Claude Code, già installato sul PC e collegato all'account dell'utente. Le chiamate consumano la quota del suo abbonamento (es. Pro), senza costi aggiuntivi. Vedi [ADR 0006](../adr/0006-claude-code-come-provider-predefinito.md);
  - **API di Claude**, con una chiave a pagamento, in alternativa;
  - un collegamento compatibile con l'API di OpenAI, che copre i modelli locali (Ollama, LM Studio).
- `LLM-03` Nelle Impostazioni si scelgono provider e modello separatamente per due ruoli:
  - **pre-filtro**;
  - **elaborazione**, che comprende valutazione completa, riassunto, argomento, proposte di nuovi interessi e analisi del profilo dei siti.

  Il default di entrambi i ruoli è Claude Code con un modello economico (Haiku). Per il pre-filtro, che fa più chiamate, si può scegliere un modello locale per risparmiare quota dell'abbonamento.
- `LLM-04` La configurazione di ChatGPT e di Gemini è fuori dalla prima versione.
- `LLM-05` Con Claude Code ogni chiamata è isolata: niente strumenti, niente server MCP, niente conversazioni salvate. Il modello riceve solo il testo da valutare e risponde nel formato richiesto.
- `LLM-06` Se la quota dell'abbonamento si esaurisce durante un'esecuzione, l'esecuzione si ferma con lo stato "interrotta" e il motivo "quota dell'abbonamento esaurita", con l'orario in cui torna disponibile se Claude Code lo indica. Ciò che è già elaborato si conserva, e le notizie rimaste si riprendono all'esecuzione successiva, come in `ESE-12`.
- `LLM-07` Con Claude Code ogni esecuzione registra la versione del programma, nel log e nelle metriche. Quando la versione cambia (Claude Code si aggiorna da solo), prima della raccolta parte una chiamata breve di prova: se riesce, la Home e il messaggio Telegram lo dicono; se fallisce, l'esecuzione si ferma come "fallita" con il motivo e la prova si ripete alla successiva. Un login rifiutato ferma subito l'esecuzione, "fallita", senza nuovi tentativi. *(Aggiunto il 17 novembre 2026, decisioni 45 e 61 di `docs/miglioramenti/decisioni.md`.)*

## 7. Telegram

- `TG-01` Telegram è facoltativo (decisione 70). Il bot si collega nella configurazione iniziale, dove il passo si può saltare, oppure dopo, nella sezione Telegram delle Impostazioni, seguendo un tutorial passo dopo passo:
  1. aprire @BotFather in Telegram, creare il bot con `/newbot` e scegliere nome e username;
  2. copiare il token del bot nell'app, che verifica subito che il token funzioni;
  3. mandare `/start` al proprio bot. L'app rileva la chat, ne mostra il nome e chiede di confermarla come unica chat autorizzata.

  Alla fine l'app registra l'elenco dei comandi presso Telegram, così compaiono nel menu del bot.
- `TG-02` Il bot risponde solo alla chat configurata e ignora tutti gli altri messaggi.
- `TG-03` Alla fine di ogni esecuzione il bot manda un messaggio che contiene:
  - per ogni tipo di fonte (arXiv, YouTube, siti web), le 3 notizie con la pertinenza più alta, ciascuna con titolo in italiano, fonte, interesse con il suo punteggio, una o due frasi di riassunto e link;
  - una riga di metriche: esaminate, mostrate, durata, errori, costo (o token, per Claude Code e i modelli locali).

  Se l'accesso da fuori casa è attivo (`AMB-02`), in fondo al messaggio c'è il link al resoconto dell'esecuzione nella dashboard; il link si apre solo dai dispositivi della rete Tailscale. Altrimenti il messaggio non contiene link alla dashboard. *(Aggiornato il 17 novembre 2026, ADR 0013.)*
- `TG-04` Se un tipo di fonte ha meno di 3 notizie si mostrano quelle presenti. Se non ne ha nessuna, il messaggio dice "nessuna notizia nuova".
- `TG-05` Al comando `/aggiorna` il bot risponde "esecuzione avviata" oppure "esecuzione già in corso".
- `TG-06` Il comando `/help` elenca tutti i comandi del bot e spiega cosa fa ciascuno.
- `TG-07` Il comando `/stato` mostra le stesse informazioni di `gradiens stato` (`CLI-03`):
  - l'esecuzione in corso con il suo avanzamento, oppure l'ultima conclusa con la riga di metriche di `TG-03`;
  - la prossima esecuzione programmata, oppure "programmazione in pausa" (vedi `TG-10`).
- `TG-08` Il comando `/ultima` rimanda il messaggio di fine dell'ultima esecuzione conclusa (`TG-03`). Se non c'è ancora nessuna esecuzione, il bot risponde "nessuna esecuzione ancora".
- `TG-09` Le notizie del messaggio di `TG-03` sono numerate, e in fondo al messaggio c'è un bottone ❤️ per ognuna, con il suo numero e l'inizio del titolo (Telegram mette i bottoni solo in fondo a un messaggio). Il bottone mette o toglie il cuore, con lo stesso effetto del cuore in dashboard (`UI-05`). Il bottone mostra se il cuore è già messo. Se la notizia è già stata cancellata, il bot risponde "notizia non più disponibile".
- `TG-10` I comandi `/pausa` e `/riprendi` sospendono e riattivano l'esecuzione programmata giornaliera. Durante la pausa le esecuzioni avviate a mano funzionano normalmente. La pausa resta attiva anche dopo un riavvio, si vede in Home e si può togliere anche dalle Impostazioni. I comandi mandati mentre Gradiens è spento vanno persi: un `/pausa` mandato a PC spento non impedisce il recupero all'accensione (`ESE-01`). `/riprendi` non recupera l'esecuzione saltata durante la pausa. Le due cose sono scritte nelle risposte del bot e nell'Aiuto.

## 8. Dashboard

Tutta l'interfaccia è in italiano. L'applicazione si usa interamente dalla dashboard. Tutta la dashboard segue lo stile delle app Claude, con tema chiaro e scuro e notizie mostrate come elenco compatto (variante 2 di [mockup/00-confronto-stili.html](../../mockup/00-confronto-stili.html)).

- `UI-01` **Sidebar**: mostra sempre le icone di tutte le pagine. Quando ci si passa sopra con il puntatore, o la si raggiunge con la tastiera, si espande e mostra anche i nomi; la pagina si sposta per non finirci sotto (sul telefono la sidebar resta sopra il contenuto). Un clic sul simbolo di Gradiens in alto la fissa espansa, un altro clic la sblocca; la scelta vale per tutte le pagine. Chiusa la finestra delle Impostazioni, la sidebar torna stretta. In alto ci sono, in quest'ordine, la Home, la sezione Notizie con le pagine Siti web, YouTube e arXiv (`UI-04`), poi Timeline, Grafi (`GRA-10`) e Archivio. Il titolo della sezione Notizie si legge a sidebar espansa; stretta, la sezione è separata da due righe (decisione 69). In basso, separate, ci sono Aiuto e, sotto, l'icona a ingranaggio delle Impostazioni. L'ingranaggio mostra un segnale quando almeno una sezione delle Impostazioni ne ha uno (`UI-10`). *(Aggiornato il 25 novembre 2026.)*
- `UI-02` **Home**, organizzata in quattro blocchi:
  1. ultima esecuzione, con ora di avvio, durata, metriche, errori, bottone "Avvia esecuzione" (accanto, staccati, tre interruttori con la sola icona scelgono le fonti da raccogliere) e avanzamento se un'esecuzione è in corso; prossima esecuzione programmata, oppure "programmazione in pausa";
  2. "In evidenza", con le 3 notizie a pertinenza più alta per ogni tipo di fonte (siti web, YouTube, arXiv) tra quelle scoperte nelle ultime 24 ore e mostrate nelle pagine Notizie; il titolo di ogni gruppo porta alla sua pagina;
  3. avvisi: proposte di nuovi interessi da approvare, siti in stato di errore, argomenti con notizie nuove;
  4. storico delle esecuzioni.

  Non c'è un digest scritto dall'LLM.
- `UI-03` **Resoconto di un'esecuzione**, che si apre dallo storico. Contiene:
  - le metriche divise per tipo di fonte;
  - lo stato di ogni sito e di ogni canale;
  - i video senza trascrizione;
  - le notizie escluse;
  - la segnalazione del tetto arXiv, se è stato raggiunto.
- `UI-04` **Pagine Notizie**: le notizie sono divise in tre pagine, una per sorgente: Siti web, YouTube (video e short) e arXiv (decisione 69). Ognuna mostra le notizie di quella sorgente degli ultimi 7 giorni che superano la soglia. Per ogni notizia mostra:
  - titolo originale, e la traduzione italiana se la notizia è in un'altra lingua;
  - fonte, tipo e data;
  - interessi con il loro punteggio;
  - argomento;
  - stato;
  - link.

  Il riassunto non compare nell'elenco, per tenerlo compatto: si legge nella pagina della notizia (decisione 70).

  Da qui si avvia un'esecuzione con un bottone. Cliccando una notizia si apre la pagina della notizia specifica (`UI-13`). La pagina della notizia torna alla pagina della sua sorgente.
- `UI-05` Il **cuore** mette una notizia in archivio e conta per la proposta di nuovi interessi (`INT-06`). Se si toglie il cuore, la notizia torna alla regola dei 7 giorni.
- `UI-06` **Filtri** delle pagine Notizie:
  - tipo: solo nella pagina YouTube, video YT e short YT (nell'Archivio tutti e quattro i tipi);
  - interesse;
  - data;
  - fonte: solo le fonti della pagina, e tra queste quelle dei tipi selezionati (tutte se non è selezionato nessun tipo); una fonte scelta che non appartiene ai tipi selezionati si ignora;
  - cuore.

  Fonti e interessi sono caselle in un pannello a destra dell'elenco, in due gruppi con titolo, "Fonti" e "Interessi", separati da una riga; il pannello resta fermo a schermo sotto la testata mentre l'elenco scorre, e scorre per conto suo se è più alto dello schermo (decisione 75); sugli schermi stretti sta sopra l'elenco e si apre con un clic. Gli altri filtri restano sopra l'elenco. Dentro lo stesso filtro i valori si combinano in OR, filtri diversi si combinano in AND.
- `UI-07` **Ordinamento** delle pagine Notizie, con verso invertibile, per due criteri:
  - pertinenza, che è il default: conta il punteggio più alto, oppure il più alto tra gli interessi filtrati;
  - data di pubblicazione: per le notizie con data incerta conta la data di scoperta.
- `UI-08` **Archivio**: tutte le notizie con il cuore, di ogni sorgente, in una pagina sola. Non vengono mai cancellate e hanno gli stessi filtri e ordinamenti delle pagine Notizie, con il filtro per tipo su tutti e quattro i tipi; il pannello mostra solo le fonti delle notizie con il cuore.
- `UI-09` **Timeline**:
  - è un elenco compatto di argomenti: per ognuno mostra solo il nome, i metadati (numero di notizie, periodo, ultimo aggiornamento, notizie in archivio, notizie arrivate con l'ultima esecuzione) e i bottoni per rinominare, unire ed eliminare. Eliminare agisce subito, senza conferma: le notizie restano, senza argomento (decisione 76);
  - compaiono solo gli argomenti con almeno 2 notizie, prima quelli aggiornati più di recente;
  - in cima c'è la sezione **Temi** (`ESE-08b`), con il bottone "Nuovo tema" che chiede il nome e la descrizione facoltativa: il tema esiste subito, vuoto, e riceve le notizie dalla prossima esecuzione. I temi compaiono anche con meno di 2 notizie, prima quelli aggiornati più di recente e i vuoti per ultimi. Sotto ci sono gli argomenti;
  - un filtro mostra tutti gli argomenti e i temi, solo quelli con almeno una notizia con il cuore oppure solo quelli senza notizie con il cuore;
  - cliccando un argomento si apre la **pagina dell'argomento**, con un indirizzo proprio, che mostra tutte le sue notizie in ordine di tempo, cioè quelle degli ultimi 7 giorni e quelle in archivio. Ogni notizia apre la pagina della notizia specifica (`UI-13`). Anche qui si può rinominare, unire ed eliminare l'argomento;
  - nella pagina dell'argomento un interruttore lo marca come tema o gli toglie il segno, e per un tema si scrive o si cambia la descrizione. Un argomento che smette di essere tema torna alle regole degli argomenti: con meno di 2 notizie sparisce dalla Timeline, senza notizie viene cancellato (`ESE-10`). Unendo due argomenti, se almeno uno è un tema la destinazione diventa tema, tiene nome e descrizione, e prende la descrizione dell'altro se non ne ha una. Le notizie già presenti non si riassegnano a un tema nuovo: si portano dentro con "Unisci". Da fuori casa si fa tutto, come per gli argomenti;
  - nella Timeline e nella pagina dell'argomento un **cuore** vale per tutte le sue notizie: se almeno una non ha il cuore, lo mette a tutte; se lo hanno tutte, lo toglie a tutte, dopo una conferma che ricorda che quelle più vecchie di 7 giorni saranno cancellate alla pulizia. Da fuori casa il cuore si mette ma non si toglie, come per una notizia (decisione 71);
  - nella pagina dell'argomento, con almeno 2 notizie, il bottone "Riassumi l'evoluzione" chiede all'LLM dell'elaborazione un racconto di 100-250 parole: di cosa si tratta, come si è evoluto con le date dei passaggi, a che punto è oggi, solo con ciò che c'è nelle notizie. Il testo si salva sull'argomento con la data e il numero di notizie; quando le notizie cambiano (nuove, scadute o unite) si mostra "da aggiornare" e il bottone diventa "Aggiorna il riassunto". Aggiornando, l'LLM riceve anche il riassunto precedente e ne tiene i fatti, così l'inizio della storia resta anche quando le prime notizie sono già state cancellate. La chiamata parte solo su richiesta, mai durante le esecuzioni, e consuma quota (decisione 72).
- `UI-10` **Impostazioni**: si aprono dall'ingranaggio come finestra sopra la pagina corrente, nello stile delle impostazioni delle app Claude, e si chiudono con la X o con Esc. Sul telefono occupano tutto lo schermo. A sinistra c'è l'elenco delle sezioni, ognuna con la sua icona; a destra il contenuto della sezione scelta. Le sezioni sono:
  - **Interessi**: interessi e proposte di nuovi interessi da approvare. Ogni interesse è compresso e mostra solo il nome; un clic lo espande per vedere e modificare la descrizione;
  - **Canali YouTube**, ognuno con la sua soglia (`ESE-06`);
  - **Siti web**, con il loro profilo e la loro soglia;
  - **arXiv**: categorie, ognuna con la sua soglia e il suo tetto di paper;
  - **Modelli LLM**: provider e modello per i due ruoli, stato di Claude Code, chiavi API;
  - **Esecuzione**: soglia di pertinenza generale, finestra di raccolta (da 1 a 7 giorni), interruttori di esclusione, orario dell'esecuzione programmata e sua pausa;
  - **Avvio**: all'accensione o a mano, e l'icona del pannello di controllo (`AMB-05`);
  - **Telegram**;
  - **Aspetto**: tema chiaro, scuro oppure come il sistema operativo, che è il valore predefinito.

  Le Impostazioni si possono aprire direttamente su una sezione, per esempio da un avviso della Home.
- `UI-14` **Segnali delle sezioni delle Impostazioni**: a destra del nome di una sezione compare un'icona quando la sezione richiede attenzione. Passandoci sopra si legge il motivo, e dentro la sezione è evidenziata la voce interessata. Ci sono due tipi di segnale:
  - **avvertimento** (triangolo), per problemi e dati mancanti:
    - Interessi: nessun interesse (`UI-11`);
    - Canali YouTube, Siti web, arXiv: nessuna fonte di nessun tipo (`UI-11`). Un tipo di fonte vuoto, se ce ne sono altri, non è un problema;
    - Canali YouTube: un canale non è più raggiungibile;
    - Siti web: un sito è in stato di errore ("accesso bloccato", "richiede JavaScript", "nessuna strategia funzionante") oppure un feed aggiunto a mano ha smesso di funzionare;
    - Modelli LLM: Claude Code non installato, non collegato a un account o con la quota esaurita; chiave API mancante o rifiutata; modello locale non raggiungibile;
    - Telegram: bot non collegato o token non più valido;
    - Avvio: la registrazione dell'avvio all'accensione è fallita o non è più valida;
  - **novità** (pallino), per cose da guardare o approvare:
    - Interessi: proposte di nuovi interessi da approvare;
    - Siti web: un profilo è stato rigenerato e le differenze sono da guardare (`WEB-25`), oppure un sito appena aggiunto o con il profilo appena rigenerato propone siti collegati non ancora attivati (`WEB-07`). Questi segnali durano fino alla raccolta successiva: dopo, i siti collegati restano attivabili dal profilo ma senza segnale;

  Se una sezione ha entrambi i tipi di segnale, si mostra l'avvertimento. Il segnale sparisce da solo quando la causa viene risolta.
- `UI-11` **Configurazione iniziale**: si apre la prima volta, finché non è stata completata, e la dashboard non si usa finché non è completa. Dopo, se un dato obbligatorio manca, la dashboard resta usabile e lo segnala sulla sezione delle Impostazioni (`UI-14`). I dati obbligatori sono:
  - almeno un interesse e almeno una fonte, di qualsiasi tipo: un canale YouTube, un sito o una categoria arXiv;
  - Claude Code installato e collegato a un account, se è usato in almeno un ruolo; la chiave dell'API di Claude, se è usata in almeno un ruolo.

  Il bot Telegram (`TG-01`) è l'ultimo passo, facoltativo: la configurazione si completa anche senza, e un bot mai collegato non dà segnali; lo danno un collegamento a metà (token senza chat, o chat senza token) e un token non più valido (decisione 70).
- `UI-12` **Aiuto**: si apre dall'icona in basso nella sidebar. È una pagina statica che spiega come usare l'intera applicazione:
  - fonti e profili dei siti;
  - interessi e proposte di nuovi interessi;
  - il cuore;
  - argomenti;
  - grafi;
  - stati;
  - avvio all'accensione;
  - comandi della CLI e di Telegram.
- `UI-13` **Pagina della notizia specifica**: ogni notizia ha una pagina sua, con un indirizzo proprio, che si apre da Notizie, Archivio e Timeline, anche in una nuova scheda del browser. Mostra per intero tutto ciò che l'elenco accorcia: titolo originale e traduzione, fonte, tipo, data, stato, riassunto completo, tutti gli interessi con il loro punteggio, argomento con il link alla pagina dell'argomento, cuore, i grafi in cui compare con il link a ciascuno, il bottone "Aggiungi a un grafo" (`GRA-07`) e la nota della notizia (`GRA-15`). Il testo integrale non viene salvato né mostrato: per leggerlo c'è un link ben visibile all'originale, che si apre in una nuova scheda. *(Aggiornato il 10 dicembre 2026.)*

### 8.1 Grafi

Aggiunta il 25 novembre 2026. Le decisioni e gli esempi disegnati sono in [grafi.md](grafi.md).

- `GRA-01` Un **grafo** collega a mano delle notizie scelte dall'utente. La sua radice porta il nome del grafo. Si possono creare più grafi. Una notizia può stare in più grafi, ma una sola volta in ciascuno. Il grafo è distinto dall'**argomento**: l'argomento lo assegna l'LLM e segue una storia nel tempo, il grafo lo costruisce l'utente.
- `GRA-02` Dentro un grafo ci sono **sezioni**, ognuna con un titolo e un colore che l'utente sceglie. Una sezione contiene notizie e altre sezioni. Ogni notizia o sezione ha al più una sezione che la contiene; senza, sta direttamente sotto la radice.
- `GRA-03` Un **collegamento** è una freccia da una notizia a un'altra dello stesso grafo, con un'etichetta breve facoltativa (es. "approfondisce", "smentisce"). Tra due notizie c'è al più un collegamento per verso. L'etichetta si mostra solo dove la freccia ha un tratto abbastanza lungo da contenerla; altrimenti resta nascosta (si legge nel riquadro della freccia). *(Aggiornato il 10 dicembre 2026.)*
- `GRA-04` Sezioni, appartenenze e collegamenti li decide solo l'utente: Gradiens non li propone e non li assegna (nessuna chiamata all'LLM).
- `GRA-05` Ogni grafo ha una **visualizzazione**, che si sceglie e si cambia in qualsiasi momento; i dati restano gli stessi:
  - **a riquadri**: la radice è il riquadro esterno con il nome del grafo, ogni sezione è un riquadro che contiene i suoi elementi. La disposizione automatica è compatta: in ogni riquadro gli elementi collegati da frecce stanno in colonne da sinistra a destra nel verso delle frecce, gli altri in una griglia sotto;
  - **a nodi**: radice e sezioni sono nodi con il loro titolo e colore, collegati ai loro elementi da frecce tratteggiate di appartenenza. La disposizione automatica è un albero a rientri: ogni sezione ha il suo contenuto sotto di sé, spostato a destra, prima le sottosezioni e poi le notizie, tutte in fila sulla stessa riga; la radice sta a sinistra, con una parte delle sezioni sopra e il resto sotto. Le notizie di una sezione hanno tutte la stessa grandezza, quella che serve al titolo più lungo. La freccia di appartenenza parte dal lato inferiore (dalla radice, anche da quello superiore) e arriva al lato sinistro con una sola curva; tra le notizie di una riga passa dall'una all'altra, tranne dove c'è già un collegamento. *(Aggiornato il 17 dicembre 2026.)*

  In entrambe le notizie sono riquadri con il titolo mostrato negli elenchi, e i collegamenti sono frecce continue con la loro etichetta.
- `GRA-06` **Disposizione**: all'inizio il grafo si dispone da solo. A ogni aggiunta si ricalcola la posizione dei soli nodi mai spostati; un nodo spostato a mano tiene la sua posizione. Nella visualizzazione a nodi una notizia nuova va in fondo alla riga della sua sezione, e i nodi mai spostati tengono il loro posto rispetto alla sezione che li contiene, quindi la seguono se è stata spostata; se il posto è occupato scendono finché trovano spazio libero. Lì si ridispone anche quando si toglie qualcosa o si cambia sezione a un nodo mai spostato. Il bottone "Riordina" ricalcola tutto, anche le posizioni manuali, i lati delle frecce e i tratti spostati (`GRA-12`), dopo una conferma. La disposizione automatica è sempre la stessa per gli stessi dati. Le posizioni si salvano separatamente per ciascuna visualizzazione. *(Aggiornato il 17 dicembre 2026.)*
- `GRA-12` **Frecce come in draw.io**: le frecce sono sempre ad angolo retto e corrono sulle linee della griglia (`GRA-13`), senza passare dentro i nodi. Partono e arrivano solo al centro di un lato di una notizia:
  - passando con il puntatore su una notizia (o selezionandola) compaiono quattro pallini al centro dei lati; una freccia nuova si trascina da un pallino e si rilascia su un lato di un'altra notizia (rilasciata sulla notizia, prende il lato più vicino);
  - i lati di una freccia restano fissi anche quando i nodi si spostano; si cambiano trascinando un'estremità della freccia selezionata su un altro lato, anche di un'altra notizia;
  - il percorso lo calcola Gradiens; con la freccia selezionata un tratto si trascina di lato, a scatti di griglia, e resta dove lo si mette. "Percorso automatico" lo ricalcola. I tratti attaccati ai nodi non si spostano.

  Lati e tratti si salvano separatamente per ciascuna visualizzazione; una freccia che non ha ancora i lati in una visualizzazione prende quelli che si guardano (o, se uno è già usato da un'altra freccia, quello sull'altro asse; nella vista a nodi, tra due notizie della stessa riga con altre in mezzo, i due lati inferiori), e da lì restano fissi. *(Riscritto il 10 dicembre 2026: sostituisce le pieghe a doppio clic e l'opzione degli angoli retti.)*
- `GRA-13` **Griglia**: lo sfondo del grafo è una griglia a quadretti e i nodi ci si agganciano sempre, anche dopo la disposizione automatica. Ogni nodo è largo e alto un numero pari di quadretti, così i bordi stanno sulle linee e il centro di ogni lato su un incrocio: le frecce corrono lungo i lati dei quadretti e non li attraversano. Tra due nodi resta sempre almeno un quadretto: un trascinamento che li farebbe toccare scivola lungo il bordo dell'altro nodo. Non ci sono altre modalità di aggancio. *(Riscritto il 10 dicembre 2026: sostituisce la scelta tra guide, griglia e libero.)*
- `GRA-07` Una notizia si aggiunge a un grafo in due modi:
  - dalla notizia, con "Aggiungi a un grafo" nella pagina della notizia (`UI-13`) e negli elenchi di Notizie, Archivio e pagina dell'argomento: si sceglie il grafo e, se si vuole, la sezione;
  - dal grafo, con una ricerca tra le notizie che esistono ancora (ultimi 7 giorni, archivio, notizie già in altri grafi). La notizia va nella sezione selezionata; se non è selezionata una sezione (niente, una notizia o più elementi) va nella radice. L'elenco dei risultati dice prima dove andrà. *(Aggiornato il 10 dicembre 2026.)*
- `GRA-08` Una notizia che sta in almeno un grafo non viene cancellata dopo 7 giorni, anche senza cuore (`ESE-09`). Il grafo non mette il cuore. Tolta dall'ultimo grafo, la notizia torna alla regola dei 7 giorni.
- `GRA-09` **Togliere** (solo dal PC, `AMB-02`; da fuori casa si crea, si aggiunge e si modifica):
  - eliminare un grafo chiede una conferma, che ricorda che le notizie senza cuore e in nessun altro grafo torneranno alla regola dei 7 giorni;
  - eliminare una sezione non elimina il suo contenuto: notizie e sottosezioni passano alla sezione che la conteneva, o sotto la radice;
  - togliere una notizia da un grafo toglie anche i suoi collegamenti in quel grafo;
  - si può togliere un singolo collegamento;
  - si possono togliere insieme più elementi selezionati (`GRA-14`), con una conferma che dice quanti sono; il contenuto non selezionato di una sezione eliminata passa alla prima sezione sopra che resta. *(Aggiunto il 10 dicembre 2026.)*
- `GRA-10` **Pagina Grafi**, nella sidebar tra Timeline e Archivio: elenco compatto dei grafi con nome, numero di notizie e di sezioni, visualizzazione e ultima modifica, prima quelli modificati più di recente. Il bottone "Nuovo grafo" chiede solo il nome.
- `GRA-11` **Pagina del grafo**, con un indirizzo proprio: il disegno occupa quasi tutta la pagina. In alto ci sono il nome (rinominabile), la scelta della visualizzazione, "Riordina", "Nuova sezione" e la ricerca per aggiungere notizie. Un clic su una notizia apre un riquadro laterale con titolo, fonte, data, link alla pagina della notizia e le azioni sul nodo (sezione, collegamenti, togli dal grafo); un clic su una sezione permette di cambiarne titolo, colore e sezione che la contiene.
- `GRA-14` **Vista e selezione**, come in draw.io: il tasto destro trascinato sposta la vista, ovunque sulla tela (sul telefono, un dito sullo spazio vuoto); la rotella ingrandisce. Il sinistro trascinato sullo spazio vuoto (nella vista a riquadri anche dentro il riquadro della radice) traccia un riquadro che seleziona i nodi e le frecce che ci stanno per intero. Un clic seleziona un elemento; Maiusc o Ctrl + clic lo aggiunge o lo toglie dalla selezione, e un riquadro tracciato con Maiusc o Ctrl aggiunge invece di sostituire. Trascinando uno degli elementi selezionati si spostano tutti, sulla griglia (`GRA-13`), e i tratti spostati a mano delle frecce fra nodi spostati li seguono. Ogni modifica si salva subito, senza un bottone "Salva". Con più elementi selezionati il riquadro laterale dice quanti sono e ha "Togli dal grafo" (`GRA-09`), che si ottiene anche con il tasto Canc. Esc toglie la selezione. *(Aggiunto il 10 dicembre 2026.)*
- `GRA-15` **Note della notizia**: ogni notizia ha una sola nota, scritta dall'utente, la stessa ovunque la si apra: nel riquadro laterale del grafo quando la notizia è selezionata (sotto il link alla notizia) e nella pagina della notizia (`UI-13`), anche se la notizia non è in nessun grafo. La nota è testo formattato con una barra di bottoni: grassetto, corsivo, barrato, titoletto, elenco puntato e numerato, citazione, link (solo indirizzi http/https, che si aprono in una nuova scheda) e "togli la formattazione"; valgono anche Ctrl+B e Ctrl+I. Incollando da altre pagine restano solo questi formati. Si salva da sola mentre si scrive, senza un bottone "Salva"; si può scrivere anche da fuori casa. La nota non cambia la conservazione: una notizia senza cuore e in nessun grafo si cancella dopo 7 giorni con la sua nota (`ESE-09`). *(Aggiunto il 10 dicembre 2026.)*

## 9. CLI

- `CLI-01` `gradiens avvia` fa partire dashboard, programmazione giornaliera e bot Telegram. Se l'avvio all'accensione è attivo (`AMB-04`), il PC esegue questo passo da solo.
- `CLI-02` `gradiens esegui` lancia un'esecuzione, ne mostra l'avanzamento e alla fine stampa le metriche. Rispetta `ESE-02`.
- `CLI-03` `gradiens stato` mostra l'esecuzione in corso o l'ultima conclusa, e la prossima esecuzione programmata oppure "programmazione in pausa".
- `CLI-04` `gradiens spegni` termina l'applicazione (vedi `ESE-12`).

## 10. Persistenza e sicurezza

- `PER-01` Sopravvivono al riavvio dell'applicazione e del PC:
  - configurazione, compresa la pausa della programmazione;
  - interessi e raffinamenti;
  - profili dei siti;
  - archivio;
  - notizie degli ultimi 7 giorni;
  - argomenti;
  - grafi, con sezioni, frecce e posizioni dei nodi;
  - registro delle notizie già viste;
  - storico delle esecuzioni.
- `PER-02` Tutto ciò che l'applicazione salva sta dentro la cartella della repository, in percorsi esclusi da git (`.gitignore`): configurazione, chiavi API e token (in `.env`), database, cache e log.
- `PER-03` L'applicazione non salva nulla fuori dalla cartella della repository. Le conseguenze sono due:
  - cancellando la cartella si cancella tutto ciò che riguarda l'app;
  - una copia scaricata da GitHub su un altro dispositivo parte senza configurazione e va configurata da capo.

  Le eccezioni sono due, entrambe create solo su richiesta dell'utente e tolte con lo stesso interruttore: la registrazione dell'avvio all'accensione nel sistema operativo (`AMB-04`) e le icone del pannello di controllo sul desktop e nel menu (`AMB-05`). Claude Code, quando è usato come provider, tiene il login e i propri file nella sua cartella utente (`~/.claude`): sono file di Claude Code, non di Gradiens, e Gradiens non vi fa salvare conversazioni (`LLM-05`).
- `PER-04` Chiavi API e token non finiscono mai in file versionati, nel codice o nei log.

## 11. Fuori dalla prima versione

- Browser headless (Playwright): si potrà aggiungere come nuovo modulo di strategia (`WEB-13`).
- Configurazione di ChatGPT e di Gemini (`LLM-04`).
- Tetto di spesa LLM.
- Digest testuale in homepage.
- Lettura delle notizie da CLI.
- Ordinamenti diversi da pertinenza e data.

## 12. Criteri di accettazione

- `ACC-01` Per ciascuno dei 13 siti di esempio del prompt originale, l'applicazione deve fare una di queste due cose:
  - trovare gli articoli degli ultimi 7 giorni, anche quelli che non compaiono nella pagina indicata, oppure dare l'esito "nessun articolo nuovo" quando il sito non ha pubblicato nulla;
  - segnalare con uno stato chiaro perché non ci riesce e cosa può fare l'utente.
- `ACC-02` Un'esecuzione completa su tutte le fonti produce:
  - le notizie mostrate, con riassunto in italiano e punteggi;
  - il resoconto con tutte le metriche di `ESE-11`;
  - il messaggio Telegram di `TG-03`.
- `ACC-03` Se si avvia una seconda esecuzione mentre la prima è in corso, la richiesta viene rifiutata da tutti e quattro i canali di avvio (`ESE-02`).
- `ACC-04` Dopo un riavvio, i dati elencati in `PER-01` sono ancora presenti e invariati.
- `ACC-05` Una notizia non archiviata più vecchia di 7 giorni viene cancellata alla pulizia successiva. Una notizia archiviata o in un grafo non viene mai cancellata.
- `ACC-06` *Tolto il 10 dic 2026 con il raffinamento (decisione 74).*
- `ACC-07` Un messaggio al bot da una chat diversa da quella configurata non produce nessun effetto.
- `ACC-08` Nessuna chiave o token compare nei file tracciati da git.
- `ACC-09` Con l'avvio all'accensione attivo, sia su Windows sia su Linux, si accende il PC senza accedere al sistema e si manda `/aggiorna` al bot: l'esecuzione parte e il messaggio di fine esecuzione arriva.
- `ACC-10` Dopo una configurazione completa e un'esecuzione, si verificano tre cose:
  - nessun file dell'app è stato scritto fuori dalla cartella della repository, salvo la registrazione di `AMB-04`, le icone del pannello di `AMB-05` e i file propri di Claude Code;
  - `git status` non mostra file di configurazione o di dati;
  - un clone nuovo della repository si apre sulla configurazione iniziale.
- `ACC-11` Con la finestra di raccolta impostata a N giorni, l'esecuzione non raccoglie notizie pubblicate prima di N giorni fa.
- `ACC-12` Premendo ❤️ su una notizia del messaggio Telegram, la notizia compare con il cuore nell'Archivio della dashboard. Premendolo di nuovo, il cuore viene tolto.
- `ACC-13` Dopo `/pausa`, all'orario programmato non parte nessuna esecuzione, anche dopo un riavvio, mentre `/aggiorna` funziona. Dopo `/riprendi` l'esecuzione programmata riparte.
- `ACC-14` Su un campione di 10 notizie di tipi diversi, confrontando il riassunto con l'originale: il riassunto non contiene affermazioni assenti nell'originale e ne copre i punti principali (verifica manuale).
- `ACC-15` Con Claude Code come provider, un'esecuzione completa non richiede nessuna chiave API e nel resoconto mostra i token senza costo. Se Claude Code non è collegato a un account, l'esecuzione non parte e la sezione Modelli LLM mostra l'avvertimento.
- `ACC-16` Una notizia senza cuore aggiunta a un grafo è ancora presente dopo la pulizia, anche se ha più di 7 giorni. Tolta dall'unico grafo in cui stava, viene cancellata alla pulizia successiva.
- `ACC-17` Lo stesso grafo, passando da una visualizzazione all'altra, mostra le stesse sezioni, appartenenze e frecce. Un nodo spostato a mano resta al suo posto dopo un riavvio e dopo l'aggiunta di altre notizie; "Riordina", dopo la conferma, lo riposiziona.
- `ACC-18` Da fuori casa si crea un grafo e vi si aggiunge una notizia; togliere la notizia, una freccia, una sezione o il grafo viene rifiutato.
