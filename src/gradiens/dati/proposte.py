"""Proposte di nuovi interessi (INT-06), da approvare, modificare o scartare.

Una proposta nasce da almeno 3 cuori messi dopo l'ultima proposta. Finché una proposta aspetta una
risposta non se ne genera un'altra. Il raffinamento degli interessi (INT-04) è stato tolto (decisione 74).
"""

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from gradiens.dati import impostazioni, interessi
from gradiens.dati.modelli import Notizia, Pertinenza, Proposta
from gradiens.dati.notizie import adesso

MINIMO_CUORI = 3
MASSIMO_NOTIZIE = 10  # notizie mandate all'LLM per una proposta: le più recenti


def pendenti(sessione: Session) -> list[Proposta]:
    return list(sessione.scalars(select(Proposta).order_by(Proposta.creata_il)))


def per_interesse_nuovo(sessione: Session) -> list[Notizia]:
    """INT-06, decisione 57 dei requisiti: cuori nuovi su notizie qualsiasi. Se rivelano un tema che gli interessi non
    coprono lo decide l'LLM: le notizie sotto la soglia non si salvano, quindi non hanno mai il cuore."""
    if pendenti(sessione):
        return []
    query = (
        select(Notizia)
        .where(Notizia.cuore)
        .options(selectinload(Notizia.pertinenze).selectinload(Pertinenza.interesse))
    )
    if (dal := impostazioni.leggi(sessione).ultima_proposta_interesse_il) is not None:
        query = query.where(Notizia.cuore_il > dal)
    notizie = list(sessione.scalars(query.order_by(Notizia.cuore_il.desc())))
    return notizie if len(notizie) >= MINIMO_CUORI else []


def registra_interesse(sessione: Session, nome: str, descrizione: str, notizie: int) -> None:
    """Anche senza nome (l'LLM non vede un tema nuovo) si riparte a contare i cuori."""
    impostazioni.leggi(sessione).ultima_proposta_interesse_il = adesso()
    if nome.strip() and descrizione.strip():
        sessione.add(Proposta(nome=nome.strip()[:80], testo=descrizione.strip(), notizie=notizie, creata_il=adesso()))
    sessione.commit()


def approva(sessione: Session, id: int, testo: str | None = None, nome: str | None = None) -> None:
    """Con `testo` e `nome` l'utente approva la sua versione modificata."""
    p = sessione.get_one(Proposta, id)
    interessi.aggiungi(sessione, nome if nome is not None else p.nome or "", testo if testo is not None else p.testo)
    sessione.delete(p)
    sessione.commit()


def scarta(sessione: Session, id: int) -> None:
    sessione.delete(sessione.get_one(Proposta, id))
    sessione.commit()
