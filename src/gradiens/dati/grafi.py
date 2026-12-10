"""Grafi di notizie (PRD 8.1): elenco, creazione, notizie aggiunte, grafi di una notizia e note (GRA-15).

Le regole sulla struttura (una notizia una volta per grafo, frecce dello stesso grafo) le controlla anche il database,
vedi `modelli.Collegamento`."""

from dataclasses import dataclass
from html import escape
from html.parser import HTMLParser

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from gradiens.dati.impostazioni import ImpostazioneNonValida
from gradiens.dati.modelli import Grafo, Notizia, NotiziaInGrafo, SezioneGrafo
from gradiens.dati.notizie import adesso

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
