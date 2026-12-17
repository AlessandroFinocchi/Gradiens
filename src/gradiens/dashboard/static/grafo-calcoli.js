// Calcoli della pagina del grafo (ADR 0014): disposizioni (GRA-06), lati automatici e percorsi delle frecce (GRA-03,
// GRA-12), come funzioni pure. La pagina carica questo file prima di grafo.js; i test lo provano con `node --test`
// (tests/js/). Le funzioni ricevono tutto come argomento, senza leggere Cytoscape né la pagina:
// - struttura `g`, come G di grafo.js: { sezioni: [{ id, genitore }], notizie: [{ id, sezione }], collegamenti: [{ id, da, a }] }
// - `misure`: { id: { w, h } } di ogni nodo; posizioni: { id: { x, y } }, centri dei nodi.

/* ---------- Griglia (GRA-13) ---------- */
// I nodi sono larghi e alti un numero pari di quadrati e il loro centro cade su un incrocio della griglia: così i
// bordi stanno sulle linee e il centro di ogni lato, da cui partono le frecce, è un incrocio.
const CELLA = 20;
const snap = (v) => Math.round(v / CELLA) * CELLA;
const suPari = (v) => Math.ceil(v / (2 * CELLA)) * 2 * CELLA;

// Contenuto di un contenitore ("radice" o id di sezione): prima le sottosezioni, poi le notizie.
const chiave = (id) => (id === "radice" ? null : id);
const figli = (g, id) => [
  ...g.sezioni.filter((s) => (s.genitore || null) === chiave(id)).map((s) => s.id),
  ...g.notizie.filter((n) => (n.sezione || null) === chiave(id)).map((n) => n.id),
];

// Fra due nodi resta sempre almeno un quadrato: se si toccassero, fra i due lati affacciati non ci sarebbe posto per
// una freccia. r e altri: { x, y, w, h }.
const scontra = (r, altri) =>
  altri.some((q) => Math.abs(r.x - q.x) < (r.w + q.w) / 2 + CELLA && Math.abs(r.y - q.y) < (r.h + q.h) / 2 + CELLA);

/* ---------- Disposizione a riquadri ---------- */
// Disposizione compatta della vista a riquadri, dall'interno verso l'esterno: in ogni contenitore (radice o sezione)
// gli elementi collegati da frecce vanno in colonne da sinistra a destra nel verso delle frecce (ogni elemento una
// colonna dopo quelli da cui riceve frecce), ogni colonna centrata in altezza e ordinata come i vicini della colonna
// prima; gli elementi senza frecce vanno sotto, in una griglia quasi quadrata. Una sottosezione conta come un unico
// elemento grande quanto il suo riquadro. Larghezze, altezze e distanze sono multipli di due quadrati.
// Restituisce le posizioni dei nodi senza contenuto (notizie e sezioni vuote): i riquadri le seguono.
function riquadri(g, misure) {
  const MARGINE = 2 * CELLA, SPAZIO = 2 * CELLA, TRA_COLONNE = 4 * CELLA;
  const padre = (id) => {
    const s = g.sezioni.find((x) => x.id === id);
    if (s) return s.genitore || "radice";
    const n = g.notizie.find((x) => x.id === id);
    return n ? n.sezione || "radice" : null;
  };
  // L'elemento del contenitore C che contiene x (x stesso, o la sottosezione di C in cui sta).
  const voceIn = (C, x) => { let v = x; while (v && v !== "radice" && padre(v) !== C) v = padre(v); return v && v !== "radice" ? v : null; };
  const ingombri = {}, rel = {};
  function misura(C) {
    const voci = figli(g, C);
    for (const v of voci) {
      const dentro = figli(g, v).length ? misura(v) : null;
      ingombri[v] = dentro ? { w: dentro.w + 2 * MARGINE, h: dentro.h + 2 * MARGINE, riquadro: true } : { ...misure[v], riquadro: false };
    }
    const uscite = new Map(voci.map((v) => [v, new Set()])), entrate = new Map(voci.map((v) => [v, new Set()]));
    for (const c of g.collegamenti) {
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
    const altezza = (col) => col.reduce((s, v) => s + ingombri[v].h, 0) + SPAZIO * (col.length - 1);
    const H = Math.max(0, ...cols.map(altezza));
    let x = 0;
    for (const col of cols) {
      const w = Math.max(...col.map((v) => ingombri[v].w));
      let y = (H - altezza(col)) / 2;
      for (const v of col) { rel[v] = { x: x + (w - ingombri[v].w) / 2, y }; y += ingombri[v].h + SPAZIO; }
      x += w + TRA_COLONNE;
    }
    let larghezza = cols.length ? x - TRA_COLONNE : 0, alto = H;
    if (sole.length) {
      const n = Math.ceil(Math.sqrt(sole.length)), cw = Math.max(...sole.map((v) => ingombri[v].w)), ch = Math.max(...sole.map((v) => ingombri[v].h));
      const y0 = cols.length ? H + SPAZIO : 0;
      sole.forEach((v, i) => { rel[v] = { x: (i % n) * (cw + SPAZIO) + (cw - ingombri[v].w) / 2, y: y0 + Math.floor(i / n) * (ch + SPAZIO) + (ch - ingombri[v].h) / 2 }; });
      larghezza = Math.max(larghezza, n * cw + (n - 1) * SPAZIO);
      alto = y0 + Math.ceil(sole.length / n) * (ch + SPAZIO) - SPAZIO;
    }
    return { w: larghezza, h: alto };
  }
  misura("radice");
  const pos = {};
  (function posa(C, ox, oy) {
    for (const v of figli(g, C)) {
      const r = rel[v], m = ingombri[v], x = ox + r.x, y = oy + r.y;
      if (m.riquadro) posa(v, x + MARGINE, y + MARGINE); else pos[v] = { x: x + m.w / 2, y: y + m.h / 2 };
    }
  })("radice", 0, 0);
  return pos;
}

// Vista a riquadri: i nodi `foglie` spostati a mano (fissa) restano dove sono, gli altri prendono il posto della
// disposizione compatta e, se lì c'è già un nodo, scendono di due quadrati alla volta. Restituisce { id: { x, y, fissa } }.
function disponiRiquadri(g, misure, pos, foglie) {
  const ideale = riquadri(g, misure), messi = [], nuove = {};
  for (const id of [...foglie.filter((f) => pos[f]?.fissa), ...foglie.filter((f) => !pos[f]?.fissa)]) {
    const fissa = pos[id]?.fissa || false;
    const r = { ...(fissa ? { x: pos[id].x, y: pos[id].y } : ideale[id] || { x: 0, y: 0 }), ...misure[id] };
    while (!fissa && scontra(r, messi)) r.y += 2 * CELLA;
    messi.push(r);
    nuove[id] = { x: r.x, y: r.y, fissa };
  }
  return nuove;
}

/* ---------- Disposizione a nodi ---------- */
// Albero a rientri: sotto ogni nodo il suo contenuto, spostato a destra, in righe: una per ogni sottosezione (con sotto
// il suo contenuto), poi una con tutte le notizie in fila. La radice sta a sinistra, con una parte delle righe sopra e
// il resto sotto. Così dal centro di un nodo la freccia scende (o sale, dalla radice) in una colonna sempre libera.
const RIENTRO = 4 * CELLA;                        // dal centro di un nodo al lato sinistro del suo contenuto
const SOTTO = 2 * CELLA, TRA_RIGHE = 4 * CELLA;   // fra un nodo e la sua prima riga, e fra una riga e la successiva
const TRA_NOTIZIE = 2 * CELLA;
function righeDi(g, id) {
  const sezioni = new Set(g.sezioni.map((s) => s.id)), dentro = figli(g, id);
  const notizie = dentro.filter((f) => !sezioni.has(f));
  return [...dentro.filter((f) => sezioni.has(f)).map((s) => [s]), ...(notizie.length ? [notizie] : [])];
}
// Posizioni di tutti i nodi. Non dipende da niente altro che dai dati: stessi dati, stessa disposizione.
function albero(g, misure) {
  const pos = {};
  // Mettono un nodo, o una riga, con il contenuto sotto, dal punto in alto a sinistra; restituiscono dove finiscono in basso.
  function mettiNodo(id, x, y) {
    const { w, h } = misure[id];
    pos[id] = { x: x + w / 2, y: y + h / 2 };
    let fondo = y + h;
    righeDi(g, id).forEach((riga, i) => { fondo = mettiRiga(riga, pos[id].x + RIENTRO, fondo + (i ? TRA_RIGHE : SOTTO)); });
    return fondo;
  }
  function mettiRiga(riga, x, y) {
    let fondo = y;
    for (const id of riga) { fondo = Math.max(fondo, mettiNodo(id, x, y)); x += misure[id].w + TRA_NOTIZIE; }
    return fondo;
  }
  const { w, h } = misure.radice, x = w / 2 + RIENTRO, righe = righeDi(g, "radice");
  pos.radice = { x: w / 2, y: h / 2 };
  // Sopra la radice vanno le prime righe, quante ne servono perché le due parti siano alte il più possibile uguali.
  const altezze = righe.map((riga) => mettiRiga(riga, x, 0));
  const alte = (parte) => parte.reduce((s, a) => s + a + TRA_RIGHE, 0);
  const divario = (k) => Math.abs(alte(altezze.slice(0, k)) - alte(altezze.slice(k)));
  let sopra = 0;
  for (let k = 1; k <= righe.length; k++) if (divario(k) < divario(sopra)) sopra = k;
  let y = TRA_RIGHE - SOTTO - alte(altezze.slice(0, sopra));
  righe.forEach((riga, i) => {
    if (i === sopra) y = h + SOTTO;
    mettiRiga(riga, x, y);
    y += altezze[i] + TRA_RIGHE;
  });
  return pos;
}

// I nodi spostati a mano (fissa) restano dove sono; gli altri prendono il posto dell'albero rispetto al nodo che li
// contiene, quindi seguono una sezione spostata. Se lì c'è già un nodo, scendono di due quadrati alla volta, le notizie
// di una riga tutte insieme. Restituisce le posizioni di tutti i nodi, { id: { x, y, fissa } }.
function disponiAlbero(g, misure, pos) {
  const ideale = albero(g, misure), nuove = {}, messi = [];
  for (const id of Object.keys(ideale)) if (pos[id]?.fissa) { nuove[id] = pos[id]; messi.push({ ...pos[id], ...misure[id] }); }
  (function metti(riga, padre) {
    const dx = padre ? nuove[padre].x - ideale[padre].x : 0, dy = padre ? nuove[padre].y - ideale[padre].y : 0;
    const libere = riga.filter((id) => !nuove[id]);
    const posti = libere.map((id) => ({ x: ideale[id].x + dx, y: ideale[id].y + dy, ...misure[id] }));
    while (posti.some((r) => scontra(r, messi))) for (const r of posti) r.y += 2 * CELLA;
    messi.push(...posti);
    libere.forEach((id, i) => { nuove[id] = { x: posti[i].x, y: posti[i].y, fissa: false }; });
    for (const id of riga) for (const r of righeDi(g, id)) metti(r, id);
  })(["radice"], null);
  return nuove;
}

// Frecce di appartenenza, calcolate ogni volta dalle posizioni: [{ da, a, lati: { da, a } }]. Una per sottosezione e una
// per ogni riga di notizie della sezione, che arriva alla prima; le altre notizie della riga la ricevono da quella alla
// loro sinistra, tranne dove c'è già una freccia dell'utente fra le due.
function appartenenze(g, misure, pos) {
  const frecce = [];
  const collegate = (a, b) => g.collegamenti.some((c) => (c.da === a && c.a === b) || (c.da === b && c.a === a));
  for (const id of ["radice", ...g.sezioni.map((s) => s.id)]) {
    const righe = {};  // per altezza: le notizie spostate a mano fanno riga con quelle a cui sono allineate
    for (const riga of righeDi(g, id)) {
      const sezione = g.sezioni.some((s) => s.id === riga[0]);
      for (const f of riga) (righe[sezione ? f : pos[f].y] ??= []).push(f);
    }
    for (const riga of Object.values(righe)) {
      riga.sort((a, b) => pos[a].x - pos[b].x);
      frecce.push({ da: id, a: riga[0], lati: latiAppartenenza(pos[id], misure[id], pos[riga[0]], misure[riga[0]]) });
      for (let i = 1; i < riga.length; i++) if (!collegate(riga[i - 1], riga[i])) frecce.push({ da: riga[i - 1], a: riga[i], lati: { da: "e", a: "w" } });
    }
  }
  return frecce;
}
// Dal lato di sotto (o di sopra) al lato sinistro, con una sola curva, se il nodo d'arrivo sta abbastanza a destra e più
// in basso (o più in alto); altrimenti, dopo uno spostamento a mano, i lati che si guardano.
function latiAppartenenza(p, mp, q, mq) {
  const spazio = Math.abs(q.y - p.y) - mp.h / 2;
  if (q.x - mq.w / 2 - p.x >= 2 * CELLA && spazio >= CELLA) return { da: q.y > p.y ? "s" : "n", a: "w" };
  return latiFra(p, q);
}

/* ---------- Percorsi delle frecce (GRA-03, GRA-12) ---------- */
// Ogni freccia esce dal centro di un lato e arriva al centro di un lato, sempre ad angolo retto sulle linee della
// griglia, senza passare dentro i nodi.
const NORMALI = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
// Centri dei quattro lati di un nodo con centro p e misure m.
const portePer = (p, m) => ({ n: { x: p.x, y: p.y - m.h / 2 }, s: { x: p.x, y: p.y + m.h / 2 }, e: { x: p.x + m.w / 2, y: p.y }, w: { x: p.x - m.w / 2, y: p.y } });
// Lati che si guardano, sull'asse in cui i nodi (centri p e q) sono più distanti. Se un lato è già usato da un'altra
// freccia (usati: "id del nodo" + lato) si passa al lato dell'altro asse, purché i nodi non siano allineati su
// quell'asse: così due frecce non escono né entrano dallo stesso punto.
function latiFra(p, q, da, a, usati = new Set()) {
  const dx = q.x - p.x, dy = q.y - p.y;
  const oriz = { d: dx, lati: dx >= 0 ? ["e", "w"] : ["w", "e"] }, vert = { d: dy, lati: dy >= 0 ? ["s", "n"] : ["n", "s"] };
  const [primo, altro] = Math.abs(dx) >= Math.abs(dy) ? [oriz, vert] : [vert, oriz];
  const l = { da: primo.lati[0], a: primo.lati[1] };
  if (Math.abs(altro.d) >= CELLA) {
    if (usati.has(da + l.da)) l.da = altro.lati[0];
    if (usati.has(a + l.a)) l.a = altro.lati[1];
  }
  return l;
}
// Due notizie della stessa riga con altre in mezzo: la freccia passa sotto la riga, invece di girare intorno a ognuna.
function latiNellaRiga(ost, p, mp, q, mq) {
  if (p.y !== q.y) return null;
  const [a, ma, b, mb] = p.x < q.x ? [p, mp, q, mq] : [q, mq, p, mp];
  const A = { x: a.x + ma.w / 2 + CELLA, y: p.y }, B = { x: b.x - mb.w / 2 - CELLA, y: p.y };
  return A.x >= B.x || libero(ost, A, B) ? null : { da: "s", a: "s" };
}
// Ostacoli: rettangoli { x1, y1, x2, y2 } dei nodi.
const dentro = (ost, x, y) => ost.some((r) => x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2);
function libero(ost, A, B) {
  const passi = Math.round((Math.abs(B.x - A.x) + Math.abs(B.y - A.y)) / CELLA);
  for (let k = 0; k <= passi; k++) {
    const t = passi ? k / passi : 0;
    if (dentro(ost, A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t)) return false;
  }
  return true;
}
// Toglie i punti doppi e quelli in mezzo a un tratto dritto.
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
  return cercaPercorso(ost, S0, dS, T0, dT) || prove[0];
}
// A* sugli incroci della griglia; lo stato tiene la direzione, così ogni curva costa e il percorso ne fa poche.
const DIREZIONI = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const CURVA = 3;
function cercaPercorso(ost, S0, dS, T0, dT) {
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
// Percorso completo dalla porta Ps (sul lato latoDa) alla porta Pt (sul lato latoA). Con i tratti spostati a mano
// passa per quei punti, aggiungendo gli angoli che servono per restare ad angolo retto quando i nodi si spostano.
function percorso(ost, Ps, latoDa, Pt, latoA, manuali) {
  const dS = NORMALI[latoDa], dT = NORMALI[latoA];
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

// Etichetta (GRA-03), larga w: al centro del tratto più lungo, orizzontale se possibile; se nessun tratto ha spazio
// non si mostra (null).
function postoEtichetta(pts, w) {
  const h = 18;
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

// Per i test (Node); nel browser le funzioni restano globali per grafo.js.
if (typeof module === "object") {
  module.exports = { CELLA, snap, suPari, figli, scontra, riquadri, disponiRiquadri, albero, disponiAlbero, appartenenze, portePer, latiFra, latiNellaRiga, libero, semplifica, percorso, postoEtichetta };
}
