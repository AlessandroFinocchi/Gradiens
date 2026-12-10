"""Grafi: regole che controlla il database (GRA-01, GRA-03, GRA-09) e funzioni di `dati.grafi`."""

import pytest
from sqlalchemy.exc import IntegrityError

from gradiens.dati import grafi
from gradiens.dati.database import crea_motore, fabbrica_sessioni, migra
from gradiens.dati.impostazioni import ImpostazioneNonValida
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


# ---------- Funzioni di `dati.grafi` ----------


def test_elenco_dei_grafi_con_conteggi_prima_i_modificati_di_recente(s):
    vecchio, _ = grafo_con(s, 2)
    s.add(SezioneGrafo(grafo_id=vecchio.id, titolo="Sezione", colore="#C0613D"))
    s.commit()
    nuovo = grafi.crea(s, "  Nuovo   grafo ")
    assert nuovo.nome == "Nuovo grafo" and nuovo.visualizzazione == "riquadri"
    assert [(r.grafo.nome, r.notizie, r.sezioni) for r in grafi.elenca(s)] == [("Nuovo grafo", 0, 0), ("Prova", 2, 1)]
    grafi.rinomina(s, vecchio.id, "Rinominato")  # una modifica lo riporta in cima
    assert [r.grafo.nome for r in grafi.elenca(s)] == ["Rinominato", "Nuovo grafo"]
    with pytest.raises(ImpostazioneNonValida):
        grafi.crea(s, "   ")


def test_aggiungere_una_notizia_al_grafo_o_a_una_sua_sezione(s):
    g, [a] = grafo_con(s, 1)
    altro = grafi.crea(s, "Altro")
    sezione = SezioneGrafo(grafo_id=g.id, titolo="Difese", colore="#2F8A74")
    s.add(sezione)
    s.commit()
    with pytest.raises(ImpostazioneNonValida, match="già nel grafo"):
        grafi.aggiungi_notizia(s, g.id, a)
    with pytest.raises(ImpostazioneNonValida, match="non è di questo grafo"):
        grafi.aggiungi_notizia(s, altro.id, a, sezione.id)
    grafi.aggiungi_notizia(s, altro.id, a)
    s.query(NotiziaInGrafo).filter_by(grafo_id=g.id).update({"sezione_id": sezione.id})
    s.commit()
    assert [(x.nome, y.titolo if y else None) for x, y in grafi.grafi_di(s, a)] == [
        ("Altro", None),
        ("Prova", "Difese"),
    ]


def test_sezioni_in_ordine_di_albero(s):
    g = grafi.crea(s, "G")
    attacchi = SezioneGrafo(grafo_id=g.id, titolo="Attacchi", colore="#C0613D")
    difese = SezioneGrafo(grafo_id=g.id, titolo="Difese", colore="#2F8A74")
    s.add_all([attacchi, difese])
    s.flush()
    s.add(SezioneGrafo(grafo_id=g.id, titolo="Iniezioni", colore="#B7791F", genitore_id=attacchi.id))
    s.commit()
    assert [(x.titolo, p) for x, p in grafi.sezioni_in_ordine(s, g.id)] == [
        ("Attacchi", 0),
        ("Iniezioni", 1),
        ("Difese", 0),
    ]


@pytest.mark.parametrize(
    ("html", "pulita"),
    [
        ('<div style="x" onclick="y()">Ciao <span><b>forte</b></span></div>', "<p>Ciao <strong>forte</strong></p>"),
        ("<p>a<img src=x onerror=alert(1)><script>alert(2)</script>b</p>", "<p>ab</p>"),
        (
            '<a href="javascript:alert(1)">no</a> <a href="https://e.org" onclick="x">sì</a>',
            'no <a href="https://e.org" target="_blank" rel="noopener noreferrer">sì</a>',
        ),
        ("<h1>Titolo</h1><table><tr><td>cella</td></tr></table>", "<h3>Titolo</h3>cella"),
        ("<strong>x<img>y</strong>z", "<strong>xy</strong>z"),
        ("<b>lasciato aperto", "<strong>lasciato aperto</strong>"),
        ("&lt;script&gt; resta testo", "&lt;script&gt; resta testo"),
        ("<p><br></p>", ""),
    ],
)
def test_la_nota_tiene_solo_i_formati_della_barra(html, pulita):
    assert grafi.pulisci_nota(html) == pulita


def test_nota_vuota_non_salvata_e_nota_troppo_lunga_rifiutata(s):
    _, [a] = grafo_con(s, 1)
    assert grafi.salva_nota(s, a, "<p>da <i>rileggere</i></p>") == "<p>da <em>rileggere</em></p>"
    assert grafi.salva_nota(s, a, "<p><br></p>") == "" and s.get(Notizia, a).nota is None
    with pytest.raises(ImpostazioneNonValida):
        grafi.salva_nota(s, a, "x" * (grafi.MASSIMA_NOTA + 1))
