"""Regole dei grafi che controlla il database (GRA-01, GRA-03, GRA-09)."""

import pytest
from sqlalchemy.exc import IntegrityError

from gradiens.dati.database import crea_motore, fabbrica_sessioni, migra
from gradiens.dati.modelli import Collegamento, Grafo, Notizia, NotiziaInGrafo, SezioneGrafo
from gradiens.dati.notizie import adesso


@pytest.fixture
def s(tmp_path):
    motore = crea_motore(tmp_path / "prova.db")
    migra(motore)
    with fabbrica_sessioni(motore)() as sessione:
        yield sessione


def grafo_con(s, quante):
    """Un grafo con `quante` notizie dentro; restituisce il grafo e gli id delle notizie."""
    g = Grafo(nome="Prova", creato_il=adesso(), modificato_il=adesso())
    ids = []
    for i in range(quante):
        n = Notizia(
            tipo="sito", url=f"u{i}", fonte="f", titolo="t", riassunto="r", pubblicata_il=adesso(), scoperta_il=adesso()
        )
        s.add(n)
        s.flush()
        ids.append(n.id)
    s.add(g)
    s.flush()
    s.add_all([NotiziaInGrafo(grafo_id=g.id, notizia_id=i, aggiunta_il=adesso()) for i in ids])
    s.commit()
    return g, ids


def rifiutato(s, *righe):
    s.add_all(righe)
    with pytest.raises(IntegrityError):
        s.commit()
    s.rollback()


def test_una_notizia_sta_una_sola_volta_in_un_grafo(s):
    g, [a] = grafo_con(s, 1)
    rifiutato(s, NotiziaInGrafo(grafo_id=g.id, notizia_id=a, aggiunta_il=adesso()))


def test_un_collegamento_per_verso_tra_notizie_dello_stesso_grafo(s):
    g, [a, b, fuori] = grafo_con(s, 3)
    s.query(NotiziaInGrafo).filter_by(notizia_id=fuori).delete()
    s.add_all([Collegamento(grafo_id=g.id, da_id=a, a_id=b), Collegamento(grafo_id=g.id, da_id=b, a_id=a)])
    s.commit()  # uno per verso va bene
    rifiutato(s, Collegamento(grafo_id=g.id, da_id=a, a_id=b))
    rifiutato(s, Collegamento(grafo_id=g.id, da_id=a, a_id=a))
    rifiutato(s, Collegamento(grafo_id=g.id, da_id=a, a_id=fuori))  # la notizia non è nel grafo


def test_togliere_una_notizia_dal_grafo_toglie_le_sue_frecce(s):
    g, [a, b, c] = grafo_con(s, 3)
    s.add_all([Collegamento(grafo_id=g.id, da_id=a, a_id=b), Collegamento(grafo_id=g.id, da_id=b, a_id=c)])
    s.commit()
    s.query(NotiziaInGrafo).filter_by(notizia_id=a).delete()
    s.commit()
    assert [(x.da_id, x.a_id) for x in s.query(Collegamento)] == [(b, c)]


def test_eliminare_un_grafo_toglie_tutto_tranne_le_notizie(s):
    g, [a, b] = grafo_con(s, 2)
    sezione = SezioneGrafo(grafo_id=g.id, titolo="Sezione", colore="#C0613D")
    s.add_all([sezione, Collegamento(grafo_id=g.id, da_id=a, a_id=b)])
    s.flush()
    s.query(NotiziaInGrafo).filter_by(notizia_id=a).update({"sezione_id": sezione.id})
    s.commit()
    s.delete(g)
    s.commit()
    assert [s.query(t).count() for t in (SezioneGrafo, NotiziaInGrafo, Collegamento, Notizia)] == [0, 0, 0, 2]
