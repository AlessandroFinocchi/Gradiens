// Gradiens – parti comuni delle preview dei grafi (fase 3, 25 nov 2026). Usano lo stile della dashboard di oggi
// (src/gradiens/dashboard/static/stile.css) e la sua sidebar, non le preview del 2-6 nov. Dati finti.

const ICONE = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  timeline: '<path d="M12 3v18"/><circle cx="12" cy="7" r="2"/><circle cx="12" cy="17" r="2"/><path d="M14 7h6M4 17h6"/>',
  archivio: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  grafi: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="9" r="2.5"/><circle cx="9" cy="18" r="2.5"/><path d="M8.4 6.6l7.2 1.8M6.7 8.4l1.6 7.2M16.4 10.9l-5.7 5.4"/>',
  aiuto: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.6"/><path d="M12 17h.01"/>',
  ingranaggio: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  cuore: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>',
  esterno: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  sito: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  arxiv: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8 13h8M8 17h6"/>',
  youtube: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9.5 4.5 2.5-4.5 2.5z"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
  indietro: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  chiudi: '<path d="M6 6l12 12M18 6 6 18"/>',
  cestino: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  aggiungi: '<path d="M12 5v14M5 12h14"/>',
  matita: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  argomento: '<path d="M5 4v10a4 4 0 0 0 4 4h10M15 14l4 4-4 4"/>',
  riordina: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.7M20 4v4.7h-4.7M20 12a8 8 0 0 1-13.7 5.6L4 15.3M4 20v-4.7h4.7"/>',
  freccia: '<path d="M5 19 19 5M10 5h9v9"/>',
  sezione: '<rect x="3" y="4" width="18" height="16" rx="3" stroke-dasharray="3 2.5"/><path d="M7 9h6"/>',
  angolo: '<path d="M4 6h8v12h8"/><circle cx="4" cy="6" r="1.5"/><path d="m17 15 3 3-3 3"/>',
  cerca: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
};
const ic = (nome) => `<svg class="icona" viewBox="0 0 24 24" aria-hidden="true">${ICONE[nome]}</svg>`;

// Sidebar come in base.html, con Grafi tra Timeline e Archivio (GRA-10).
function sidebar(attiva) {
  const voce = (id, nome, href, icona = id) =>
    `<a class="voce" href="${href}"${id === attiva ? ' aria-current="page"' : ""}>${ic(icona)}<span>${nome}</span></a>`;
  return `<nav class="sidebar" aria-label="Pagine">
    <button class="marchio" type="button"><span class="segno">∇</span><span>Gradiens</span></button>
    ${voce("home", "Home", "#")}
    <div class="titolo-sezione"><span>Notizie</span></div>
    ${voce("siti", "Siti web", "#", "sito")}${voce("youtube", "YouTube", "#")}${voce("arxiv", "ArXiv", "#")}
    <hr class="divisore-sidebar">
    ${voce("timeline", "Timeline", "#")}${voce("grafi", "Grafi", "grafi.html")}${voce("archivio", "Archivio", "#")}
    <div class="basso">${voce("aiuto", "Aiuto", "#")}${voce("impostazioni", "Impostazioni", "#", "ingranaggio")}</div>
  </nav>`;
}

// Notizie finte: quelle del grafo di esempio e qualcuna in più da cercare e aggiungere.
const TIPI = { sito: ["sito", "Sito web"], arxiv: ["arxiv", "Paper arXiv"], video: ["video", "Video YT"] };
const NOTIZIE = [
  { id: "n1", titolo: "Prompt injection nascosta nelle pagine web dirotta gli agenti del browser", tipo: "sito", fonte: "redhotcyber.com", data: "20 nov" },
  { id: "n2", titolo: "Jailbreak a più turni: come gli attacchi graduali aggirano i filtri", tipo: "arxiv", fonte: "cs.CR", data: "18 nov" },
  { id: "n3", titolo: "Un filtro sulle chiamate agli strumenti blocca l'80% delle iniezioni", tipo: "arxiv", fonte: "cs.CL", data: "21 nov" },
  { id: "n4", titolo: "Sandbox per agenti: isolare file system e rete", tipo: "video", fonte: "Lab di Sicurezza", data: "22 nov" },
  { id: "n5", titolo: "Furto di dati da un assistente di posta tramite un'email preparata", tipo: "sito", fonte: "ilsoftware.it", data: "15 nov", vecchia: true },
  { id: "n6", titolo: "Valutare la robustezza degli agenti: un benchmark con 2.000 attacchi", tipo: "arxiv", fonte: "cs.AI", data: "23 nov" },
  { id: "n7", titolo: "ACN pubblica le linee guida per l'uso sicuro degli LLM nella PA", tipo: "sito", fonte: "acn.gov.it", data: "24 nov" },
  { id: "n8", titolo: "Agenti che scrivono codice: dove sbagliano davvero", tipo: "video", fonte: "AI Explained Italia", data: "19 nov" },
  { id: "n9", titolo: "Ransomware alla ASL: ripristinati i sistemi dopo dieci giorni", tipo: "sito", fonte: "redhotcyber.com", data: "24 nov" },
];
const notizia = (id) => NOTIZIE.find((n) => n.id === id);

// Colori delle sezioni: toni medi leggibili sia nel tema chiaro sia nello scuro.
const COLORI = ["#C0613D", "#2F8A74", "#6A63C4", "#B7791F", "#3D7BBF", "#A2507F"];

// Grafo di esempio (GRA-01..03). Le posizioni sono per visualizzazione; "fissa" = spostata a mano (GRA-06).
const GRAFO_ESEMPIO = {
  nome: "Sicurezza degli agenti LLM",
  visualizzazione: "riquadri",
  sezioni: [
    { id: "s1", titolo: "Attacchi", colore: COLORI[0], genitore: null },
    { id: "s2", titolo: "Difese", colore: COLORI[1], genitore: null },
    { id: "s3", titolo: "Iniezioni", colore: COLORI[3], genitore: "s1" },
  ],
  notizie: [
    { id: "n1", sezione: "s3" }, { id: "n5", sezione: "s3" }, { id: "n2", sezione: "s1" },
    { id: "n3", sezione: "s2" }, { id: "n4", sezione: "s2" }, { id: "n6", sezione: null },
  ],
  collegamenti: [
    { id: "c1", da: "n1", a: "n2", etichetta: "" },
    { id: "c2", da: "n1", a: "n3", etichetta: "risposta" },
    { id: "c3", da: "n3", a: "n4", etichetta: "approfondisce" },
    { id: "c4", da: "n5", a: "n1", etichetta: "stessa tecnica" },
    { id: "c5", da: "n6", a: "n3", etichetta: "misura" },
  ],
  posizioni: { riquadri: {}, nodi: {} },
};

// Elenco della pagina Grafi (GRA-10).
const GRAFI = [
  { nome: "Sicurezza degli agenti LLM", notizie: 6, sezioni: 3, visualizzazione: "a riquadri", modificato: "oggi alle 10:42" },
  { nome: "Riabilitazione del ginocchio", notizie: 9, sezioni: 4, visualizzazione: "a nodi", modificato: "22 nov" },
  { nome: "Ransomware nella sanità", notizie: 4, sezioni: 0, visualizzazione: "a riquadri", modificato: "18 nov" },
];

// Note della notizia (GRA-15): una sola nota per notizia, la stessa nel grafo e nella pagina della notizia.
// Testo formattato salvato come HTML ridotto ai soli tag ammessi; nella preview resta nel browser (localStorage),
// nella fase 4 il server la ripulisce di nuovo prima di salvarla.
ICONE.grassetto = '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>';
ICONE.corsivo = '<path d="M14 5h-4M14 19h-4M14 5l-4 14"/>';
ICONE.barrato = '<path d="M5 12h14M16 7a4 3 0 0 0-8 0c0 3 8 2 8 6a4 3 0 0 1-8 1"/>';
ICONE.titoletto = '<path d="M6 5v14M14 5v14M6 12h8M18 19v-6l-2 1"/>';
ICONE.puntato = '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>';
ICONE.numerato = '<path d="M10 6h10M10 12h10M10 18h10M4 5l1-1v4M3.5 14.5a1.2 1.2 0 1 1 2 1L3.5 18h2.5"/>';
ICONE.citazione = '<path d="M6 7h4v4c0 3-1.5 5-4 6M14 7h4v4c0 3-1.5 5-4 6"/>';
ICONE.link = '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>';
ICONE.pulisci = '<path d="M5 6h11M10 6l-3 13M15 15l5 5M20 15l-5 5"/>';

const CHIAVE_NOTE = "gradiens-preview-note";
function note() { try { return JSON.parse(localStorage.getItem(CHIAVE_NOTE)) || {}; } catch { return {}; } }
const leggiNota = (id) => note()[id] || "";
function scriviNota(id, html) {
  const tutte = note();
  if (html) tutte[id] = html; else delete tutte[id];
  try { localStorage.setItem(CHIAVE_NOTE, JSON.stringify(tutte)); } catch { /* niente archivio del browser */ }
}

// Tiene solo i tag della barra (e i loro equivalenti), senza attributi tranne href http/https nei link.
const TAG_NOTE = { P: "p", DIV: "p", BR: "br", B: "strong", STRONG: "strong", I: "em", EM: "em", S: "s", STRIKE: "s", DEL: "s",
  H1: "h3", H2: "h3", H3: "h3", H4: "h3", UL: "ul", OL: "ol", LI: "li", BLOCKQUOTE: "blockquote", A: "a" };
function pulisciNota(html) {
  const sorgente = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body;
  const copia = (da, a) => {
    for (const n of da.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) { a.append(n.textContent); continue; }
      if (n.nodeType !== Node.ELEMENT_NODE || ["SCRIPT", "STYLE", "TEMPLATE"].includes(n.tagName)) continue;
      const tag = TAG_NOTE[n.tagName];
      if (!tag) { copia(n, a); continue; }  // tag non ammesso: resta solo il contenuto
      const el = document.createElement(tag);
      if (tag === "a") {
        const href = n.getAttribute("href") || "";
        if (!/^https?:\/\//i.test(href)) { copia(n, a); continue; }
        el.href = href; el.target = "_blank"; el.rel = "noopener noreferrer";
      }
      copia(n, el);
      a.append(el);
    }
  };
  const fuori = document.createElement("div");
  copia(sorgente, fuori);
  return fuori.textContent.trim() || fuori.querySelector("li") ? fuori.innerHTML : "";
}

// Editor: una barra di bottoni sopra un campo modificabile. Ogni modifica si salva da sola dopo un attimo.
function editorNote(contenitore, idNotizia) {
  const BOTTONI = [
    ["bold", "grassetto", "Grassetto (Ctrl+B)"], ["italic", "corsivo", "Corsivo (Ctrl+I)"], ["strikeThrough", "barrato", "Barrato"],
    ["titoletto", "titoletto", "Titoletto"], ["insertUnorderedList", "puntato", "Elenco puntato"], ["insertOrderedList", "numerato", "Elenco numerato"],
    ["citazione", "citazione", "Citazione"], ["link", "link", "Link"], ["pulisci", "pulisci", "Togli la formattazione"],
  ];
  contenitore.innerHTML = `<div class="note">
    <div class="note-barra" role="toolbar" aria-label="Formattazione della nota">${BOTTONI.map(([cmd, icona, nome]) =>
      `<button type="button" class="bottone-icona" data-cmd="${cmd}" title="${nome}" aria-label="${nome}" aria-pressed="false">${ic(icona)}</button>`).join("")}</div>
    <div class="note-testo" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Note" data-vuoto="Scrivi una nota: idee, collegamenti, cosa verificare…"></div>
    <div class="note-stato" aria-live="polite"></div>
  </div>`;
  const testo = contenitore.querySelector(".note-testo"), stato = contenitore.querySelector(".note-stato");
  testo.innerHTML = leggiNota(idNotizia);
  let attesa = 0;
  const salvaPoi = () => {
    stato.textContent = "";
    clearTimeout(attesa);
    attesa = setTimeout(() => { scriviNota(idNotizia, pulisciNota(testo.innerHTML)); stato.textContent = "Salvata"; }, 400);
  };
  const blocco = (tag) => document.queryCommandValue("formatBlock").toLowerCase() === tag;
  const aggiornaBarra = () => {
    for (const b of contenitore.querySelectorAll("[data-cmd]")) {
      const cmd = b.dataset.cmd;
      const attivo = cmd === "titoletto" ? blocco("h3") : cmd === "citazione" ? blocco("blockquote") : ["link", "pulisci"].includes(cmd) ? false : document.queryCommandState(cmd);
      b.setAttribute("aria-pressed", attivo);
    }
  };
  document.execCommand("defaultParagraphSeparator", false, "p");
  contenitore.querySelector(".note-barra").addEventListener("mousedown", (e) => e.preventDefault());  // la selezione resta nel testo
  contenitore.querySelector(".note-barra").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cmd]"); if (!b) return;
    testo.focus();
    const cmd = b.dataset.cmd;
    if (cmd === "titoletto") document.execCommand("formatBlock", false, blocco("h3") ? "p" : "h3");
    else if (cmd === "citazione") document.execCommand("formatBlock", false, blocco("blockquote") ? "p" : "blockquote");
    else if (cmd === "link") {
      const href = prompt("Indirizzo del link (https://…)", "https://");
      if (href && /^https?:\/\/\S+$/i.test(href)) document.execCommand("createLink", false, href);
    } else if (cmd === "pulisci") { document.execCommand("removeFormat"); document.execCommand("unlink"); document.execCommand("formatBlock", false, "p"); }
    else document.execCommand(cmd);
    aggiornaBarra(); salvaPoi();
  });
  // Incollando da altre pagine restano solo i formati ammessi.
  testo.addEventListener("paste", (e) => {
    e.preventDefault();
    const html = e.clipboardData.getData("text/html"), puro = e.clipboardData.getData("text/plain");
    if (html) document.execCommand("insertHTML", false, pulisciNota(html));
    else document.execCommand("insertText", false, puro);
  });
  // Un clic su un link nella nota lo apre (con Ctrl o Cmd, come negli editor), senza perdere la scrittura.
  testo.addEventListener("click", (e) => { const a = e.target.closest("a"); if (a && (e.ctrlKey || e.metaKey)) window.open(a.href, "_blank", "noopener"); });
  testo.addEventListener("input", salvaPoi);
  testo.addEventListener("keyup", aggiornaBarra);
  testo.addEventListener("mouseup", aggiornaBarra);
  testo.addEventListener("blur", () => { if (attesa) { clearTimeout(attesa); scriviNota(idNotizia, pulisciNota(testo.innerHTML)); } });
}
