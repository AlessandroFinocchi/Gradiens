"""Pagina Grafi (GRA-10), "Aggiungi a un grafo" dalle notizie (GRA-07) e note delle notizie (GRA-15)."""

from typing import Annotated

from fastapi import APIRouter, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, Response
from sqlalchemy.exc import NoResultFound

from gradiens.dashboard.comune import Sessione, SoloDalPc, azione, frammento, pagina, ricarica
from gradiens.dati import grafi
from gradiens.dati.impostazioni import ImpostazioneNonValida
from gradiens.dati.modelli import Grafo, Notizia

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
