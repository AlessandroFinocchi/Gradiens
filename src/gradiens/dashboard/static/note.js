// Note delle notizie (GRA-15): barra di formattazione sopra un campo modificabile, salvataggio mentre si scrive.
// Il server ripulisce di nuovo la nota con la stessa lista di tag (`dati/grafi.py`, TAG_NOTA).

const TAG_NOTA = {
  P: "p", DIV: "p", BR: "br", B: "strong", STRONG: "strong", I: "em", EM: "em", S: "s", STRIKE: "s", DEL: "s",
  H1: "h3", H2: "h3", H3: "h3", H4: "h3", UL: "ul", OL: "ol", LI: "li", BLOCKQUOTE: "blockquote", A: "a",
};

// Per l'HTML incollato: tiene solo i tag ammessi, senza attributi tranne href http/https nei link.
function pulisciNota(html) {
  const sorgente = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body;
  const copia = (da, a) => {
    for (const n of da.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) { a.append(n.textContent); continue; }
      if (n.nodeType !== Node.ELEMENT_NODE || ["SCRIPT", "STYLE", "TEMPLATE"].includes(n.tagName)) continue;
      const tag = TAG_NOTA[n.tagName];
      const href = n.getAttribute("href") || "";
      if (!tag || (tag === "a" && !/^https?:\/\//i.test(href))) { copia(n, a); continue; }
      const el = document.createElement(tag);
      if (tag === "a") Object.assign(el, { href, target: "_blank", rel: "noopener noreferrer" });
      copia(n, el);
      a.append(el);
    }
  };
  const fuori = document.createElement("div");
  copia(sorgente, fuori);
  return fuori.innerHTML;
}

function editorNota(box) {
  const testo = box.querySelector(".note-testo"), stato = box.querySelector(".note-stato");
  const indirizzo = `/notizie/${box.dataset.notizia}/nota`;
  let attesa = 0;
  const salva = async () => {
    clearTimeout(attesa);
    attesa = 0;
    try {
      const risposta = await fetch(indirizzo, {
        method: "POST",
        keepalive: true,  // finisce anche se si chiude la pagina subito dopo
        headers: { "HX-Request": "true" },  // la difesa CSRF del server accetta solo richieste con questa intestazione
        body: new URLSearchParams({ testo: testo.innerHTML }),
      });
      stato.textContent = risposta.ok ? "Salvata" : `Non salvata: ${(await risposta.json()).detail || risposta.status}`;
    } catch {
      stato.textContent = "Non salvata: Gradiens non risponde";
    }
  };
  const salvaPoi = () => { stato.textContent = ""; clearTimeout(attesa); attesa = setTimeout(salva, 600); };
  const blocco = (tag) => document.queryCommandValue("formatBlock").toLowerCase() === tag;
  const aggiornaBarra = () => {
    for (const b of box.querySelectorAll("[data-comando]")) {
      const c = b.dataset.comando;
      const attivo = c === "titoletto" ? blocco("h3") : c === "citazione" ? blocco("blockquote")
        : ["link", "pulisci"].includes(c) ? false : document.queryCommandState(c);
      b.setAttribute("aria-pressed", attivo);
    }
  };
  const barra = box.querySelector(".note-barra");
  barra.addEventListener("mousedown", (e) => e.preventDefault());  // la selezione resta nel testo
  barra.addEventListener("click", (e) => {
    const b = e.target.closest("[data-comando]");
    if (!b) return;
    testo.focus();
    document.execCommand("defaultParagraphSeparator", false, "p");
    const c = b.dataset.comando;
    if (c === "titoletto") document.execCommand("formatBlock", false, blocco("h3") ? "p" : "h3");
    else if (c === "citazione") document.execCommand("formatBlock", false, blocco("blockquote") ? "p" : "blockquote");
    else if (c === "link") {
      const href = prompt("Indirizzo del link (https://…)", "https://");
      if (href && /^https?:\/\/\S+$/i.test(href)) document.execCommand("createLink", false, href);
    } else if (c === "pulisci") {
      document.execCommand("removeFormat");
      document.execCommand("unlink");
      document.execCommand("formatBlock", false, "p");
    } else document.execCommand(c);
    aggiornaBarra();
    salvaPoi();
  });
  testo.addEventListener("focus", () => document.execCommand("defaultParagraphSeparator", false, "p"));
  testo.addEventListener("paste", (e) => {
    e.preventDefault();
    const html = e.clipboardData.getData("text/html");
    if (html) document.execCommand("insertHTML", false, pulisciNota(html));
    else document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
  });
  // Ctrl o Cmd + clic su un link lo apre, come negli editor; il clic semplice serve a scrivere.
  testo.addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (a && (e.ctrlKey || e.metaKey)) window.open(a.href, "_blank", "noopener");
  });
  testo.addEventListener("keydown", (e) => { if (e.key === "Escape") testo.blur(); });
  testo.addEventListener("input", salvaPoi);
  testo.addEventListener("keyup", aggiornaBarra);
  testo.addEventListener("mouseup", aggiornaBarra);
  testo.addEventListener("blur", () => { if (attesa) salva(); });
  addEventListener("pagehide", () => { if (attesa) salva(); });  // una nota non ancora mandata parte comunque
}

document.addEventListener("DOMContentLoaded", () => document.querySelectorAll(".note[data-notizia]").forEach(editorNota));
