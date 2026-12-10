import pytest

from gradiens.dati import interessi, notizie, proposte
from gradiens.dati.database import crea_motore, fabbrica_sessioni, migra
from gradiens.dati.modelli import Notizia, Pertinenza, Proposta
from gradiens.dati.notizie import adesso


@pytest.fixture
def s(tmp_path):
    motore = crea_motore(tmp_path / "prova.db")
    migra(motore)
    with fabbrica_sessioni(motore)() as sessione:
        yield sessione


def con_cuore(s, url, punteggi):
    n = Notizia(
        tipo="sito",
        url=url,
        fonte="e.org",
        titolo=url,
        riassunto="r",
        pubblicata_il=adesso(),
        scoperta_il=adesso(),
        pertinenze=[Pertinenza(interesse_id=i, punteggio=p) for i, p in punteggi],
    )
    s.add(n)
    s.commit()
    notizie.imposta_cuore(s, n.id, True)
    return n


def test_nuovo_interesse_dai_cuori_nuovi_di_qualsiasi_notizia(s):
    # Decisione 57 dei requisiti: contano tutti i cuori nuovi, anche su notizie pertinenti (le uniche che si vedono);
    # se rivelano un tema nuovo lo decide l'LLM.
    a = interessi.aggiungi(s, "Sicurezza", "attacchi")
    for url in ("1", "2"):
        con_cuore(s, url, [(a.id, 70)])
    assert proposte.per_interesse_nuovo(s) == []
    con_cuore(s, "3", [(a.id, 95)])
    assert [n.url for n in proposte.per_interesse_nuovo(s)] == ["3", "2", "1"]
    proposte.registra_interesse(s, "", "", 3)  # l'LLM non vede un tema nuovo: nessuna proposta, si riparte
    assert proposte.pendenti(s) == [] and proposte.per_interesse_nuovo(s) == []
    for url in ("4", "5", "6"):
        con_cuore(s, url, [(a.id, 65)])
    assert len(proposte.per_interesse_nuovo(s)) == 3
    proposte.registra_interesse(s, "Corsa", "Allenamento per la mezza maratona.", 3)
    assert proposte.per_interesse_nuovo(s) == []  # una proposta di interesse nuovo alla volta
    [p] = proposte.pendenti(s)
    proposte.approva(s, p.id, nome="Corsa e salute", testo="Allenamento e prevenzione.")
    assert [i.nome for i in interessi.elenca(s)] == ["Corsa e salute", "Sicurezza"]
    assert s.query(Proposta).count() == 0
