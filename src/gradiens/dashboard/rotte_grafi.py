"""Pagina Grafi (GRA-10), pagina del grafo con le sue modifiche (GRA-11), "Aggiungi a un grafo" dalle notizie (GRA-07)
e note delle notizie (GRA-15)."""

from typing import Annotated

from fastapi import APIRouter, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import NoResultFound

from gradiens.dashboard.comune import TIPI, Sessione, SoloDalPc, azione, dal_pc, data_breve, frammento, pagina, ricarica
from gradiens.dati import grafi, impostazioni
from gradiens.dati.impostazioni import ImpostazioneNonValida
from gradiens.dati.modelli import Grafo, Notizia
from gradiens.dati.notizie import nome_fonte

router = APIRouter()


@router.get("/grafi", response_class=HTMLResponse)
def pagina_grafi(request: Request, s: Sessione):
    return pagina(request, s, "grafi", "grafi", elenco=grafi.elenca(s))


@router.post("/grafi")
def crea_grafo(s: Sessione, nome: Annotated[str, Form()]):
    grafo = azione(s, lambda: grafi.crea(s, nome), "Grafo")
    return ricarica(f"/grafi/{grafo.id}")


@router.post("/grafi/{id}/rinomina")
def rinomina_grafo(s: Sessione, id: int, nome: Annotated[str, Form()]):
    azione(s, lambda: grafi.rinomina(s, id, nome), "Grafo")
    return ricarica()


@router.post("/grafi/{id}/elimina", dependencies=[SoloDalPc])
def elimina_grafo(request: Request, s: Sessione, id: int):
    """GRA-09: solo dal PC. Dalla pagina del grafo si torna alla pagina Grafi."""
    azione(s, lambda: grafi.elimina(s, id), "Grafo")
    return ricarica(None if request.headers.get("HX-Current-URL", "").endswith("/grafi") else "/grafi")


# ---------- Pagina del grafo (GRA-11): la disegna static/grafo.js, ogni modifica arriva qui in JSON ----------


def _descrivi(n: Notizia, nomi_categorie: dict[str, str]) -> dict:
    icona, tipo = TIPI[n.tipo]
    return {
        "titolo": n.titolo_it or n.titolo,
        "icona": icona,
        "tipo_nome": tipo,
        "fonte": nome_fonte(n.tipo, n.fonte, nomi_categorie),
        "data": data_breve(n.pubblicata_il),
    }


def _stato(s, id: int) -> dict:
    """Il grafo come lo usa la pagina, con titolo, fonte, data e nota delle sue notizie."""
    stato = grafi.stato(s, id)
    ids = [int(n["id"][1:]) for n in stato["notizie"]]
    vecchie, nomi = grafi.scadrebbero(s, id), impostazioni.nomi_categorie(s)
    stato["info"] = {
        f"n{n.id}": _descrivi(n, nomi) | {"nota": n.nota or "", "vecchia": n.id in vecchie}
        for n in s.scalars(select(Notizia).where(Notizia.id.in_(ids)))
    }
    return stato


@router.get("/grafi/{id}", response_class=HTMLResponse)
def pagina_grafo(request: Request, s: Sessione, id: int):
    stato = azione(s, lambda: _stato(s, id), "Grafo")
    dati = {
        "stato": stato,
        "colori": grafi.COLORI,
        "massimo_titolo": grafi.MASSIMO_TITOLO,
        "massima_etichetta": grafi.MASSIMA_ETICHETTA,
        "fuori_casa": not dal_pc(request),
    }
    return pagina(request, s, "grafo", "grafi", dati=dati)


def _modifica(s, id: int, fai) -> dict:
    """Esegue una modifica del grafo e risponde con il grafo aggiornato."""
    azione(s, fai, "Grafo, sezione, notizia o freccia")
    return _stato(s, id)


class Vista(BaseModel):
    vista: str


class NuovaSezione(BaseModel):
    genitore: int | None = None


class Sezione(BaseModel):
    titolo: str | None = None
    colore: str | None = None
    genitore: int | None = None  # None vale "sotto la radice" solo se il campo c'è


class NuovaNotizia(BaseModel):
    notizia: int
    sezione: int | None = None


class Spostamento(BaseModel):
    sezione: int | None = None


class NuovaFreccia(BaseModel):
    da: int
    a: int


class Freccia(BaseModel):
    da: int | None = None
    a: int | None = None
    etichetta: str | None = None


class DaTogliere(BaseModel):
    notizie: list[int] = []
    sezioni: list[int] = []
    collegamenti: list[int] = []


@router.post("/grafi/{id}/visualizzazione")
def scegli_visualizzazione(s: Sessione, id: int, corpo: Vista):
    azione(s, lambda: grafi.scegli_visualizzazione(s, id, corpo.vista), "Grafo")
    return Response(status_code=204)


@router.post("/grafi/{id}/disposizione")
def salva_disposizione(s: Sessione, id: int, corpo: dict):
    """GRA-06, GRA-12: il server tiene solo le voci ben fatte di nodi e frecce che esistono."""
    azione(s, lambda: grafi.salva_disposizione(s, id, corpo), "Grafo")
    return Response(status_code=204)


@router.post("/grafi/{id}/sezioni")
def nuova_sezione(s: Sessione, id: int, corpo: NuovaSezione):
    return _modifica(s, id, lambda: grafi.nuova_sezione(s, id, corpo.genitore))


@router.post("/grafi/{id}/sezioni/{sezione_id}")
def modifica_sezione(s: Sessione, id: int, sezione_id: int, corpo: Sezione):
    genitore = corpo.genitore if "genitore" in corpo.model_fields_set else grafi.NIENTE
    return _modifica(s, id, lambda: grafi.modifica_sezione(s, id, sezione_id, corpo.titolo, corpo.colore, genitore))


@router.post("/grafi/{id}/notizie")
def aggiungi_dalla_ricerca(s: Sessione, id: int, corpo: NuovaNotizia):
    return _modifica(s, id, lambda: grafi.aggiungi_notizia(s, id, corpo.notizia, corpo.sezione))


@router.post("/grafi/{id}/notizie/{notizia_id}")
def sposta_notizia(s: Sessione, id: int, notizia_id: int, corpo: Spostamento):
    return _modifica(s, id, lambda: grafi.sposta_notizia(s, id, notizia_id, corpo.sezione))


@router.post("/grafi/{id}/collegamenti")
def nuova_freccia(s: Sessione, id: int, corpo: NuovaFreccia):
    return _modifica(s, id, lambda: grafi.collega(s, id, corpo.da, corpo.a))


@router.post("/grafi/{id}/collegamenti/{collegamento_id}")
def modifica_freccia(s: Sessione, id: int, collegamento_id: int, corpo: Freccia):
    return _modifica(
        s, id, lambda: grafi.modifica_collegamento(s, id, collegamento_id, corpo.da, corpo.a, corpo.etichetta)
    )


@router.post("/grafi/{id}/togli", dependencies=[SoloDalPc])
def togli(s: Sessione, id: int, corpo: DaTogliere):
    """GRA-09: togliere dal grafo si fa solo dal PC."""
    return _modifica(s, id, lambda: grafi.togli(s, id, corpo.notizie, corpo.sezioni, corpo.collegamenti))


@router.get("/grafi/{id}/cerca")
def cerca(s: Sessione, id: int, q: str = ""):
    """GRA-07: notizie da aggiungere, tra quelle che esistono ancora e non sono già nel grafo."""
    trovate = azione(s, lambda: grafi.cerca(s, id, q), "Grafo")
    nomi = impostazioni.nomi_categorie(s)
    return [{"id": f"n{n.id}"} | _descrivi(n, nomi) for n in trovate]


# ---------- Dalla notizia (GRA-07, GRA-15) ----------


def _modulo(request: Request, s, notizia_id: int, scelto: str | None, errore: str | None = None) -> HTMLResponse:
    """Scelta di grafo e sezione: i grafi in cui la notizia non c'è ancora, più "Nuovo grafo…"."""
    gia = {g.id for g, _ in grafi.grafi_di(s, notizia_id)}
    liberi = [r.grafo for r in grafi.elenca(s) if r.grafo.id not in gia]
    if scelto != "nuovo" and not any(str(g.id) == scelto for g in liberi):
        scelto = str(liberi[0].id) if liberi else "nuovo"
    sezioni = [] if scelto == "nuovo" else grafi.sezioni_in_ordine(s, int(scelto))
    return frammento(
        request, "grafo_aggiungi", notizia_id=notizia_id, liberi=liberi, scelto=scelto, sezioni=sezioni, errore=errore
    )


@router.get("/notizie/{id}/aggiungi-a-grafo", response_class=HTMLResponse)
def modulo_aggiungi(request: Request, s: Sessione, id: int, grafo: str | None = None):
    if s.get(Notizia, id) is None:
        raise HTTPException(404, "Notizia inesistente o cancellata")
    return _modulo(request, s, id, grafo)


@router.post("/notizie/{id}/aggiungi-a-grafo", response_class=HTMLResponse)
def aggiungi_a_grafo(
    request: Request,
    s: Sessione,
    id: int,
    grafo: Annotated[str, Form()],
    nome: Annotated[str, Form()] = "",
    sezione: Annotated[str, Form()] = "",
):
    """Aggiunge la notizia a un grafo, o a uno nuovo. Dalla pagina della notizia si ricarica la pagina (cambia
    l'elenco dei suoi grafi); dagli elenchi il box dice dove è finita."""
    if s.get(Notizia, id) is None:
        raise HTTPException(404, "Notizia inesistente o cancellata")
    try:
        g = grafi.crea(s, nome) if grafo == "nuovo" else s.get_one(Grafo, int(grafo))
        grafi.aggiungi_notizia(s, g.id, id, int(sezione) if sezione and grafo != "nuovo" else None)
    except ImpostazioneNonValida as errore:
        s.rollback()
        return _modulo(request, s, id, grafo, str(errore))
    except NoResultFound, ValueError:
        raise HTTPException(404, "Grafo o sezione inesistente") from None
    if request.headers.get("HX-Current-URL", "").rstrip("/").endswith(f"/notizie/{id}"):
        return ricarica()
    return frammento(request, "grafo_aggiunta", grafo=g)


@router.post("/notizie/{id}/nota")
def salva_nota(s: Sessione, id: int, testo: Annotated[str, Form()] = ""):
    """GRA-15: la pagina manda la nota mentre si scrive; si può anche da fuori casa."""
    azione(s, lambda: grafi.salva_nota(s, id, testo), "Notizia")
    return Response(status_code=204)
