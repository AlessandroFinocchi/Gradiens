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

// Due sezioni, la seconda con due sottosezioni, e due notizie direttamente sotto la radice.
const esempio = () => grafo({
  sezioni: [{ id: "s1", genitore: null }, { id: "s2", genitore: null }, { id: "s21", genitore: "s2" }, { id: "s22", genitore: "s2" }],
  notizie: [["a", "s1"], ["b", "s1"], ["c", "s21"], ["d", "s21"], ["e", "s21"], ["f", "s22"], ["g", null], ["h", null]].map(([id, sezione]) => ({ id, sezione })),
});
const ostacoliDi = (pos, misure) => Object.keys(pos).map((id) => ({ x1: pos[id].x - misure[id].w / 2, x2: pos[id].x + misure[id].w / 2, y1: pos[id].y - misure[id].h / 2, y2: pos[id].y + misure[id].h / 2 }));
const bordoSinistro = (pos, misure, id) => pos[id].x - misure[id].w / 2;

test("albero: le notizie di una sezione in fila sotto di lei, rientrate, e la radice fra le righe", () => {
  const g = esempio(), misure = misureDi(g), pos = C.albero(g, misure);
  for (const [s, notizie] of [["s1", ["a", "b"]], ["s21", ["c", "d", "e"]], ["s22", ["f"]]]) {
    assert.equal(bordoSinistro(pos, misure, notizie[0]), pos[s].x + 4 * CELLA);
    notizie.forEach((n, i) => {
      assert.equal(pos[n].y, pos[notizie[0]].y);
      assert.ok(pos[n].y > pos[s].y);
      if (i) assert.equal(pos[n].x - pos[notizie[i - 1]].x, NOTIZIA.w + 2 * CELLA);
    });
  }
  assert.equal(bordoSinistro(pos, misure, "s21"), bordoSinistro(pos, misure, "s22"));
  assert.ok(pos.s1.y < pos.radice.y && pos.radice.y < pos.s2.y && pos.s2.y < pos.s21.y && pos.s21.y < pos.s22.y && pos.s22.y < pos.g.y);
  for (const p of Object.values(pos)) assert.ok(sullaGriglia(p.x) && sullaGriglia(p.y));
  senzaSovrapposizioni(pos, misure);
});

test("appartenenze: dal lato di sotto (o di sopra, dalla radice) a quello sinistro con una curva, poi da notizia a notizia", () => {
  const g = esempio(), misure = misureDi(g), pos = C.albero(g, misure), ost = ostacoliDi(pos, misure);
  const frecce = C.appartenenze(g, misure, pos);
  assert.deepEqual(frecce.map((f) => `${f.da}${f.lati.da}>${f.a}${f.lati.a}`).sort(), [
    "ae>bw", "ce>dw", "de>ew", "ge>hw", "radicen>s1w", "radices>gw", "radices>s2w", "s1s>aw", "s21s>cw", "s22s>fw", "s2s>s21w", "s2s>s22w",
  ].sort());
  for (const { da, a, lati } of frecce) {
    const pts = C.percorso(ost, C.portePer(pos[da], misure[da])[lati.da], lati.da, C.portePer(pos[a], misure[a])[lati.a], lati.a);
    adAngoloRetto(pts);
    assert.equal(pts.length, lati.da === "e" ? 2 : 3, `${da} > ${a}`);
  }
});

test("appartenenze: una notizia spostata a mano fuori dalla riga riceve la sua freccia; niente doppioni con le frecce dell'utente", () => {
  const g = esempio(), misure = misureDi(g), pos = C.albero(g, misure);
  pos.d = { x: pos.d.x, y: pos.f.y + 20 * CELLA };
  g.collegamenti.push({ id: "c1", da: "b", a: "a" });
  const coppie = C.appartenenze(g, misure, pos).map((f) => `${f.da}>${f.a}`);
  assert.ok(coppie.includes("s21>c") && coppie.includes("c>e") && coppie.includes("s21>d"));
  assert.ok(coppie.includes("s1>a") && !coppie.includes("a>b"));
});

test("disponiAlbero: un nodo nuovo entra nella riga della sua sezione; quelli spostati a mano restano dove sono", () => {
  const g = esempio(), misure = misureDi(g);
  const prima = C.disponiAlbero(g, misure, {});
  assert.deepEqual(Object.fromEntries(Object.entries(prima).map(([id, { x, y }]) => [id, { x, y }])), C.albero(g, misure));
  // L'utente porta la sezione s1 in basso e "f" sopra il posto di "a": il contenuto di s1 la segue.
  const s1 = { x: prima.s1.x, y: prima.s1.y + 60 * CELLA, fissa: true }, f = { x: prima.a.x, y: prima.a.y + 60 * CELLA, fissa: true };
  g.notizie.push({ id: "n", sezione: "s1" });
  const m = misureDi(g), dopo = C.disponiAlbero(g, m, { ...prima, s1, f });
  assert.deepEqual([dopo.s1, dopo.f], [s1, f]);
  assert.equal(dopo.a.x, prima.a.x);
  assert.ok(dopo.a.y > f.y && dopo.b.y === dopo.a.y && dopo.n.y === dopo.a.y);  // la riga scende tutta insieme
  assert.equal(dopo.n.x - dopo.b.x, NOTIZIA.w + 2 * CELLA);
  senzaSovrapposizioni(dopo, m);
});

test("latiNellaRiga: sotto la riga solo se fra le due notizie ce n'è un'altra", () => {
  const g = esempio(), misure = misureDi(g), pos = C.albero(g, misure), ost = ostacoliDi(pos, misure);
  const lati = (a, b) => C.latiNellaRiga(ost, pos[a], misure[a], pos[b], misure[b]);
  assert.deepEqual([lati("c", "e"), lati("e", "c")], [{ da: "s", a: "s" }, { da: "s", a: "s" }]);
  assert.deepEqual([lati("c", "d"), lati("c", "f")], [null, null]);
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
