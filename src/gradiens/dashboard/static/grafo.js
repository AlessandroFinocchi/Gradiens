// Pagina del grafo (GRA-03, GRA-05, GRA-06, GRA-07, GRA-09, GRA-11..14, ADR 0014): nodi disegnati da Cytoscape,
// frecce, griglia, disposizioni e gesti scritti qui. Ricavato dalla preview approvata il 10 dic 2026 (mockup/grafo.html).
/* ---------- Griglia (GRA-13) ---------- */
// I nodi sono larghi e alti un numero pari di quadrati e il loro centro cade su un incrocio della griglia: così i
// bordi stanno sulle linee e il centro di ogni lato, da cui partono le frecce, è un incrocio.
const CELLA = 20;
const snap = (v) => Math.round(v / CELLA) * CELLA;
const suPari = (v) => Math.ceil(v / (2 * CELLA)) * 2 * CELLA;
const COLONNE = 4 * CELLA, RIGHE = 2 * CELLA;  // distanze dell'albero nella vista a nodi

/* ---------- Stato: il grafo viene dal server, ogni modifica torna al server (ADR 0014) ---------- */
const DATI = JSON.parse(document.getElementById("dati-grafo").textContent);
const COLORI = DATI.colori;
const fuoriCasa = DATI.fuori_casa;  // da fuori casa si aggiunge e si modifica; togliere si fa solo dal PC (GRA-09)
let G = null, INFO = {};
let selezione = null;          // { tipo: "notizia" | "sezione" | "radice" | "collegamento" | "multipla", id }

// Struttura dal server (sezioni, notizie, frecce). La disposizione resta quella della pagina, che l'ha già mandata:
// quella del server serve solo all'apertura. Si tolgono le voci di nodi e frecce che non ci sono più, perché il
// database può ridare lo stesso id a una sezione o a una freccia nuova.
function applica(stato) {
  const { disposizione, info, ...struttura } = stato;
  const dalServer = (parte) => ({ riquadri: disposizione.riquadri[parte], nodi: disposizione.nodi[parte] });
  G = { ...struttura, posizioni: G?.posizioni ?? dalServer("posizioni"), lati: G?.lati ?? dalServer("lati"), tratti: G?.tratti ?? dalServer("tratti") };
  INFO = info;
  const nodi = new Set(["radice", ...G.sezioni.map((s) => s.id), ...G.notizie.map((n) => n.id)]);
  const frecce = new Set(G.collegamenti.map((c) => c.id));
  for (const vista of ["riquadri", "nodi"]) {
    for (const [parte, esiste] of [["posizioni", nodi], ["lati", frecce], ["tratti", frecce]])
      for (const k of Object.keys(G[parte][vista])) if (!esiste.has(k)) delete G[parte][vista][k];
  }
}
applica(DATI.stato);
const numero = (id) => Number(id.slice(1));  // "n12" -> 12: gli id del database

async function manda(percorso, corpo, { keepalive = false } = {}) {
  const json = !(corpo instanceof URLSearchParams);
  let risposta;
  try {
    risposta = await fetch(`/grafi/${G.id}/${percorso}`, {
      method: "POST",
      keepalive,
      // HX-Request: la difesa CSRF del server accetta solo richieste con questa intestazione.
      headers: json ? { "HX-Request": "true", "Content-Type": "application/json" } : { "HX-Request": "true" },
      body: json ? JSON.stringify(corpo) : corpo,
    });
  } catch (errore) {
    if (!keepalive) alert("Gradiens non risponde: la modifica non è salvata.");  // keepalive: la pagina si sta chiudendo
    throw errore;
  }
  if (!risposta.ok) {
    const motivo = await risposta.json().then((j) => (typeof j.detail === "string" ? j.detail : "")).catch(() => "");
    alert(motivo || "Gradiens non ha salvato la modifica: la pagina si ricarica.");
    location.reload();
    throw new Error(motivo);
  }
  return risposta.status === 204 ? null : risposta.json();
}
// Modifica della struttura: il server risponde con il grafo aggiornato.
async function modifica(percorso, corpo) { applica(await manda(percorso, corpo)); }

// Posizioni, lati e tratti di entrambe le visualizzazioni, mandati poco dopo l'ultimo spostamento.
let attesaSalva = 0;
function salva() { clearTimeout(attesaSalva); attesaSalva = setTimeout(() => mandaDisposizione(), 400); }
function mandaDisposizione(keepalive = false) {
  clearTimeout(attesaSalva);
  attesaSalva = 0;
  const vista = (v) => ({ posizioni: G.posizioni[v], lati: G.lati[v], tratti: G.tratti[v] });
  return manda("disposizione", { riquadri: vista("riquadri"), nodi: vista("nodi") }, { keepalive });
}
// keepalive (la richiesta finisce anche a pagina chiusa) ha un tetto di 64 KB, quindi solo qui.
addEventListener("pagehide", () => { if (attesaSalva) mandaDisposizione(true); });
const ic = (nome) => document.getElementById(`icona-${nome}`)?.innerHTML ?? "";
const notizia = (id) => INFO[id];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const sezione = (id) => G.sezioni.find((s) => s.id === id);
const nomeSezione = (id) => (id ? sezione(id).titolo : "radice");
const posizioni = () => G.posizioni[G.visualizzazione];
const lati = () => G.lati[G.visualizzazione];
const tratti = () => G.tratti[G.visualizzazione];
// Sezioni dentro una sezione, a ogni profondità: non possono diventarne il contenitore.
function discendenti(id) {
  const figli = G.sezioni.filter((s) => s.genitore === id).map((s) => s.id);
  return figli.flatMap((f) => [f, ...discendenti(f)]);
}
const profondita = (s) => (s.genitore ? 1 + profondita(sezione(s.genitore)) : 0);
function sezioniInOrdine(genitore = null) {
  return G.sezioni.filter((s) => s.genitore === genitore).flatMap((s) => [s, ...sezioniInOrdine(s.id)]);
}

/* ---------- Nodi con Cytoscape (ADR 0014) ---------- */
const v = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
const TITOLI = '"Iowan Old Style", "Palatino Linotype", Georgia, serif';
const SANS = 'system-ui, "Segoe UI", sans-serif';

function elementi() {
  const vista = G.visualizzazione, pos = posizioni(), els = [];
  const nodo = (data, genitore) => {
    const el = { data };
    if (vista === "riquadri" && genitore) el.data.parent = genitore;
    if (pos[data.id]) el.position = { x: pos[data.id].x, y: pos[data.id].y };
    els.push(el);
    return el;
  };
  const radice = nodo({ id: "radice", label: G.nome, tipo: "radice", w: suPari(G.nome.length * 8.6 + 40), h: 2 * CELLA }, null);
  if (vista === "riquadri") radice.grabbable = false;
  for (const s of G.sezioni) nodo({ id: s.id, label: s.titolo, tipo: "sezione", colore: s.colore, w: suPari(s.titolo.length * 8 + 36), h: 2 * CELLA }, s.genitore || "radice");
  for (const n of G.notizie) {
    const t = notizia(n.id).titolo;
    nodo({ id: n.id, label: t, tipo: "notizia", w: 10 * CELLA, h: suPari(Math.ceil(t.length / 23) * 17 + 22) }, n.sezione || "radice");
  }
  return els;  // le frecce le disegna lo strato SVG
}

function stile() {
  const c = { pannello: v("--pannello"), testo: v("--testo"), bordo: v("--bordo"), accento: v("--accento"), accentoTesto: v("--accento-testo"), su: v("--su-accento") };
  return [
    { selector: "node", style: { label: "data(label)", color: c.testo, "font-family": SANS, "font-size": 13, "text-wrap": "wrap", "text-valign": "center", "text-halign": "center", "overlay-opacity": 0, "compound-sizing-wrt-labels": "exclude" } },
    { selector: 'node[tipo="notizia"]', style: { shape: "round-rectangle", width: "data(w)", height: "data(h)", "background-color": c.pannello, "border-width": 1, "border-color": c.bordo, "font-family": TITOLI, "font-weight": 600, "text-max-width": 176 } },
    // Radice e sezioni come riquadri (nodi composti): titolo sopra il bordo, margine di due quadrati.
    { selector: 'node[tipo="radice"]:parent', style: { shape: "round-rectangle", "background-color": c.accento, "background-opacity": 0.035, "border-width": 1.5, "border-color": c.accento, "border-style": "dashed", "text-valign": "top", "font-family": TITOLI, "font-size": 18, "font-weight": 600, padding: 2 * CELLA, "text-margin-y": -6 } },
    { selector: 'node[tipo="sezione"]:parent', style: { shape: "round-rectangle", "background-color": "data(colore)", "background-opacity": 0.1, "border-width": 1.5, "border-color": "data(colore)", "text-valign": "top", color: "data(colore)", "font-weight": 700, padding: 2 * CELLA, "text-margin-y": -4 } },
    // Radice e sezioni come nodi (o riquadri ancora vuoti).
    { selector: 'node[tipo="radice"]:childless', style: { shape: "round-rectangle", width: "data(w)", height: "data(h)", "background-color": c.accento, "border-width": 0, color: c.su, "font-family": TITOLI, "font-size": 16, "font-weight": 600, "text-max-width": 300 } },
    { selector: 'node[tipo="sezione"]:childless', style: { shape: "round-rectangle", width: "data(w)", height: "data(h)", "background-color": "data(colore)", "background-opacity": 0.18, "border-width": 1.5, "border-color": "data(colore)", "font-weight": 700 } },
    { selector: "node.scelto", style: { "border-width": 2.5, "border-color": c.accentoTesto } },
  ];
}

const telaBox = document.getElementById("tela-box"), tela = document.getElementById("tela");
const mondo = document.getElementById("mondo");
// La vista si sposta col tasto destro e la selezione la gestisce la pagina (classe "scelto"), quindi Cytoscape non
// sposta la vista col sinistro e non seleziona da solo.
const cy = cytoscape({ container: tela, minZoom: 0.2, maxZoom: 2.5, wheelSensitivity: 0.3, boxSelectionEnabled: false, userPanningEnabled: false, autounselectify: true });

function disegna({ adatta = false } = {}) {
  const vista = { zoom: cy.zoom(), pan: cy.pan() };
  cy.elements().remove();
  cy.add(elementi());
  cy.style(stile());
  for (const id of nodiScelti()) cy.getElementById(id).addClass("scelto");
  const mancano = nodiDelGrafo().filter((n) => !posizioni()[n.id()]);
  if (mancano.length) disponi();
  else if (adatta) cy.fit(undefined, 40); else cy.viewport(vista);
  aggiornaTestata();
  ridisegna();
}
const nodiDelGrafo = () => cy.nodes(":childless");
const dim = (id) => { const n = cy.getElementById(id); return { w: n.data("w"), h: n.data("h") }; };

/* ---------- Disposizione (GRA-06) ---------- */
// Si ricalcolano solo i nodi mai spostati; "Riordina" (tutto = true) ricalcola anche gli altri, i lati delle frecce
// e i tratti spostati a mano.
function disponi({ tutto = false } = {}) {
  const pos = posizioni();
  if (tutto) {
    for (const k of Object.keys(pos)) delete pos[k];
    G.lati[G.visualizzazione] = {}; G.tratti[G.visualizzazione] = {};
  }
  if (G.visualizzazione === "nodi") { disponiAlbero(); return; }
  // Vista a riquadri: i nodi spostati a mano restano dove sono, gli altri prendono il posto della disposizione
  // compatta e, se lì c'è già un nodo, scendono di due quadrati alla volta.
  const ideale = riquadri(), foglie = nodiDelGrafo(), messi = [];
  for (const n of [...foglie.filter((f) => pos[f.id()]?.fissa), ...foglie.filter((f) => !pos[f.id()]?.fissa)]) {
    const id = n.id(), fissa = pos[id]?.fissa || false, p = fissa ? { x: pos[id].x, y: pos[id].y } : { ...(ideale[id] || { x: 0, y: 0 }) };
    while (!fissa && scontra(id, p, messi)) p.y += 2 * CELLA;
    n.position(p);
    messi.push(n);
    pos[id] = { ...p, fissa };
  }
  salva(); ridisegna();
  cy.animate({ fit: { padding: 40 } }, { duration: 200 });
}

// Disposizione compatta della vista a riquadri, dall'interno verso l'esterno: in ogni contenitore (radice o sezione)
// gli elementi collegati da frecce vanno in colonne da sinistra a destra nel verso delle frecce (ogni elemento una
// colonna dopo quelli da cui riceve frecce), ogni colonna centrata in altezza e ordinata come i vicini della colonna
// prima; gli elementi senza frecce vanno sotto, in una griglia quasi quadrata. Una sottosezione conta come un unico
// elemento grande quanto il suo riquadro. Larghezze, altezze e distanze sono multipli di due quadrati.
function riquadri() {
  const MARGINE = 2 * CELLA, SPAZIO = 2 * CELLA, TRA_COLONNE = 4 * CELLA;
  const padre = (id) => {
    const s = sezione(id);
    if (s) return s.genitore || "radice";
    const n = G.notizie.find((x) => x.id === id);
    return n ? n.sezione || "radice" : null;
  };
  // L'elemento del contenitore C che contiene x (x stesso, o la sottosezione di C in cui sta).
  const voceIn = (C, x) => { let v = x; while (v && v !== "radice" && padre(v) !== C) v = padre(v); return v && v !== "radice" ? v : null; };
  const misure = {}, rel = {};
  function misura(C) {
    const voci = figli(C);
    for (const v of voci) {
      const dentro = figli(v).length ? misura(v) : null;
      misure[v] = dentro ? { w: dentro.w + 2 * MARGINE, h: dentro.h + 2 * MARGINE, riquadro: true } : { ...dim(v), riquadro: false };
    }
    const uscite = new Map(voci.map((v) => [v, new Set()])), entrate = new Map(voci.map((v) => [v, new Set()]));
    for (const c of G.collegamenti) {
      const a = voceIn(C, c.da), b = voceIn(C, c.a);
      if (a && b && a !== b) { uscite.get(a).add(b); entrate.get(b).add(a); }
    }
    // Colonna = cammino più lungo dalle frecce in entrata; nei cicli si ignora la freccia che torna indietro.
    const colonna = {}, stato = {};
    const visita = (v) => {
      stato[v] = 1;
      let k = 0;
      for (const a of entrate.get(v)) { if (stato[a] === 1) continue; if (stato[a] !== 2) visita(a); k = Math.max(k, colonna[a] + 1); }
      stato[v] = 2; colonna[v] = k;
    };
    voci.forEach((v) => { if (stato[v] !== 2) visita(v); });
    const collegate = voci.filter((v) => uscite.get(v).size || entrate.get(v).size), sole = voci.filter((v) => !collegate.includes(v));
    const colonne = [];
    for (const v of collegate) (colonne[colonna[v]] ??= []).push(v);
    const cols = colonne.filter(Boolean);
    for (let k = 1; k < cols.length; k++) {
      const indice = new Map(cols[k - 1].map((v, i) => [v, i]));
      const centro = (v) => { const vic = [...entrate.get(v), ...uscite.get(v)].filter((x) => indice.has(x)); return vic.length ? vic.reduce((s, x) => s + indice.get(x), 0) / vic.length : Infinity; };
      cols[k].sort((a, b) => centro(a) - centro(b));
    }
    const altezza = (col) => col.reduce((s, v) => s + misure[v].h, 0) + SPAZIO * (col.length - 1);
    const H = Math.max(0, ...cols.map(altezza));
    let x = 0;
    for (const col of cols) {
      const w = Math.max(...col.map((v) => misure[v].w));
      let y = (H - altezza(col)) / 2;
      for (const v of col) { rel[v] = { x: x + (w - misure[v].w) / 2, y }; y += misure[v].h + SPAZIO; }
      x += w + TRA_COLONNE;
    }
    let larghezza = cols.length ? x - TRA_COLONNE : 0, alto = H;
    if (sole.length) {
      const n = Math.ceil(Math.sqrt(sole.length)), cw = Math.max(...sole.map((v) => misure[v].w)), ch = Math.max(...sole.map((v) => misure[v].h));
      const y0 = cols.length ? H + SPAZIO : 0;
      sole.forEach((v, i) => { rel[v] = { x: (i % n) * (cw + SPAZIO) + (cw - misure[v].w) / 2, y: y0 + Math.floor(i / n) * (ch + SPAZIO) + (ch - misure[v].h) / 2 }; });
      larghezza = Math.max(larghezza, n * cw + (n - 1) * SPAZIO);
      alto = y0 + Math.ceil(sole.length / n) * (ch + SPAZIO) - SPAZIO;
    }
    return { w: larghezza, h: alto };
  }
  misura("radice");
  const pos = {};
  (function posa(C, ox, oy) {
    for (const v of figli(C)) {
      const r = rel[v], m = misure[v], x = ox + r.x, y = oy + r.y;
      if (m.riquadro) posa(v, x + MARGINE, y + MARGINE); else pos[v] = { x: x + m.w / 2, y: y + m.h / 2 };
    }
  })("radice", 0, 0);
  return pos;
}

// Vista a nodi: albero orizzontale, la radice a sinistra e ogni livello in una colonna, le foglie una sotto l'altra
// e ogni genitore a metà dei suoi figli.
const chiave = (id) => (id === "radice" ? null : id);
const figli = (id) => [
  ...G.sezioni.filter((s) => (s.genitore || null) === chiave(id)).map((s) => s.id),
  ...G.notizie.filter((n) => (n.sezione || null) === chiave(id)).map((n) => n.id),
];
function albero() {
  const prof = {}, padre = {}, larghezze = [], ordine = [];
  (function visita(id, d) {
    prof[id] = d; ordine.push(id);
    larghezze[d] = Math.max(larghezze[d] || 0, dim(id).w);
    for (const f of figli(id)) { padre[f] = id; visita(f, d + 1); }
  })("radice", 0);
  const sinistra = [0];
  for (let d = 1; d < larghezze.length; d++) sinistra[d] = sinistra[d - 1] + larghezze[d - 1] + COLONNE;
  const pos = {};
  let cima = 0;
  (function metti(id) {
    const { w, h } = dim(id), fs = figli(id), x = sinistra[prof[id]] + w / 2;
    if (!fs.length) { pos[id] = { x, y: cima + h / 2 }; cima += h + RIGHE; return; }
    fs.forEach(metti);
    pos[id] = { x, y: snap((pos[fs[0]].y + pos[fs.at(-1)].y) / 2) };
  })("radice");
  return { pos, padre, ordine };
}
function sovrapposto(id, r, pos) {
  return Object.entries(pos).some(([k, p]) => {
    if (k === id || !cy.getElementById(k).length) return false;
    const d = dim(k);
    return Math.abs(p.x - r.x) < (d.w + r.w) / 2 + CELLA && Math.abs(p.y - r.y) < (d.h + r.h) / 2 + CELLA;
  });
}
function disponiAlbero() {
  const pos = posizioni(), ideale = albero();
  if (nodiDelGrafo().every((n) => !pos[n.id()])) {
    for (const [id, p] of Object.entries(ideale.pos)) pos[id] = { ...p, fissa: false };
  } else {
    // Un nodo nuovo va nella colonna dei suoi fratelli (o a destra del genitore), sotto l'ultimo fratello, e scende
    // finché non trova spazio libero: i nodi già messi non si spostano.
    for (const id of ideale.ordine) {
      if (pos[id]) continue;
      const p = ideale.padre[id], { w, h } = dim(id);
      if (!p || !pos[p]) { pos[id] = { ...ideale.pos[id], fissa: false }; continue; }
      const fratelli = figli(p).filter((f) => f !== id && pos[f]);
      const sx = fratelli.length ? pos[fratelli[0]].x - dim(fratelli[0]).w / 2 : pos[p].x + dim(p).w / 2 + COLONNE;
      const r = { x: sx + w / 2, y: fratelli.length ? Math.max(...fratelli.map((f) => pos[f].y + dim(f).h / 2)) + RIGHE + h / 2 : pos[p].y, w, h };
      r.y = snap(r.y);
      while (sovrapposto(id, r, pos)) r.y += 2 * CELLA;
      pos[id] = { x: r.x, y: r.y, fissa: false };
    }
  }
  nodiDelGrafo().forEach((n) => n.position({ x: pos[n.id()].x, y: pos[n.id()].y }));
  salva(); ridisegna();
  cy.animate({ fit: { padding: 40 } }, { duration: 200 });
}

/* ---------- Trascinamento a scatti di griglia (GRA-13) ---------- */
// Lo spostamento si misura dal punto in cui si è preso il nodo e si arrotonda ai quadrati: tutti i nodi spostati
// (uno, o quelli dentro un riquadro) restano sulla griglia.
// Fra due nodi resta sempre almeno un quadrato: se si toccassero, fra i due lati affacciati non ci sarebbe posto
// per una freccia. Un trascinamento che li farebbe toccare si ferma all'ultima posizione buona.
function scontra(id, p, altri) {
  const a = dim(id);
  return altri.some((n) => {
    const q = n.position(), b = dim(n.id());
    return Math.abs(p.x - q.x) < (a.w + b.w) / 2 + CELLA && Math.abs(p.y - q.y) < (a.h + b.h) / 2 + CELLA;
  });
}
let presa = null;
const fogliaDi = (n) => (n.isParent() ? n.descendants(":childless") : n);
cy.on("grab", "node", (e) => {
  // Preso un elemento della selezione si spostano tutti quelli selezionati, altrimenti solo lui (con il suo contenuto).
  const n = e.target, scelti = nodiScelti();
  let foglie = fogliaDi(n);
  if (scelti.includes(n.id())) for (const id of scelti) foglie = foglie.union(fogliaDi(cy.getElementById(id)));
  const mossi = new Set(foglie.map((f) => f.id()));
  // I tratti spostati a mano di una freccia fra due nodi spostati la seguono.
  const segue = G.collegamenti.filter((c) => mossi.has(c.da) && mossi.has(c.a) && tratti()[c.id]).map((c) => ({ id: c.id, punti: tratti()[c.id].map((p) => ({ ...p })) }));
  presa = { da: { ...e.position }, foglie: foglie.map((f) => ({ f, x: f.position().x, y: f.position().y })), fermi: nodiDelGrafo().difference(foglie), ultimo: [0, 0], segue };
});
cy.on("drag", "node", (e) => {
  if (!presa) return;
  const dx = snap(e.position.x - presa.da.x), dy = snap(e.position.y - presa.da.y), [ux, uy] = presa.ultimo;
  const buono = ([a, b]) => !presa.foglie.some(({ f, x, y }) => scontra(f.id(), { x: x + a, y: y + b }, presa.fermi));
  // Se il punto è occupato il nodo scivola lungo il bordo dell'altro, sull'asse ancora libero.
  presa.ultimo = [[dx, dy], [dx, uy], [ux, dy]].find(buono) || presa.ultimo;
  const [mx, my] = presa.ultimo;
  for (const t of presa.segue) tratti()[t.id] = t.punti.map((p) => ({ x: p.x + mx, y: p.y + my }));
  presa.foglie.forEach(({ f, x, y }) => f.position({ x: x + mx, y: y + my }));
});
cy.on("free", "node", () => {
  if (presa && (presa.ultimo[0] || presa.ultimo[1])) {
    const pos = posizioni();
    presa.foglie.forEach(({ f }) => { pos[f.id()] = { x: f.position().x, y: f.position().y, fissa: true }; });
    salva();
  }
  presa = null;
});
cy.on("position", "node", () => ridisegna());
// Clic: seleziona solo quell'elemento; con Maiusc o Ctrl lo aggiunge o lo toglie dalla selezione.
const conModificatore = (ev) => ev && (ev.shiftKey || ev.ctrlKey || ev.metaKey);
cy.on("tap", "node", (e) => {
  if (conModificatore(e.originalEvent)) alterna("nodo", e.target.id());
  else seleziona({ tipo: e.target.data("tipo"), id: e.target.id() });
});
cy.on("tap", (e) => { if (e.target === cy && !conModificatore(e.originalEvent)) seleziona(null); });

// Lo sfondo a quadretti segue lo spostamento e lo zoom della vista, come lo strato delle frecce.
function aggiornaVista() {
  const z = cy.zoom(), p = cy.pan();
  mondo.setAttribute("transform", `translate(${p.x} ${p.y}) scale(${z})`);
  tela.style.backgroundSize = `${CELLA * z}px ${CELLA * z}px`;
  tela.style.backgroundPosition = `${p.x}px ${p.y}px`;
}
cy.on("viewport resize", aggiornaVista);

/* ---------- Percorsi delle frecce (GRA-03, GRA-12) ---------- */
// Ogni freccia esce dal centro di un lato e arriva al centro di un lato, sempre ad angolo retto sulle linee della
// griglia, senza passare dentro i nodi.
const NORMALI = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
function porte(id) {
  const n = cy.getElementById(id), p = n.position(), { w, h } = dim(id);
  return { n: { x: p.x, y: p.y - h / 2 }, s: { x: p.x, y: p.y + h / 2 }, e: { x: p.x + w / 2, y: p.y }, w: { x: p.x - w / 2, y: p.y } };
}
// Lati che si guardano, sull'asse in cui i nodi sono più distanti. Se un lato è già usato da un'altra freccia
// (usati: "id del nodo" + lato) si passa al lato dell'altro asse, purché i nodi non siano allineati su quell'asse:
// così due frecce non escono né entrano dallo stesso punto.
function latiAutomatici(da, a, usati = new Set()) {
  const p = cy.getElementById(da).position(), q = cy.getElementById(a).position(), dx = q.x - p.x, dy = q.y - p.y;
  const oriz = { d: dx, lati: dx >= 0 ? ["e", "w"] : ["w", "e"] }, vert = { d: dy, lati: dy >= 0 ? ["s", "n"] : ["n", "s"] };
  const [primo, altro] = Math.abs(dx) >= Math.abs(dy) ? [oriz, vert] : [vert, oriz];
  const l = { da: primo.lati[0], a: primo.lati[1] };
  if (Math.abs(altro.d) >= CELLA) {
    if (usati.has(da + l.da)) l.da = altro.lati[0];
    if (usati.has(a + l.a)) l.a = altro.lati[1];
  }
  return l;
}
// I lati di una freccia sono fissi: quelli scelti trascinandola o, se non li ha ancora in questa visualizzazione,
// quelli automatici, fissati la prima volta che la freccia si disegna.
function latiDi(c) {
  if (!lati()[c.id]) {
    const usati = new Set();
    for (const x of G.collegamenti) { const l = lati()[x.id]; if (l) { usati.add(x.da + l.da); usati.add(x.a + l.a); } }
    lati()[c.id] = latiAutomatici(c.da, c.a, usati);
    salva();
  }
  return lati()[c.id];
}
function ostacoli() {
  return nodiDelGrafo().map((n) => {
    const p = n.position(), { w, h } = dim(n.id());
    return { x1: p.x - w / 2, y1: p.y - h / 2, x2: p.x + w / 2, y2: p.y + h / 2 };
  });
}
const dentro = (ost, x, y) => ost.some((r) => x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2);
function libero(ost, A, B) {
  const passi = Math.round((Math.abs(B.x - A.x) + Math.abs(B.y - A.y)) / CELLA);
  for (let k = 0; k <= passi; k++) {
    const t = passi ? k / passi : 0;
    if (dentro(ost, A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t)) return false;
  }
  return true;
}
function semplifica(pts) {
  const r = [];
  for (const p of pts) {
    if (r.length && r.at(-1).x === p.x && r.at(-1).y === p.y) continue;
    if (r.length >= 2) {
      const a = r.at(-2), b = r.at(-1);
      if ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y)) r.pop();
    }
    r.push(p);
  }
  return r;
}
// Prima le forme semplici, come draw.io (a gomito con il tratto di mezzo a metà strada, o a L); se attraversano un
// nodo, il percorso più corto con meno curve sulla griglia.
function percorsoAutomatico(ost, S0, dS, T0, dT) {
  const oS = dS[0] !== 0, oT = dT[0] !== 0, prove = [];
  if (oS && oT) for (const x of [snap((S0.x + T0.x) / 2), Math.max(S0.x, T0.x), Math.min(S0.x, T0.x)]) prove.push([S0, { x, y: S0.y }, { x, y: T0.y }, T0]);
  else if (!oS && !oT) for (const y of [snap((S0.y + T0.y) / 2), Math.max(S0.y, T0.y), Math.min(S0.y, T0.y)]) prove.push([S0, { x: S0.x, y }, { x: T0.x, y }, T0]);
  else prove.push(oS ? [S0, { x: T0.x, y: S0.y }, T0] : [S0, { x: S0.x, y: T0.y }, T0], oS ? [S0, { x: S0.x, y: T0.y }, T0] : [S0, { x: T0.x, y: S0.y }, T0]);
  for (const p of prove) if (p.every((P, i) => i === 0 || libero(ost, p[i - 1], P))) return p;
  return cerca(ost, S0, dS, T0, dT) || prove[0];
}
// A* sugli incroci della griglia; lo stato tiene la direzione, così ogni curva costa e il percorso ne fa poche.
const DIREZIONI = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const CURVA = 3;
function cerca(ost, S0, dS, T0, dT) {
  let x1 = Math.min(S0.x, T0.x), y1 = Math.min(S0.y, T0.y), x2 = Math.max(S0.x, T0.x), y2 = Math.max(S0.y, T0.y);
  for (const r of ost) { x1 = Math.min(x1, r.x1); y1 = Math.min(y1, r.y1); x2 = Math.max(x2, r.x2); y2 = Math.max(y2, r.y2); }
  x1 = snap(x1) - 3 * CELLA; y1 = snap(y1) - 3 * CELLA; x2 = snap(x2) + 3 * CELLA; y2 = snap(y2) + 3 * CELLA;
  const W = (x2 - x1) / CELLA + 1, H = (y2 - y1) / CELLA + 1;
  const bloccato = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) bloccato[j * W + i] = dentro(ost, x1 + i * CELLA, y1 + j * CELLA) ? 1 : 0;
  const si = (S0.x - x1) / CELLA, sj = (S0.y - y1) / CELLA, gi = (T0.x - x1) / CELLA, gj = (T0.y - y1) / CELLA;
  const dirDi = (d) => DIREZIONI.findIndex(([a, b]) => a === d[0] && b === d[1]);
  const entrata = dirDi([-dT[0], -dT[1]]);
  const costo = new Float64Array(W * H * 4).fill(Infinity), prima = new Int32Array(W * H * 4).fill(-1);
  const coda = [];  // heap binario di [f, stato]
  const metti = (f, s) => { coda.push([f, s]); let k = coda.length - 1; while (k) { const q = (k - 1) >> 1; if (coda[q][0] <= coda[k][0]) break; [coda[q], coda[k]] = [coda[k], coda[q]]; k = q; } };
  const togli = () => { const top = coda[0], ult = coda.pop(); if (coda.length) { coda[0] = ult; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < coda.length && coda[l][0] < coda[m][0]) m = l; if (r < coda.length && coda[r][0] < coda[m][0]) m = r; if (m === k) break; [coda[m], coda[k]] = [coda[k], coda[m]]; k = m; } } return top; };
  const inizio = (sj * W + si) * 4 + dirDi(dS);
  costo[inizio] = 0; metti(0, inizio);
  while (coda.length) {
    const [, s] = togli(), d = s % 4, c = (s - d) / 4, i = c % W, j = (c - i) / W;
    if (i === gi && j === gj) {
      const pts = [];
      for (let k = s; k !== -1; k = prima[k]) { const cc = (k - (k % 4)) / 4; pts.unshift({ x: x1 + (cc % W) * CELLA, y: y1 + Math.floor(cc / W) * CELLA }); }
      return pts;
    }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (d + 2) % 4) continue;
      const ni = i + DIREZIONI[nd][0], nj = j + DIREZIONI[nd][1];
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const meta = ni === gi && nj === gj;
      if (bloccato[nj * W + ni] && !meta) continue;
      const ns = (nj * W + ni) * 4 + nd;
      const g = costo[s] + 1 + (nd !== d ? CURVA : 0) + (meta && nd !== entrata ? CURVA : 0);
      if (g < costo[ns]) { costo[ns] = g; prima[ns] = s; metti(g + Math.abs(gi - ni) + Math.abs(gj - nj), ns); }
    }
  }
  return null;
}
// Percorso completo da porta a porta. Con i tratti spostati a mano passa per quei punti, aggiungendo gli angoli
// che servono per restare ad angolo retto quando i nodi si spostano.
function traccia(ost, da, latoDa, a, latoA, manuali) {
  const Ps = porte(da)[latoDa], Pt = porte(a)[latoA], dS = NORMALI[latoDa], dT = NORMALI[latoA];
  if (manuali?.length) {
    const pts = [Ps];
    const tutti = [...manuali, Pt];
    tutti.forEach((B, k) => {
      const A = pts.at(-1);
      if (A.x !== B.x && A.y !== B.y) {
        if (k === 0) pts.push(dS[0] ? { x: B.x, y: A.y } : { x: A.x, y: B.y });                   // si esce lungo la normale
        else if (k === tutti.length - 1) pts.push(dT[0] ? { x: A.x, y: B.y } : { x: B.x, y: A.y }); // si entra lungo la normale
        else pts.push({ x: B.x, y: A.y });
      }
      pts.push(B);
    });
    return semplifica(pts);
  }
  const S0 = { x: Ps.x + dS[0] * CELLA, y: Ps.y + dS[1] * CELLA }, T0 = { x: Pt.x + dT[0] * CELLA, y: Pt.y + dT[1] * CELLA };
  return semplifica([Ps, ...percorsoAutomatico(ost, S0, dS, T0, dT), Pt]);
}
const percorsoFreccia = (ost, c) => { const l = latiDi(c); return traccia(ost, c.da, l.da, c.a, l.a, tratti()[c.id]); };

// Etichetta (GRA-03): al centro del tratto più lungo, orizzontale se possibile; se nessun tratto ha spazio non si mostra.
const misura = document.createElement("canvas").getContext("2d");
function postoEtichetta(pts, testo) {
  misura.font = `11.5px ${SANS}`;
  const w = misura.measureText(testo).width + 10, h = 18;
  let meglio = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const A = pts[i], B = pts[i + 1], oriz = A.y === B.y, L = Math.abs(B.x - A.x) + Math.abs(B.y - A.y);
    const serve = (oriz ? w : h) + 16 + (i === pts.length - 2 ? 10 : 0);
    if (L < serve) continue;
    const voto = (oriz ? 1e6 : 0) + L;
    if (!meglio || voto > meglio.voto) meglio = { voto, x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  }
  return meglio && { x: meglio.x, y: meglio.y, w, h };
}

/* ---------- Strato delle frecce ---------- */
let richiesta = 0, sopra = null, gesto = null;
function ridisegna() { if (!richiesta) richiesta = requestAnimationFrame(() => { richiesta = 0; disegnaFrecce(); }); }
const d = (pts) => "M" + pts.map((p) => `${p.x} ${p.y}`).join("L");
function disegnaFrecce() {
  if (!cy.nodes().length) { mondo.innerHTML = ""; return; }
  const ost = ostacoli();
  let s = "";
  if (G.visualizzazione === "nodi") {
    // Appartenenza: freccia tratteggiata dal genitore, con i lati scelti ogni volta in base alle posizioni.
    const coppie = [...G.sezioni.map((x) => [x.genitore || "radice", x.id]), ...G.notizie.map((n) => [n.sezione || "radice", n.id])];
    for (const [p, f] of coppie) { const l = latiAutomatici(p, f); s += `<path class="f-appartenenza" marker-end="url(#punta-app)" d="${d(traccia(ost, p, l.da, f, l.a))}"/>`; }
  }
  const scelta = selezione?.tipo === "collegamento" ? selezione.id : null, inGruppo = new Set(frecceScelte());
  let maniglie = "";
  for (const c of G.collegamenti) {
    const pts = percorsoFreccia(ost, c), sel = c.id === scelta;
    if (inGruppo.has(c.id)) s += `<path class="f-alone" d="${d(pts)}"/>`;
    s += `<path class="f-colpo attivo" data-freccia="${c.id}" d="${d(pts)}"/><path class="f-linea${sel ? " selezionata" : ""}" marker-end="url(#punta)" d="${d(pts)}"/>`;
    const e = c.etichetta && postoEtichetta(pts, c.etichetta);
    if (e) s += `<g class="f-etichetta attivo" data-freccia="${c.id}"><rect x="${e.x - e.w / 2}" y="${e.y - e.h / 2}" width="${e.w}" height="${e.h}" rx="4"/><text x="${e.x}" y="${e.y}">${esc(c.etichetta)}</text></g>`;
    if (sel && (!gesto || gesto.tipo === "tratto")) {
      // Tratti trascinabili: tutti tranne il primo e l'ultimo, attaccati ai nodi.
      for (let i = 1; i < pts.length - 2; i++) {
        const A = pts[i], B = pts[i + 1], oriz = A.y === B.y, mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
        maniglie += `<rect class="tratto attivo ${oriz ? "oriz" : "vert"}" data-i="${i}" x="${mx - (oriz ? 7 : 4)}" y="${my - (oriz ? 4 : 7)}" width="${oriz ? 14 : 8}" height="${oriz ? 8 : 14}" rx="2"/>`;
      }
      if (!gesto) for (const [q, P] of [["da", pts[0]], ["a", pts.at(-1)]]) maniglie += `<rect class="estremo attivo" data-quale="${q}" x="${P.x - 5}" y="${P.y - 5}" width="10" height="10" rx="2"/>`;
    }
  }
  if ((gesto?.tipo === "nuova" || gesto?.tipo === "estremo") && gesto.punto) s += `<path class="f-provvisoria" d="${d([gesto.ancora, gesto.punto])}"/>`;
  if (gesto?.tipo === "riquadro" && gesto.punto) {
    const r = rettangolo(gesto.da, gesto.punto);
    s += `<rect class="f-riquadro" x="${r.x1}" y="${r.y1}" width="${r.x2 - r.x1}" height="${r.y2 - r.y1}"/>`;
  }
  // Pallini al centro dei lati: sulla notizia sotto il puntatore, su quella selezionata e, mentre si trascina una
  // freccia, su quella d'arrivo.
  const conPorte = new Set([sopra, selezione?.tipo === "notizia" ? selezione.id : null, gesto?.bersaglio?.id].filter(Boolean));
  for (const id of conPorte) {
    if (!cy.getElementById(id).length || cy.getElementById(id).data("tipo") !== "notizia") continue;
    for (const [lato, P] of Object.entries(porte(id))) {
      const acceso = gesto?.bersaglio?.id === id && gesto.bersaglio.lato === lato;
      s += `<circle class="porta attivo${acceso ? " acceso" : ""}" data-nodo="${id}" data-lato="${lato}" cx="${P.x}" cy="${P.y}" r="5"/>`;
    }
  }
  mondo.innerHTML = s + maniglie;
}

/* ---------- Gesti sulle frecce: nuova, estremità, tratto ---------- */
function modello(ev) {
  const r = telaBox.getBoundingClientRect(), z = cy.zoom(), p = cy.pan();
  return { x: (ev.clientX - r.left - p.x) / z, y: (ev.clientY - r.top - p.y) / z };
}
function notiziaSotto(P, margine = 12) {
  return cy.nodes('[tipo="notizia"]').filter((n) => {
    const p = n.position(), { w, h } = dim(n.id());
    return Math.abs(P.x - p.x) <= w / 2 + margine && Math.abs(P.y - p.y) <= h / 2 + margine;
  })[0];
}
function latoVicino(id, P) {
  return Object.entries(porte(id)).reduce((m, [lato, Q]) => {
    const dd = Math.hypot(Q.x - P.x, Q.y - P.y);
    return !m || dd < m.dd ? { lato, dd } : m;
  }, null).lato;
}
telaBox.addEventListener("pointermove", (ev) => {
  if (gesto) return;
  const n = notiziaSotto(modello(ev)), id = n ? n.id() : null;
  if (id !== sopra) { sopra = id; ridisegna(); }
});
telaBox.addEventListener("pointerleave", () => { if (!gesto && sopra) { sopra = null; ridisegna(); } });

mondo.addEventListener("click", (ev) => {
  const f = ev.target.closest("[data-freccia]");
  if (!f) return;
  if (conModificatore(ev)) alterna("collegamento", f.dataset.freccia);
  else seleziona({ tipo: "collegamento", id: f.dataset.freccia });
});
mondo.addEventListener("pointerdown", (ev) => {
  const t = ev.target;
  if (ev.button !== 0) return;
  let g = null;
  if (t.classList.contains("porta")) {
    g = { tipo: "nuova", da: t.dataset.nodo, lato: t.dataset.lato, ancora: porte(t.dataset.nodo)[t.dataset.lato] };
  } else if (t.classList.contains("estremo")) {
    const c = G.collegamenti.find((x) => x.id === selezione.id), l = latiDi(c), altro = t.dataset.quale === "da" ? "a" : "da";
    g = { tipo: "estremo", id: c.id, quale: t.dataset.quale, ancora: porte(c[altro])[l[altro]] };
  } else if (t.classList.contains("tratto")) {
    const c = G.collegamenti.find((x) => x.id === selezione.id);
    g = { tipo: "tratto", id: c.id, i: Number(t.dataset.i), pts: percorsoFreccia(ostacoli(), c) };
  }
  if (!g) return;
  ev.preventDefault(); ev.stopPropagation();
  iniziaGesto(g);
});
function iniziaGesto(g) {
  gesto = g;
  window.addEventListener("pointermove", muoviGesto);
  window.addEventListener("pointerup", fineGesto, { once: true });
  window.addEventListener("pointercancel", annullaGesto, { once: true });
}

// Tasto destro trascinato, ovunque sulla tela: sposta la vista. Sul telefono la vista si sposta con un dito sullo
// spazio vuoto.
telaBox.addEventListener("contextmenu", (ev) => ev.preventDefault());
// Rotella: zoom verso il puntatore. Cytoscape lo fa solo con lo spostamento della vista attivo, che qui è della pagina.
telaBox.addEventListener("wheel", (ev) => {
  ev.preventDefault();
  const r = telaBox.getBoundingClientRect(), passi = ev.deltaMode === 1 ? ev.deltaY * 33 : ev.deltaY;
  const livello = Math.min(cy.maxZoom(), Math.max(cy.minZoom(), cy.zoom() * Math.exp(-passi * 0.0015)));
  cy.zoom({ level: livello, renderedPosition: { x: ev.clientX - r.left, y: ev.clientY - r.top } });
}, { passive: false });
telaBox.addEventListener("pointerdown", (ev) => {
  if (ev.button !== 2) return;
  ev.preventDefault();
  iniziaGesto({ tipo: "vista", da: { x: ev.clientX, y: ev.clientY }, pan: { ...cy.pan() } });
}, true);
// Sinistro trascinato sullo spazio vuoto: riquadro di selezione. Nella vista a riquadri vale come vuoto anche il
// riquadro della radice, che non si trascina; un riquadro di sezione invece si trascina (con il suo contenuto).
cy.on("tapstart", (e) => {
  const vuoto = e.target === cy || (e.target.data("tipo") === "radice" && e.target.isParent());
  if (!vuoto || gesto) return;
  const oe = e.originalEvent;
  if (oe.touches) {
    if (oe.touches.length === 1) iniziaGesto({ tipo: "vista", da: { x: oe.touches[0].clientX, y: oe.touches[0].clientY }, pan: { ...cy.pan() } });
    return;
  }
  if (oe.button === 0) iniziaGesto({ tipo: "riquadro", da: { ...e.position }, aggiungi: conModificatore(oe) });
});
const rettangolo = (A, B) => ({ x1: Math.min(A.x, B.x), y1: Math.min(A.y, B.y), x2: Math.max(A.x, B.x), y2: Math.max(A.y, B.y) });
const contiene = (r, x, y) => x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2;
// Entrano nella selezione i nodi e le frecce che stanno per intero nel riquadro, come in draw.io.
function scegliNelRiquadro(r, aggiungi) {
  const nodi = cy.nodes().filter((n) => { const b = n.isParent() ? n.boundingBox() : null, p = n.position(), { w, h } = dim(n.id());
    return b ? contiene(r, b.x1, b.y1) && contiene(r, b.x2, b.y2) : contiene(r, p.x - w / 2, p.y - h / 2) && contiene(r, p.x + w / 2, p.y + h / 2); }).map((n) => n.id());
  const ost = ostacoli();
  const frecce = G.collegamenti.filter((c) => percorsoFreccia(ost, c).every((p) => contiene(r, p.x, p.y))).map((c) => c.id);
  const unisci = (a, b) => [...new Set([...a, ...b])];
  scegli(aggiungi ? unisci(nodiScelti(), nodi) : nodi, aggiungi ? unisci(frecceScelte(), frecce) : frecce);
}
function muoviGesto(ev) {
  if (gesto.tipo === "vista") { cy.pan({ x: gesto.pan.x + ev.clientX - gesto.da.x, y: gesto.pan.y + ev.clientY - gesto.da.y }); return; }
  const P = modello(ev);
  gesto.punto = P;
  if (gesto.tipo === "riquadro") { ridisegna(); return; }
  if (gesto.tipo === "tratto") {
    // Il tratto si sposta di lato, a scatti di griglia, insieme ai due angoli che lo chiudono.
    const pts = gesto.pts.map((p) => ({ ...p })), i = gesto.i, A = pts[i], B = pts[i + 1];
    if (A.y === B.y) A.y = B.y = snap(P.y); else A.x = B.x = snap(P.x);
    tratti()[gesto.id] = pts.slice(1, -1);
  } else {
    const n = notiziaSotto(P);
    gesto.bersaglio = n ? { id: n.id(), lato: latoVicino(n.id(), P) } : null;
  }
  ridisegna();
}
function annullaGesto() {
  window.removeEventListener("pointermove", muoviGesto);
  gesto = null; ridisegna();
}
function fineGesto() {
  window.removeEventListener("pointermove", muoviGesto);
  window.removeEventListener("pointercancel", annullaGesto);
  const g = gesto, b = g.bersaglio;
  gesto = null; sopra = null;
  if (g.tipo === "vista") return;
  if (g.tipo === "riquadro") {
    // Un riquadro minuscolo è un clic sullo spazio vuoto, che Cytoscape gestisce già (tap).
    if (g.punto && Math.hypot(g.punto.x - g.da.x, g.punto.y - g.da.y) * cy.zoom() > 4) scegliNelRiquadro(rettangolo(g.da, g.punto), g.aggiungi);
    else ridisegna();
    return;
  }
  if (g.tipo === "tratto") { salva(); ridisegna(); return; }
  if (g.tipo === "nuova") { if (b && b.id !== g.da) creaFreccia(g.da, g.lato, b.id, b.lato); else ridisegna(); return; }
  // Estremità trascinata su un altro lato (anche di un'altra notizia): i lati restano fissi, il percorso si ricalcola.
  const c = G.collegamenti.find((x) => x.id === g.id), altro = g.quale === "da" ? "a" : "da";
  if (!b || b.id === c[altro]) { ridisegna(); return; }
  spostaEstremo(c, g.quale, b);
}
async function spostaEstremo(c, quale, b) {
  const l = { ...latiDi(c), [quale]: b.lato };
  if (b.id !== c[quale]) await modifica(`collegamenti/${numero(c.id)}`, { [quale]: numero(b.id) });
  for (const vista of ["riquadri", "nodi"]) { delete G.tratti[vista][c.id]; if (vista !== G.visualizzazione) delete G.lati[vista][c.id]; }
  lati()[c.id] = l;
  salva(); disegna(); pannello();
}
async function creaFreccia(da, latoDa, a, latoA) {
  const gia = G.collegamenti.find((c) => c.da === da && c.a === a);
  if (gia) { seleziona({ tipo: "collegamento", id: gia.id }); return; }
  const prima = new Set(G.collegamenti.map((x) => x.id));
  await modifica("collegamenti", { da: numero(da), a: numero(a) });
  const c = G.collegamenti.find((x) => !prima.has(x.id));
  lati()[c.id] = { da: latoDa, a: latoA };
  salva(); disegna();
  seleziona({ tipo: "collegamento", id: c.id });
  document.querySelector('[data-campo="etichetta"]')?.focus();
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (gesto) annullaGesto();
  else if (e.target.closest("[contenteditable]")) e.target.blur();  // Esc nella nota smette di scrivere, non chiude il riquadro
  else if (risultati.hidden) seleziona(null);
  chiudiRisultati();
});

/* ---------- Selezione: un elemento, o più elementi ({ tipo: "multipla", nodi, frecce }) ---------- */
function nodiScelti() {
  if (!selezione) return [];
  if (selezione.tipo === "multipla") return selezione.nodi;
  return selezione.tipo === "collegamento" ? [] : [selezione.id];
}
function frecceScelte() {
  if (!selezione) return [];
  if (selezione.tipo === "multipla") return selezione.frecce;
  return selezione.tipo === "collegamento" ? [selezione.id] : [];
}
function seleziona(s) {
  selezione = s;
  cy.nodes().removeClass("scelto");
  for (const id of nodiScelti()) cy.getElementById(id).addClass("scelto");
  ridisegna();
  pannello();
}
function scegli(nodi, frecce) {
  if (nodi.length + frecce.length === 0) return seleziona(null);
  if (nodi.length + frecce.length === 1) return seleziona(nodi.length ? { tipo: cy.getElementById(nodi[0]).data("tipo"), id: nodi[0] } : { tipo: "collegamento", id: frecce[0] });
  seleziona({ tipo: "multipla", nodi, frecce });
}
function alterna(tipo, id) {
  const nodi = [...nodiScelti()], frecce = [...frecceScelte()], lista = tipo === "collegamento" ? frecce : nodi;
  const i = lista.indexOf(id);
  if (i < 0) lista.push(id); else lista.splice(i, 1);
  scegli(nodi, frecce);
}

/* ---------- Togliere dal grafo (GRA-09, solo dal PC) ---------- */
// Notizie tolte con le loro frecce; sezioni eliminate con il contenuto non tolto che passa alla prima sezione sopra
// che resta (o sotto la radice); frecce tolte.
async function togliElementi({ notizie = [], sezioni = [], frecce = [] }) {
  await modifica("togli", { notizie: notizie.map(numero), sezioni: sezioni.map(numero), collegamenti: frecce.map(numero) });
  selezione = null; disegna(); pannello();
}
const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
function togliSelezione() {
  if (fuoriCasa || !selezione) return;
  const tipoDi = (id) => cy.getElementById(id).data("tipo");
  const notizie = nodiScelti().filter((id) => tipoDi(id) === "notizia"), sezioni = nodiScelti().filter((id) => tipoDi(id) === "sezione");
  const frecce = frecceScelte();
  if (!notizie.length && !sezioni.length && !frecce.length) return;
  const vecchie = notizie.filter((id) => notizia(id).vecchia).length;
  if (selezione.tipo === "multipla" || vecchie) {
    const cosa = [notizie.length && plurale(notizie.length, "notizia", "notizie"), sezioni.length && plurale(sezioni.length, "sezione", "sezioni"), frecce.length && plurale(frecce.length, "freccia", "frecce")].filter(Boolean).join(", ");
    const note = [sezioni.length ? "Il contenuto delle sezioni che non è selezionato passa alla sezione sopra." : "",
      vecchie ? `${plurale(vecchie, "notizia ha", "notizie hanno")} più di 7 giorni, senza cuore e in nessun altro grafo: ${vecchie === 1 ? "sarà cancellata" : "saranno cancellate"} alla prossima pulizia.` : ""].filter(Boolean).join(" ");
    if (!confirm(`Togliere dal grafo ${cosa}? ${note}`)) return;
  }
  togliElementi({ notizie, sezioni, frecce });
}
// Canc (o Backspace) toglie la selezione, tranne mentre si scrive in un campo.
document.addEventListener("keydown", (e) => {
  if ((e.key === "Delete" || e.key === "Backspace") && !e.target.closest("input, textarea, select, [contenteditable]")) { e.preventDefault(); togliSelezione(); }
});

/* ---------- Riquadro laterale ---------- */
const solo = () => (fuoriCasa ? ' disabled title="Si fa solo dal PC"' : "");
const notaSolo = () => (fuoriCasa ? '<p class="solo-pc">Da fuori casa si aggiunge e si modifica; togliere si fa solo dal PC.</p>' : "");
const testa = (tipo) => `<div class="pannello-testa"><span class="tipo">${tipo}</span><button type="button" class="bottone-icona" data-azione="chiudi" aria-label="Chiudi">${ic("chiudi")}</button></div>`;
const opzioniSezioni = (scelta, escluse = []) =>
  sezioniInOrdine().filter((s) => !escluse.includes(s.id))
    .map((s) => `<option value="${s.id}"${s.id === scelta ? " selected" : ""}>${"  ".repeat(profondita(s))}${esc(s.titolo)}</option>`).join("");

function pannello() {
  const p = document.getElementById("pannello");
  const prima = p.hidden;
  p.hidden = !selezione;
  if (prima !== p.hidden) cy.resize();  // la tela si allarga o si stringe con il riquadro
  if (!selezione) return;
  const s = selezione;
  if (s.tipo === "notizia") {
    const n = notizia(s.id), nel = G.notizie.find((x) => x.id === s.id);
    const frecce = G.collegamenti.filter((c) => c.da === s.id || c.a === s.id);
    p.innerHTML = `${testa("Notizia")}
      <h2>${esc(n.titolo)}</h2>
      <div class="n-meta">${ic(n.icona)}<span>${esc(n.tipo_nome)}</span>·<span>${esc(n.fonte)}</span>·<span>${esc(n.data)}</span></div>
      ${n.vecchia ? '<p class="nota">Ha più di 7 giorni e non ha il cuore: resta perché è in questo grafo.</p>' : ""}
      <a class="link" href="/notizie/${numero(s.id)}">Apri la notizia</a>
      <h3>Note</h3>
      <div id="note-notizia"></div>
      <h3>Sezione</h3>
      <select class="selettore" data-campo="sezione" aria-label="Sezione della notizia"><option value="">Nessuna, sotto la radice</option>${opzioniSezioni(nel.sezione)}</select>
      <h3>Frecce</h3>
      ${frecce.length ? `<ul class="collegamenti">${frecce.map((c) => {
        const esce = c.da === s.id, altra = notizia(esce ? c.a : c.da);
        return `<li><span class="verso" title="${esce ? "esce verso" : "arriva da"}">${esce ? "→" : "←"}</span><span class="chi" title="${esc(altra.titolo)}">${esc(altra.titolo)}</span>${c.etichetta ? `<span class="etichetta">${esc(c.etichetta)}</span>` : ""}<button type="button" class="bottone-icona" data-azione="togli-freccia" data-id="${c.id}" aria-label="Togli la freccia"${solo()}>${ic("chiudi")}</button></li>`;
      }).join("")}</ul>` : '<p class="vuota">Nessuna freccia.</p>'}
      <p class="vuota" style="margin-top:10px">Per una freccia nuova trascina da uno dei pallini al centro dei lati della notizia e rilascia su un lato di un'altra notizia.</p>
      <div class="pannello-azioni"><button type="button" class="bottone pericolo piccolo" data-azione="togli-notizia"${solo()}>${ic("cestino")}Togli dal grafo</button></div>${notaSolo()}`;
    mettiNota(document.getElementById("note-notizia"), s.id);
  } else if (s.tipo === "sezione") {
    const x = sezione(s.id);
    const notizie = G.notizie.filter((n) => n.sezione === s.id).length, sotto = G.sezioni.filter((y) => y.genitore === s.id).length;
    p.innerHTML = `${testa("Sezione")}
      <h3>Titolo</h3><input class="campo" data-campo="titolo" maxlength="${DATI.massimo_titolo}" value="${esc(x.titolo)}" aria-label="Titolo della sezione">
      <h3>Colore</h3><div class="colori">${COLORI.map((c) => `<button type="button" data-colore="${c}" style="background:${c}" aria-label="Colore ${c}" aria-pressed="${c === x.colore}"></button>`).join("")}</div>
      <h3>Contenuta in</h3>
      <select class="selettore" data-campo="genitore" aria-label="Sezione che la contiene"><option value="">La radice del grafo</option>${opzioniSezioni(x.genitore, [s.id, ...discendenti(s.id)])}</select>
      <p class="vuota" style="margin-top:10px">${notizie} ${notizie === 1 ? "notizia" : "notizie"}, ${sotto} ${sotto === 1 ? "sottosezione" : "sottosezioni"}. Per aggiungerne una, tieni selezionata la sezione e cerca la notizia in alto.</p>
      <div class="pannello-azioni"><button type="button" class="bottone pericolo piccolo" data-azione="elimina-sezione"${solo()}>${ic("cestino")}Elimina la sezione</button></div>
      <p class="solo-pc">Il contenuto passa a «${esc(nomeSezione(x.genitore))}», le frecce restano.</p>${notaSolo()}`;
  } else if (s.tipo === "radice") {
    p.innerHTML = `${testa("Grafo")}
      <h3>Nome</h3><input class="campo" data-campo="nome" maxlength="200" value="${esc(G.nome)}" aria-label="Nome del grafo">
      <p class="vuota" style="margin-top:10px">${G.notizie.length} notizie, ${G.sezioni.length} sezioni, ${G.collegamenti.length} frecce.</p>
      <div class="pannello-azioni"><button type="button" class="bottone pericolo piccolo" data-azione="elimina-grafo"${solo()}>${ic("cestino")}Elimina il grafo</button></div>${notaSolo()}`;
  } else if (s.tipo === "multipla") {
    const tipoDi = (id) => cy.getElementById(id).data("tipo");
    const notizie = s.nodi.filter((id) => tipoDi(id) === "notizia").length, sezioni = s.nodi.filter((id) => tipoDi(id) === "sezione").length;
    const cosa = [notizie && plurale(notizie, "notizia", "notizie"), sezioni && plurale(sezioni, "sezione", "sezioni"), s.frecce.length && plurale(s.frecce.length, "freccia", "frecce")].filter(Boolean).join(", ");
    p.innerHTML = `${testa("Selezione")}
      <h2>${cosa}</h2>
      ${s.nodi.includes("radice") ? '<p class="vuota">C\'è anche la radice: si sposta con gli altri, ma non si toglie da qui.</p>' : ""}
      <p class="vuota" style="margin-top:10px">Trascina uno degli elementi selezionati per spostarli tutti. Maiusc o Ctrl + clic aggiunge o toglie un elemento; un riquadro tracciato con Maiusc aggiunge quelli dentro.</p>
      ${notizie || sezioni || s.frecce.length ? `<div class="pannello-azioni"><button type="button" class="bottone pericolo piccolo" data-azione="togli-selezione"${solo()}>${ic("cestino")}Togli dal grafo</button></div>
      <p class="solo-pc">Anche con il tasto Canc. Il contenuto non selezionato delle sezioni passa alla sezione sopra.</p>` : ""}${notaSolo()}`;
  } else {
    const c = G.collegamenti.find((x) => x.id === s.id);
    p.innerHTML = `${testa("Freccia")}
      <h3>Da</h3><p class="vuota">${esc(notizia(c.da).titolo)}</p>
      <h3>A</h3><p class="vuota">${esc(notizia(c.a).titolo)}</p>
      <h3>Etichetta</h3><input class="campo" data-campo="etichetta" maxlength="${DATI.massima_etichetta}" value="${esc(c.etichetta)}" placeholder="Facoltativa, es. approfondisce" aria-label="Etichetta della freccia">
      <p class="vuota" style="margin-top:6px">Si vede solo dove la freccia ha spazio.</p>
      <h3>Percorso</h3>
      <p class="vuota">Trascina un tratto della freccia per spostarlo. Trascina un'estremità su un altro lato per cambiarlo.</p>
      ${tratti()[c.id] ? `<p style="margin:8px 0 0"><button type="button" class="bottone secondario piccolo" data-azione="automatico">Percorso automatico</button></p>` : ""}
      <div class="pannello-azioni"><button type="button" class="bottone pericolo piccolo" data-azione="togli-freccia" data-id="${c.id}"${solo()}>${ic("cestino")}Togli la freccia</button></div>${notaSolo()}`;
  }
}

// Nota della notizia (GRA-15): lo stesso editor della pagina della notizia (static/note.js), dal modello nella pagina.
function mettiNota(dove, id) {
  dove.replaceChildren(document.getElementById("modello-nota").content.cloneNode(true));
  const box = dove.querySelector(".note"), testo = box.querySelector(".note-testo");
  box.dataset.notizia = numero(id);
  testo.innerHTML = notizia(id).nota;  // già ripulita dal server
  // La copia della pagina segue quello che si scrive (anche i comandi della barra mandano "input"): riaprendo il
  // riquadro c'è la nota nuova anche se il salvataggio non ha ancora risposto.
  testo.addEventListener("input", () => { notizia(id).nota = testo.innerHTML; });
  editorNota(box);
}

const pannelloEl = document.getElementById("pannello");
// Mentre si scrive cambia solo il disegno; al server va quando il campo è finito (change), così un titolo
// cancellato per riscriverlo non è un errore.
pannelloEl.addEventListener("input", (e) => {
  const campo = e.target.dataset.campo, val = e.target.value, s = selezione;
  if (campo === "titolo") { sezione(s.id).titolo = val; cy.getElementById(s.id).data({ label: val, w: suPari(val.length * 8 + 36) }); }
  else if (campo === "etichetta") G.collegamenti.find((c) => c.id === s.id).etichetta = val;
  else if (campo === "nome") { G.nome = val; cy.getElementById("radice").data({ label: val, w: suPari(val.length * 8.6 + 40) }); aggiornaTestata(); }
  else return;
  ridisegna();
});
pannelloEl.addEventListener("change", async (e) => {
  const campo = e.target.dataset.campo, s = selezione;
  const val = e.target.value || null;
  // Cambiando contenitore il nodo va spostato nel riquadro nuovo: nella vista a riquadri lo si ridispone.
  if (campo === "sezione") {
    await modifica(`notizie/${numero(s.id)}`, { sezione: val && numero(val) });
    delete G.posizioni.riquadri[s.id];
  } else if (campo === "genitore") {
    await modifica(`sezioni/${numero(s.id)}`, { genitore: val && numero(val) });
    for (const f of [s.id, ...discendenti(s.id)]) delete G.posizioni.riquadri[f];
  } else if (campo === "titolo") { await modifica(`sezioni/${numero(s.id)}`, { titolo: e.target.value }); return; }
  else if (campo === "etichetta") { await modifica(`collegamenti/${numero(s.id)}`, { etichetta: e.target.value }); return; }
  else if (campo === "nome") { await manda("rinomina", new URLSearchParams({ nome: e.target.value })); return; }
  else return;
  salva(); disegna(); pannello();
});
pannelloEl.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const s = selezione;
  if (b.dataset.colore) {
    await modifica(`sezioni/${numero(s.id)}`, { colore: b.dataset.colore });
    cy.getElementById(s.id).data("colore", b.dataset.colore); pannello(); return;
  }
  switch (b.dataset.azione) {
    case "chiudi": seleziona(null); break;
    case "automatico": delete tratti()[s.id]; salva(); ridisegna(); pannello(); break;
    case "togli-freccia":
      await modifica("togli", { collegamenti: [numero(b.dataset.id)] });
      if (s.tipo === "collegamento") selezione = null;
      disegna(); pannello(); break;
    case "togli-notizia": case "elimina-sezione": case "togli-selezione": togliSelezione(); break;
    case "elimina-grafo":
      if (confirm(`Eliminare il grafo «${G.nome}»? Le notizie restano; quelle senza cuore e in nessun altro grafo tornano alla regola dei 7 giorni e le più vecchie saranno cancellate alla prossima pulizia.`)) {
        clearTimeout(attesaSalva); attesaSalva = 0;
        await manda("elimina", new URLSearchParams());
        location.href = "/grafi";
      }
      break;
  }
});

/* ---------- Testata: visualizzazione, Riordina, Nuova sezione, ricerca ---------- */
function aggiornaTestata() {
  document.getElementById("nome").textContent = G.nome;
  document.title = `${G.nome} · Gradiens`;
  document.querySelectorAll("[data-vista]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.vista === G.visualizzazione));
}
document.querySelectorAll("[data-vista]").forEach((b) => b.onclick = () => {
  if (G.visualizzazione === b.dataset.vista) return;
  G.visualizzazione = b.dataset.vista;
  manda("visualizzazione", { vista: G.visualizzazione });
  disegna({ adatta: true });
});
document.getElementById("riordina").onclick = () => {
  const manuali = Object.values(posizioni()).filter((p) => p.fissa).length + Object.keys(tratti()).length;
  const vista = G.visualizzazione === "riquadri" ? "a riquadri" : "a nodi";
  if (manuali && !confirm(`Riordinare tutto il grafo? Nella visualizzazione ${vista} si perdono le posizioni scelte a mano, i lati delle frecce e i tratti spostati.`)) return;
  disponi({ tutto: true });
};
document.getElementById("rinomina").onclick = () => { seleziona({ tipo: "radice", id: "radice" }); document.querySelector('[data-campo="nome"]').select(); };
document.getElementById("nuova-sezione").onclick = async () => {
  const genitore = selezione?.tipo === "sezione" ? numero(selezione.id) : null;
  const prima = new Set(G.sezioni.map((x) => x.id));
  await modifica("sezioni", { genitore });
  const s = G.sezioni.find((x) => !prima.has(x.id));
  disegna();
  seleziona({ tipo: "sezione", id: s.id });
  document.querySelector('[data-campo="titolo"]').select();
};

// GRA-07: ricerca tra le notizie che esistono ancora e non sono già in questo grafo.
const cerca_ = document.getElementById("cerca"), risultati = document.getElementById("risultati");
let ricerca = 0;
async function mostraRisultati() {
  const mia = ++ricerca;
  const risposta = await fetch(`/grafi/${G.id}/cerca?q=${encodeURIComponent(cerca_.value.trim())}`);
  const trovate = risposta.ok ? await risposta.json() : [];
  if (mia !== ricerca) return;  // è già partita una ricerca più recente
  const dove = selezione?.tipo === "sezione" ? `nella sezione «${esc(sezione(selezione.id).titolo)}»` : "sotto la radice";
  risultati.innerHTML = `<li class="vuoto">Si aggiunge ${dove}</li>` + (trovate.length
    ? trovate.map((n) => `<li><button type="button" data-id="${n.id}"><strong>${esc(n.titolo)}</strong><span class="n-meta">${ic(n.icona)}<span>${esc(n.fonte)}</span>·<span>${esc(n.data)}</span></span></button></li>`).join("")
    : '<li class="vuoto">Nessuna notizia trovata tra gli ultimi 7 giorni, l\'archivio e gli altri grafi.</li>');
  risultati.hidden = false;
}
function chiudiRisultati() { risultati.hidden = true; }
cerca_.addEventListener("focus", mostraRisultati);
cerca_.addEventListener("input", mostraRisultati);
document.addEventListener("click", (e) => { if (!e.target.closest(".cerca-notizie")) chiudiRisultati(); });
risultati.addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-id]"); if (!b) return;
  const sez = selezione?.tipo === "sezione" ? numero(selezione.id) : null;
  await modifica("notizie", { notizia: numero(b.dataset.id), sezione: sez });
  cerca_.value = ""; chiudiRisultati(); disegna();
  seleziona({ tipo: "notizia", id: b.dataset.id });
});

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => cy.style(stile()));

disegna({ adatta: true });
aggiornaVista();
