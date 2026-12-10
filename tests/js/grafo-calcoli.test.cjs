// Test dei calcoli della pagina del grafo (ADR 0014): `node --test tests/js/`, lanciato anche da
// tests/dashboard/test_grafo_js.py. Solo moduli di Node, niente pacchetti da installare.
const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");

const C = require(path.join(__dirname, "../../src/gradiens/dashboard/static/grafo-calcoli.js"));
const { CELLA } = C;

const NOTIZIA = { w: 10 * CELLA, h: 4 * CELLA };  // 200 x 80, come una notizia di due righe
const SEZIONE = { w: 6 * CELLA, h: 2 * CELLA };
const grafo = ({ sezioni = [], notizie = [], collegamenti = [] }) => ({ sezioni, notizie, collegamenti });
// Misure: radice e sezioni come nodi stretti, notizie tutte uguali.
const misureDi = (g) => Object.fromEntries([["radice", { w: 12 * CELLA, h: 2 * CELLA }], ...g.sezioni.map((s) => [s.id, SEZIONE]), ...g.notizie.map((n) => [n.id, NOTIZIA])]);
const rett = (p, m) => ({ ...p, ...m });
const sullaGriglia = (v) => v % CELLA === 0;

function senzaSovrapposizioni(pos, misure) {
  const ids = Object.keys(pos);
  for (const a of ids) for (const b of ids) {
    if (a < b) assert.equal(C.scontra(rett(pos[a], misure[a]), [rett(pos[b], misure[b])]), false, `${a} tocca ${b}`);
  }
}
function adAngoloRetto(pts) {
  for (let i = 1; i < pts.length; i++) assert.ok(pts[i - 1].x === pts[i].x || pts[i - 1].y === pts[i].y, `tratto obliquo ${i}`);
}

test("figli: prima le sottosezioni, poi le notizie", () => {
  const g = grafo({ sezioni: [{ id: "s1", genitore: null }, { id: "s2", genitore: "s1" }], notizie: [{ id: "n1", sezione: null }, { id: "n2", sezione: "s1" }] });
  assert.deepEqual(C.figli(g, "radice"), ["s1", "n1"]);
  assert.deepEqual(C.figli(g, "s1"), ["s2", "n2"]);
  assert.deepEqual(C.figli(g, "s2"), []);
});

test("riquadri: notizie collegate in colonne nel verso delle frecce, quelle sole sotto", () => {
  const g = grafo({ notizie: [{ id: "a" }, { id: "b" }, { id: "c" }], collegamenti: [{ id: "c1", da: "a", a: "b" }] });
  const pos = C.riquadri(g, misureDi(g));
  assert.deepEqual(pos.a, { x: 100, y: 40 });
  assert.deepEqual(pos.b, { x: 200 + 4 * CELLA + 100, y: 40 });  // una colonna dopo, a quattro quadrati
  assert.deepEqual(pos.c, { x: 100, y: 80 + 2 * CELLA + 40 });   // sotto, a due quadrati
  for (const p of Object.values(pos)) assert.ok(sullaGriglia(p.x) && sullaGriglia(p.y));
});

test("riquadri: il contenuto di una sezione sta dentro il suo riquadro, con il margine", () => {
  const g = grafo({ sezioni: [{ id: "s1", genitore: null }], notizie: [{ id: "n1", sezione: "s1" }, { id: "n2", sezione: null }] });
  const pos = C.riquadri(g, misureDi(g));
  assert.equal(pos.s1, undefined);  // un riquadro non ha posizione: segue il contenuto
  assert.deepEqual(pos.n1, { x: 2 * CELLA + 100, y: 2 * CELLA + 40 });
  // La sezione conta come un elemento largo quanto il riquadro (200 + 2 margini) nella griglia degli elementi soli.
  assert.equal(pos.n2.x, 280 + 2 * CELLA + 140);
});

test("riquadri: un ciclo di frecce non blocca la disposizione", () => {
  const g = grafo({ notizie: [{ id: "a" }, { id: "b" }], collegamenti: [{ id: "c1", da: "a", a: "b" }, { id: "c2", da: "b", a: "a" }] });
  const pos = C.riquadri(g, misureDi(g));
  assert.equal(pos.a.y, pos.b.y);
  assert.notEqual(pos.a.x, pos.b.x);
});

test("disponiRiquadri: i nodi fissati restano, i nuovi scendono finché non trovano posto", () => {
  const g = grafo({ notizie: [{ id: "a" }, { id: "b" }, { id: "c" }], collegamenti: [{ id: "c1", da: "a", a: "b" }] });
  const misure = misureDi(g);
  const ideale = C.riquadri(g, misure);
  // L'utente ha spostato a mano "a" proprio dove andrebbe "c".
  const pos = { a: { ...ideale.c, fissa: true } };
  const nuove = C.disponiRiquadri(g, misure, pos, ["a", "b", "c"]);
  assert.deepEqual(nuove.a, { ...ideale.c, fissa: true });
  assert.deepEqual(nuove.b, { ...ideale.b, fissa: false });
  assert.equal(nuove.c.x, ideale.c.x);
  assert.ok(nuove.c.y > ideale.c.y && (nuove.c.y - ideale.c.y) % (2 * CELLA) === 0);
  senzaSovrapposizioni(nuove, misure);
});

test("albero: radice a sinistra, un livello per colonna, il genitore a metà dei figli", () => {
  const g = grafo({ sezioni: [{ id: "s1", genitore: null }], notizie: [{ id: "a", sezione: "s1" }, { id: "b", sezione: "s1" }, { id: "c", sezione: null }] });
  const misure = misureDi(g);
  const { pos, padre } = C.albero(g, misure);
  assert.deepEqual(padre, { s1: "radice", a: "s1", b: "s1", c: "radice" });
  assert.ok(pos.radice.x < pos.s1.x && pos.s1.x < pos.a.x);
  assert.equal(pos.a.x, pos.b.x);
  assert.equal(pos.s1.y, C.snap((pos.a.y + pos.b.y) / 2));
  senzaSovrapposizioni(pos, misure);
});

test("disponiAlbero: tutto da capo senza posizioni; poi un nodo nuovo non sposta gli altri", () => {
  const g = grafo({ notizie: [{ id: "a", sezione: null }, { id: "b", sezione: null }] });
  const misure = misureDi(g);
  const prima = C.disponiAlbero(g, misure, {});
  assert.deepEqual(Object.keys(prima).sort(), ["a", "b", "radice"]);
  const spostata = { ...prima, a: { x: prima.a.x, y: prima.a.y + 20 * CELLA, fissa: true } };
  g.notizie.push({ id: "c", sezione: null });
  const dopo = C.disponiAlbero(g, misureDi(g), spostata);
  for (const id of ["radice", "a", "b"]) assert.deepEqual(dopo[id], spostata[id]);
  assert.equal(dopo.c.x, prima.a.x);  // nella colonna dei fratelli
  senzaSovrapposizioni(dopo, misureDi(g));
});

test("latiFra: lati che si guardano; un lato già usato passa all'altro asse se i nodi non sono allineati", () => {
  assert.deepEqual(C.latiFra({ x: 0, y: 0 }, { x: 400, y: 0 }, "a", "b"), { da: "e", a: "w" });
  assert.deepEqual(C.latiFra({ x: 0, y: 0 }, { x: 0, y: -400 }, "a", "b"), { da: "n", a: "s" });
  assert.deepEqual(C.latiFra({ x: 0, y: 0 }, { x: 400, y: 200 }, "a", "b", new Set(["ae"])), { da: "s", a: "w" });
  assert.deepEqual(C.latiFra({ x: 0, y: 0 }, { x: 400, y: 0 }, "a", "b", new Set(["ae"])), { da: "e", a: "w" });  // allineati
});

test("percorso: dritto, a gomito, intorno a un nodo che sta in mezzo", () => {
  const porta = (p, m, lato) => C.portePer(p, m)[lato];
  const A = { x: 100, y: 40 }, B = { x: 500, y: 40 };
  assert.deepEqual(C.percorso([], porta(A, NOTIZIA, "e"), "e", porta(B, NOTIZIA, "w"), "w"), [{ x: 200, y: 40 }, { x: 400, y: 40 }]);

  const gomito = C.percorso([], porta(A, NOTIZIA, "e"), "e", porta({ x: 500, y: 240 }, NOTIZIA, "w"), "w");
  adAngoloRetto(gomito);
  assert.equal(gomito.length, 4);

  // Un nodo fra A e B: il percorso non ci passa dentro.
  const ost = [{ x1: 260, y1: -60, x2: 340, y2: 140 }];
  const giro = C.percorso(ost, porta(A, NOTIZIA, "e"), "e", porta(B, NOTIZIA, "w"), "w");
  adAngoloRetto(giro);
  for (let i = 1; i < giro.length; i++) assert.ok(C.libero(ost, giro[i - 1], giro[i]), `il tratto ${i} attraversa il nodo`);
  assert.deepEqual(giro.at(-1), { x: 400, y: 40 });
});

test("percorso: passa per i tratti spostati a mano restando ad angolo retto", () => {
  const pts = C.percorso([], { x: 200, y: 40 }, "e", { x: 400, y: 200 }, "w", [{ x: 300, y: 120 }]);
  adAngoloRetto(pts);
  // Il punto sta su un tratto (semplifica toglie i punti in mezzo a un tratto dritto).
  const sulTratto = (P, A, B) => P.x >= Math.min(A.x, B.x) && P.x <= Math.max(A.x, B.x) && P.y >= Math.min(A.y, B.y) && P.y <= Math.max(A.y, B.y);
  assert.ok(pts.some((_, i) => i && sulTratto({ x: 300, y: 120 }, pts[i - 1], pts[i])));
  assert.deepEqual([pts[0], pts.at(-1)], [{ x: 200, y: 40 }, { x: 400, y: 200 }]);
});

test("semplifica: via i punti doppi e quelli in mezzo a un tratto dritto", () => {
  assert.deepEqual(C.semplifica([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 20, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 20 }]), [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 20 }]);
});

test("postoEtichetta: al centro del tratto orizzontale più lungo, o niente se non c'è spazio", () => {
  const pts = [{ x: 0, y: 0 }, { x: 0, y: 300 }, { x: 200, y: 300 }, { x: 200, y: 400 }];
  assert.deepEqual(C.postoEtichetta(pts, 60), { x: 100, y: 300, w: 60, h: 18 });
  assert.equal(C.postoEtichetta([{ x: 0, y: 0 }, { x: 40, y: 0 }], 60), null);
});
