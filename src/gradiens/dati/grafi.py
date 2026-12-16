"""Grafi di notizie (PRD 8.1): elenco, pagina del grafo con le sue modifiche, grafi di una notizia e note (GRA-15).

Le regole sulla struttura (una notizia una volta per grafo, frecce dello stesso grafo) le controlla anche il database,
vedi `modelli.Collegamento`."""

import json
import math
from dataclasses import dataclass
from datetime import timedelta
from html import escape
from html.parser import HTMLParser

from sqlalchemy import func, or_, select
from sqlalchemy.exc import NoResultFound
from sqlalchemy.orm import Session

from gradiens.dati.impostazioni import ImpostazioneNonValida
from gradiens.dati.modelli import VISUALIZZAZIONI, Collegamento, Grafo, Notizia, NotiziaInGrafo, SezioneGrafo
from gradiens.dati.notizie import GIORNI_CONSERVAZIONE, adesso

MASSIMO_NOME = 200
MASSIMA_NOTA = 100_000  # caratteri di HTML: una nota lunga qualche pagina ci sta


@dataclass
class Riassunto:
    """Una riga della pagina Grafi (GRA-10)."""

    grafo: Grafo
    notizie: int
    sezioni: int


def elenca(sessione: Session) -> list[Riassunto]:
    """Tutti i grafi, prima i modificati più di recente (GRA-10)."""
    notizie = select(func.count()).where(NotiziaInGrafo.grafo_id == Grafo.id).scalar_subquery()
    sezioni = select(func.count()).where(SezioneGrafo.grafo_id == Grafo.id).scalar_subquery()
    righe = sessione.execute(select(Grafo, notizie, sezioni).order_by(Grafo.modificato_il.desc(), Grafo.id.desc()))
    return [Riassunto(g, n, s) for g, n, s in righe]


def _nome(nome: str) -> str:
    nome = " ".join(nome.split())
    if not nome:
        raise ImpostazioneNonValida("Scrivi il nome del grafo.")
    if len(nome) > MASSIMO_NOME:
        raise ImpostazioneNonValida(f"Il nome può avere al massimo {MASSIMO_NOME} caratteri.")
    return nome


def _toccato(grafo: Grafo) -> None:
    grafo.modificato_il = adesso()


def crea(sessione: Session, nome: str) -> Grafo:
    quando = adesso()
    grafo = Grafo(nome=_nome(nome), visualizzazione="riquadri", creato_il=quando, modificato_il=quando)
    sessione.add(grafo)
    sessione.commit()
    return grafo


def rinomina(sessione: Session, id: int, nome: str) -> None:
    grafo = sessione.get_one(Grafo, id)
    grafo.nome = _nome(nome)
    _toccato(grafo)
    sessione.commit()


def elimina(sessione: Session, id: int) -> None:
    """Le notizie restano; quelle senza cuore e in nessun altro grafo tornano alla regola dei 7 giorni (GRA-09)."""
    sessione.delete(sessione.get_one(Grafo, id))
    sessione.commit()


def aggiungi_notizia(sessione: Session, grafo_id: int, notizia_id: int, sezione_id: int | None = None) -> None:
    """GRA-07: la notizia va nella sezione scelta, o sotto la radice."""
    grafo = sessione.get_one(Grafo, grafo_id)
    sessione.get_one(Notizia, notizia_id)
    if sessione.get(NotiziaInGrafo, (grafo_id, notizia_id)):
        raise ImpostazioneNonValida(f"La notizia è già nel grafo «{grafo.nome}».")
    if sezione_id is not None:
        sezione = sessione.get(SezioneGrafo, sezione_id)
        if sezione is None or sezione.grafo_id != grafo_id:
            raise ImpostazioneNonValida("La sezione scelta non è di questo grafo.")
    sessione.add(NotiziaInGrafo(grafo_id=grafo_id, notizia_id=notizia_id, sezione_id=sezione_id, aggiunta_il=adesso()))
    _toccato(grafo)
    sessione.commit()


def grafi_di(sessione: Session, notizia_id: int) -> list[tuple[Grafo, SezioneGrafo | None]]:
    """I grafi in cui sta la notizia, con la sezione che la contiene (UI-13), in ordine di nome."""
    query = (
        select(Grafo, SezioneGrafo)
        .join(NotiziaInGrafo, NotiziaInGrafo.grafo_id == Grafo.id)
        .outerjoin(SezioneGrafo, SezioneGrafo.id == NotiziaInGrafo.sezione_id)
        .where(NotiziaInGrafo.notizia_id == notizia_id)
        .order_by(func.lower(Grafo.nome))
    )
    return [(g, s) for g, s in sessione.execute(query)]


def sezioni_in_ordine(sessione: Session, grafo_id: int) -> list[tuple[SezioneGrafo, int]]:
    """Le sezioni del grafo come albero, ognuna dopo il suo genitore, con la profondità (0 sotto la radice)."""
    tutte = list(sessione.scalars(select(SezioneGrafo).where(SezioneGrafo.grafo_id == grafo_id)))
    figli: dict[int | None, list[SezioneGrafo]] = {}
    for s in sorted(tutte, key=lambda s: s.titolo.casefold()):
        figli.setdefault(s.genitore_id, []).append(s)
    ordine: list[tuple[SezioneGrafo, int]] = []

    def visita(genitore: int | None, profondita: int) -> None:
        for s in figli.get(genitore, []):
            ordine.append((s, profondita))
            visita(s.id, profondita + 1)

    visita(None, 0)
    return ordine


# ---------- Pagina del grafo (GRA-03, GRA-05, GRA-06, GRA-09, GRA-11, GRA-12) ----------

COLORI = ("#C0613D", "#2F8A74", "#6A63C4", "#B7791F", "#3D7BBF", "#A2507F")  # leggibili nel tema chiaro e nello scuro
MASSIMO_TITOLO = 80
MASSIMA_ETICHETTA = 40
LATI = ("n", "s", "e", "w")  # una tupla: `in` accetta anche valori non hashabili (es. una lista nel JSON)
MASSIMI_TRATTI = 50  # punti di una freccia spostati a mano
CERCATE = 8  # risultati della ricerca per aggiungere una notizia


def _testo(valore: str, massimo: int, cosa: str, vuoto: bool = False) -> str:
    valore = " ".join(valore.split())
    if not valore and not vuoto:
        raise ImpostazioneNonValida(f"Scrivi {cosa}.")
    if len(valore) > massimo:
        raise ImpostazioneNonValida(f"{cosa[0].upper()}{cosa[1:]} può avere al massimo {massimo} caratteri.")
    return valore


def _sezione_di(sessione: Session, grafo_id: int, sezione_id: int | None) -> SezioneGrafo | None:
    if sezione_id is None:
        return None
    sezione = sessione.get(SezioneGrafo, sezione_id)
    if sezione is None or sezione.grafo_id != grafo_id:
        raise ImpostazioneNonValida("La sezione scelta non è di questo grafo.")
    return sezione


def _nel_grafo(sessione: Session, grafo_id: int, notizia_id: int) -> NotiziaInGrafo:
    voce = sessione.get(NotiziaInGrafo, (grafo_id, notizia_id))
    if voce is None:
        raise ImpostazioneNonValida("La notizia non è in questo grafo.")
    return voce


def _collegamento(sessione: Session, grafo_id: int, id: int) -> Collegamento:
    c = sessione.get(Collegamento, id)
    if c is None or c.grafo_id != grafo_id:
        raise NoResultFound
    return c


def scegli_visualizzazione(sessione: Session, id: int, vista: str) -> None:
    if vista not in VISUALIZZAZIONI:
        raise ImpostazioneNonValida("Visualizzazione sconosciuta.")
    sessione.get_one(Grafo, id).visualizzazione = vista  # cambiare vista non è una modifica del grafo
    sessione.commit()


def nuova_sezione(sessione: Session, id: int, genitore_id: int | None = None) -> SezioneGrafo:
    """Una sezione con il titolo provvisorio, dentro la sezione scelta o sotto la radice; i colori si alternano."""
    grafo = sessione.get_one(Grafo, id)
    _sezione_di(sessione, id, genitore_id)
    quante = sessione.scalar(select(func.count()).where(SezioneGrafo.grafo_id == id))
    sezione = SezioneGrafo(
        grafo_id=id, titolo="Nuova sezione", colore=COLORI[quante % len(COLORI)], genitore_id=genitore_id
    )
    sessione.add(sezione)
    _toccato(grafo)
    sessione.commit()
    return sezione


NIENTE = object()  # per `modifica_sezione`: il genitore non cambia (None vuol dire "sotto la radice")


def modifica_sezione(
    sessione: Session, id: int, sezione_id: int, titolo: str | None = None, colore: str | None = None, genitore=NIENTE
) -> None:
    grafo = sessione.get_one(Grafo, id)
    sezione = _sezione_di(sessione, id, sezione_id)
    if titolo is not None:
        sezione.titolo = _testo(titolo, MASSIMO_TITOLO, "il titolo della sezione")
    if colore is not None:
        if colore not in COLORI:
            raise ImpostazioneNonValida("Colore sconosciuto.")
        sezione.colore = colore
    if genitore is not NIENTE:
        g = _sezione_di(sessione, id, genitore)
        while (
            g is not None
        ):  # GRA-02: niente cicli, una sezione non sta dentro sé stessa né dentro una sua sottosezione
            if g.id == sezione.id:
                raise ImpostazioneNonValida("Una sezione non può stare dentro sé stessa o una sua sottosezione.")
            g = sessione.get(SezioneGrafo, g.genitore_id) if g.genitore_id else None
        sezione.genitore_id = genitore
    _toccato(grafo)
    sessione.commit()


def sposta_notizia(sessione: Session, id: int, notizia_id: int, sezione_id: int | None) -> None:
    grafo = sessione.get_one(Grafo, id)
    voce = _nel_grafo(sessione, id, notizia_id)
    _sezione_di(sessione, id, sezione_id)
    voce.sezione_id = sezione_id
    _toccato(grafo)
    sessione.commit()


def collega(sessione: Session, id: int, da: int, a: int, etichetta: str = "") -> Collegamento:
    """GRA-03: una freccia tra due notizie del grafo, al più una per verso."""
    grafo = sessione.get_one(Grafo, id)
    _nel_grafo(sessione, id, da)
    _nel_grafo(sessione, id, a)
    if da == a:
        raise ImpostazioneNonValida("Una freccia va da una notizia a un'altra.")
    if sessione.scalar(
        select(Collegamento).where(Collegamento.grafo_id == id, Collegamento.da_id == da, Collegamento.a_id == a)
    ):
        raise ImpostazioneNonValida("C'è già una freccia in questo verso tra le due notizie.")
    c = Collegamento(
        grafo_id=id, da_id=da, a_id=a, etichetta=_testo(etichetta, MASSIMA_ETICHETTA, "l'etichetta", vuoto=True)
    )
    sessione.add(c)
    _toccato(grafo)
    sessione.commit()
    return c


def modifica_collegamento(
    sessione: Session,
    id: int,
    collegamento_id: int,
    da: int | None = None,
    a: int | None = None,
    etichetta: str | None = None,
) -> None:
    """Etichetta, o estremità spostata su un'altra notizia (GRA-12)."""
    grafo = sessione.get_one(Grafo, id)
    c = _collegamento(sessione, id, collegamento_id)
    if etichetta is not None:
        c.etichetta = _testo(etichetta, MASSIMA_ETICHETTA, "l'etichetta", vuoto=True)
    nuovo_da, nuovo_a = da if da is not None else c.da_id, a if a is not None else c.a_id
    if (nuovo_da, nuovo_a) != (c.da_id, c.a_id):
        _nel_grafo(sessione, id, nuovo_da)
        _nel_grafo(sessione, id, nuovo_a)
        if nuovo_da == nuovo_a:
            raise ImpostazioneNonValida("Una freccia va da una notizia a un'altra.")
        doppia = select(Collegamento).where(
            Collegamento.grafo_id == id, Collegamento.da_id == nuovo_da, Collegamento.a_id == nuovo_a
        )
        if sessione.scalar(doppia):
            raise ImpostazioneNonValida("C'è già una freccia in questo verso tra le due notizie.")
        c.da_id, c.a_id = nuovo_da, nuovo_a
    _toccato(grafo)
    sessione.commit()


def togli(
    sessione: Session, id: int, notizie: list[int] = (), sezioni: list[int] = (), collegamenti: list[int] = ()
) -> None:
    """GRA-09: notizie tolte con le loro frecce; sezioni eliminate, con il contenuto non tolto che passa alla prima
    sezione sopra che resta (o sotto la radice); frecce tolte. Tutto in una volta."""
    grafo = sessione.get_one(Grafo, id)
    via = {s.id: s for s in (_sezione_di(sessione, id, x) for x in sezioni)}

    def sopravvive(genitore: int | None) -> int | None:
        while genitore in via:
            genitore = via[genitore].genitore_id
        return genitore

    for s in sessione.scalars(select(SezioneGrafo).where(SezioneGrafo.grafo_id == id)):
        if s.id not in via:
            s.genitore_id = sopravvive(s.genitore_id)
    for voce in sessione.scalars(select(NotiziaInGrafo).where(NotiziaInGrafo.grafo_id == id)):
        voce.sezione_id = sopravvive(voce.sezione_id)
    for x in collegamenti:
        sessione.delete(_collegamento(sessione, id, x))
    sessione.flush()  # prima i nuovi genitori, poi le cancellazioni: la chiave esterna SET NULL non scavalca
    for x in notizie:
        sessione.delete(_nel_grafo(sessione, id, x))  # le frecce se ne vanno con lei (chiave esterna)
    for s in via.values():
        sessione.delete(s)
    _toccato(grafo)
    sessione.commit()


def _numero(v) -> float:
    if isinstance(v, bool) or not isinstance(v, int | float) or not math.isfinite(v):
        raise ValueError
    return float(v)


def _voci(dati: dict, parte: str):
    voci = dati.get(parte)
    return voci.items() if isinstance(voci, dict) else ()


def _pulisci_disposizione(dati, nodi: set[str], frecce: set[str]) -> dict:
    """Tiene solo le voci ben fatte di nodi e frecce che esistono: il resto (nodi tolti, valori strani) si scarta."""
    dati = dati if isinstance(dati, dict) else {}
    pulita: dict[str, dict] = {"posizioni": {}, "lati": {}, "tratti": {}}
    for nodo, p in _voci(dati, "posizioni"):
        try:
            if nodo in nodi:
                pulita["posizioni"][nodo] = {
                    "x": _numero(p["x"]),
                    "y": _numero(p["y"]),
                    "fissa": p.get("fissa") is True,
                }
        except KeyError, TypeError, ValueError, AttributeError:
            pass
    for freccia, coppia in _voci(dati, "lati"):
        if freccia in frecce and isinstance(coppia, dict) and all(coppia.get(k) in LATI for k in ("da", "a")):
            pulita["lati"][freccia] = {"da": coppia["da"], "a": coppia["a"]}
    for freccia, punti in _voci(dati, "tratti"):
        try:
            if freccia in frecce and isinstance(punti, list) and 0 < len(punti) <= MASSIMI_TRATTI:
                pulita["tratti"][freccia] = [{"x": _numero(p["x"]), "y": _numero(p["y"])} for p in punti]
        except KeyError, TypeError, ValueError:
            pass
    return pulita


def _chiavi(sessione: Session, id: int) -> tuple[set[str], set[str]]:
    """Nomi dei nodi e delle frecce del grafo come li usa la pagina: "radice", "n<id>", "s<id>", "c<id>"."""
    nodi = {"radice"}
    nodi |= {f"n{x}" for x in sessione.scalars(select(NotiziaInGrafo.notizia_id).where(NotiziaInGrafo.grafo_id == id))}
    nodi |= {f"s{x}" for x in sessione.scalars(select(SezioneGrafo.id).where(SezioneGrafo.grafo_id == id))}
    frecce = {f"c{x}" for x in sessione.scalars(select(Collegamento.id).where(Collegamento.grafo_id == id))}
    return nodi, frecce


def salva_disposizione(sessione: Session, id: int, viste: dict) -> None:
    """GRA-06, GRA-12: posizioni, lati e tratti delle due visualizzazioni ({"riquadri": ..., "nodi": ...}), mandati
    dalla pagina dopo ogni spostamento. Una visualizzazione che manca resta com'era. Non conta come modifica del
    grafo (GRA-10): la pagina salva la disposizione anche solo aprendolo, quando dispone le notizie aggiunte."""
    grafo = sessione.get_one(Grafo, id)
    chiavi = _chiavi(sessione, id)
    for vista in VISUALIZZAZIONI:
        if vista in viste:
            setattr(grafo, f"disposizione_{vista}", json.dumps(_pulisci_disposizione(viste[vista], *chiavi)))
    sessione.commit()


def _s(id: int | None) -> str | None:
    return None if id is None else f"s{id}"


def stato(sessione: Session, id: int) -> dict:
    """Tutto il grafo per la pagina (ADR 0014), con gli id scritti come li usa `grafo.js`."""
    grafo = sessione.get_one(Grafo, id)
    nodi, frecce = _chiavi(sessione, id)
    sezioni = sessione.scalars(select(SezioneGrafo).where(SezioneGrafo.grafo_id == id).order_by(SezioneGrafo.id))
    voci = sessione.scalars(
        select(NotiziaInGrafo).where(NotiziaInGrafo.grafo_id == id).order_by(NotiziaInGrafo.aggiunta_il)
    )
    collegamenti = sessione.scalars(select(Collegamento).where(Collegamento.grafo_id == id).order_by(Collegamento.id))
    return {
        "id": grafo.id,
        "nome": grafo.nome,
        "visualizzazione": grafo.visualizzazione,
        "sezioni": [
            {"id": f"s{s.id}", "titolo": s.titolo, "colore": s.colore, "genitore": _s(s.genitore_id)} for s in sezioni
        ],
        "notizie": [{"id": f"n{v.notizia_id}", "sezione": _s(v.sezione_id)} for v in voci],
        "collegamenti": [
            {"id": f"c{c.id}", "da": f"n{c.da_id}", "a": f"n{c.a_id}", "etichetta": c.etichetta} for c in collegamenti
        ],
        "disposizione": {
            vista: _pulisci_disposizione(json.loads(getattr(grafo, f"disposizione_{vista}") or "{}"), nodi, frecce)
            for vista in VISUALIZZAZIONI
        },
    }


def scadrebbero(sessione: Session, id: int) -> set[int]:
    """Notizie del grafo che, tolte da qui, la prossima pulizia cancellerebbe: senza cuore, più vecchie di 7 giorni e
    in nessun altro grafo (GRA-08, GRA-09)."""
    altri = select(NotiziaInGrafo.notizia_id).where(NotiziaInGrafo.grafo_id != id)
    query = (
        select(Notizia.id)
        .join(NotiziaInGrafo, NotiziaInGrafo.notizia_id == Notizia.id)
        .where(
            NotiziaInGrafo.grafo_id == id,
            Notizia.cuore.is_(False),
            Notizia.pubblicata_il < adesso() - timedelta(days=GIORNI_CONSERVAZIONE),
            Notizia.id.not_in(altri),
        )
    )
    return set(sessione.scalars(query))


def cerca(sessione: Session, id: int, testo: str) -> list[Notizia]:
    """GRA-07: tra le notizie che esistono ancora (ultimi 7 giorni, archivio, altri grafi) e non sono già in questo
    grafo, quelle con tutte le parole nel titolo, nella traduzione o nella fonte; prima le più recenti."""
    sessione.get_one(Grafo, id)
    presenti = select(NotiziaInGrafo.notizia_id).where(NotiziaInGrafo.grafo_id == id)
    query = select(Notizia).where(Notizia.id.not_in(presenti))
    for parola in testo.split():
        query = query.where(
            or_(
                *(
                    c.icontains(parola, autoescape=True)
                    for c in (Notizia.titolo, Notizia.titolo_it, Notizia.fonte, Notizia.altre_categorie)
                )
            )
        )
    return list(sessione.scalars(query.order_by(Notizia.pubblicata_il.desc()).limit(CERCATE)))


# ---------- Note (GRA-15) ----------

# Tag della barra di formattazione e i loro equivalenti incollati da altre pagine; tutto il resto perde il tag e tiene
# il testo. Stessa lista dell'editor nel browser (`static/note.js`), che ripulisce già prima di mandare.
TAG_NOTA = {
    "p": "p",
    "div": "p",
    "br": "br",
    "b": "strong",
    "strong": "strong",
    "i": "em",
    "em": "em",
    "s": "s",
    "strike": "s",
    "del": "s",
    "h1": "h3",
    "h2": "h3",
    "h3": "h3",
    "h4": "h3",
    "ul": "ul",
    "ol": "ol",
    "li": "li",
    "blockquote": "blockquote",
    "a": "a",
}
SALTATI = {"script", "style", "template", "head", "title"}  # tag con il contenuto da buttare
VUOTI = {
    "area",
    "base",
    "col",
    "embed",
    "hr",
    "img",
    "input",
    "link",
    "meta",
    "source",
    "track",
    "wbr",
}  # senza chiusura


class _Pulitore(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.uscita: list[str] = []
        self.aperti: list[tuple[str, str | None]] = []  # tag aperti: (tag letto, tag scritto o None se tolto)
        self.saltando = 0
        self.testo = False

    def handle_starttag(self, tag, attrs):
        if tag in SALTATI:
            self.saltando += 1
            return
        if tag in VUOTI:
            return
        nuovo = TAG_NOTA.get(tag)
        if nuovo == "br":
            self.uscita.append("<br>")
            return
        if nuovo == "a":
            href = dict(attrs).get("href") or ""
            if not href.lower().startswith(("http://", "https://")):
                nuovo = None
            else:
                self.uscita.append(f'<a href="{escape(href)}" target="_blank" rel="noopener noreferrer">')
                self.aperti.append((tag, "a"))
                return
        if nuovo:
            self.uscita.append(f"<{nuovo}>")
            if nuovo == "li":
                self.testo = True  # un elenco con un punto vuoto conta come contenuto
        self.aperti.append((tag, nuovo))

    def handle_startendtag(self, tag, attrs):
        if TAG_NOTA.get(tag) == "br":
            self.uscita.append("<br>")

    def handle_endtag(self, tag):
        if tag in SALTATI:
            self.saltando = max(0, self.saltando - 1)
            return
        if tag not in (letto for letto, _ in self.aperti):
            return  # chiusura senza apertura (o di un tag vuoto come br): si ignora
        while self.aperti:  # chiude anche i tag rimasti aperti dentro questo
            letto, scritto = self.aperti.pop()
            if scritto:
                self.uscita.append(f"</{scritto}>")
            if letto == tag:
                break

    def handle_data(self, data):
        if not self.saltando:
            self.uscita.append(escape(data, quote=False))
            self.testo = self.testo or bool(data.strip())

    def risultato(self) -> str:
        self.close()
        while self.aperti:  # tag lasciati aperti dall'HTML incollato
            _, scritto = self.aperti.pop()
            if scritto:
                self.uscita.append(f"</{scritto}>")
        return "".join(self.uscita) if self.testo else ""


def pulisci_nota(html: str) -> str:
    """Solo i tag ammessi, senza attributi tranne href http/https nei link; "" se non resta testo."""
    pulitore = _Pulitore()
    pulitore.feed(html)
    return pulitore.risultato()


def salva_nota(sessione: Session, notizia_id: int, html: str) -> str:
    """Salva la nota ripulita (vuota = nessuna nota) e la restituisce."""
    if len(html) > MASSIMA_NOTA:
        raise ImpostazioneNonValida("La nota è troppo lunga.")
    notizia = sessione.get_one(Notizia, notizia_id)
    notizia.nota = pulisci_nota(html) or None
    sessione.commit()
    return notizia.nota or ""
