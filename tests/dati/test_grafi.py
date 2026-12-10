"""Grafi: regole che controlla il database (GRA-01, GRA-03, GRA-09) e funzioni di `dati.grafi`."""

from datetime import timedelta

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


# ---------- Pagina del grafo ----------


def test_sezioni_nuove_modificate_e_senza_cicli(s):
    g, [a] = grafo_con(s, 1)
    attacchi = grafi.nuova_sezione(s, g.id)
    iniezioni = grafi.nuova_sezione(s, g.id, attacchi.id)
    assert (attacchi.titolo, attacchi.colore, iniezioni.colore) == ("Nuova sezione", grafi.COLORI[0], grafi.COLORI[1])
    grafi.modifica_sezione(s, g.id, attacchi.id, titolo="  Attacchi ", colore=grafi.COLORI[3])
    assert (attacchi.titolo, attacchi.colore) == ("Attacchi", grafi.COLORI[3])
    with pytest.raises(ImpostazioneNonValida, match="dentro sé stessa"):
        grafi.modifica_sezione(s, g.id, attacchi.id, genitore=iniezioni.id)
    with pytest.raises(ImpostazioneNonValida):
        grafi.modifica_sezione(s, g.id, attacchi.id, colore="#000000")
    with pytest.raises(ImpostazioneNonValida):
        grafi.modifica_sezione(s, g.id, attacchi.id, titolo=" ")
    grafi.modifica_sezione(s, g.id, iniezioni.id, genitore=None)
    assert iniezioni.genitore_id is None
    grafi.sposta_notizia(s, g.id, a, iniezioni.id)
    altro = grafi.crea(s, "Altro")
    with pytest.raises(ImpostazioneNonValida, match="non è di questo grafo"):
        grafi.nuova_sezione(s, altro.id, attacchi.id)


def test_frecce_create_spostate_e_rinominate(s):
    g, [a, b, c] = grafo_con(s, 3)
    f = grafi.collega(s, g.id, a, b, " risposta ")
    assert f.etichetta == "risposta"
    with pytest.raises(ImpostazioneNonValida, match="già una freccia"):
        grafi.collega(s, g.id, a, b)
    grafi.collega(s, g.id, b, a)  # l'altro verso va bene
    with pytest.raises(ImpostazioneNonValida, match="già una freccia"):
        grafi.modifica_collegamento(s, g.id, f.id, da=b, a=a)
    grafi.modifica_collegamento(s, g.id, f.id, a=c, etichetta="approfondisce")
    assert (f.da_id, f.a_id, f.etichetta) == (a, c, "approfondisce")
    with pytest.raises(ImpostazioneNonValida):
        grafi.modifica_collegamento(s, g.id, f.id, a=a)
    with pytest.raises(ImpostazioneNonValida):
        grafi.collega(s, g.id, a, b, "x" * (grafi.MASSIMA_ETICHETTA + 1))


def test_togliere_insieme_notizie_sezioni_e_frecce(s):
    """GRA-09: il contenuto non tolto di una sezione eliminata passa alla prima sezione sopra che resta."""
    g, [a, b, c] = grafo_con(s, 3)
    sopra = grafi.nuova_sezione(s, g.id)
    mezzo = grafi.nuova_sezione(s, g.id, sopra.id)
    sotto = grafi.nuova_sezione(s, g.id, mezzo.id)
    grafi.sposta_notizia(s, g.id, a, mezzo.id)
    ab, bc = grafi.collega(s, g.id, a, b).id, grafi.collega(s, g.id, b, c).id
    grafi.collega(s, g.id, c, a)
    grafi.togli(s, g.id, notizie=[b], sezioni=[mezzo.id], collegamenti=[])
    s.expire_all()
    assert s.get(SezioneGrafo, sotto.id).genitore_id == sopra.id
    assert s.get(NotiziaInGrafo, (g.id, a)).sezione_id == sopra.id
    assert s.get(Collegamento, ab) is None and s.get(Collegamento, bc) is None  # via con la notizia
    assert [x.id for x in s.query(SezioneGrafo)] == [sopra.id, sotto.id]
    grafi.togli(s, g.id, collegamenti=[x.id for x in s.query(Collegamento)])
    assert s.query(Collegamento).count() == 0


def test_disposizione_ripulita_e_letta_solo_per_nodi_che_esistono(s):
    g, [a, b] = grafo_con(s, 2)
    f = grafi.collega(s, g.id, a, b)
    grafi.salva_disposizione(
        s,
        g.id,
        {
            "nodi": {
                "posizioni": {
                    f"n{a}": {"x": 40, "y": 60.0, "fissa": True},
                    "n99999": {"x": 1, "y": 1},
                    f"n{b}": {"x": "x"},
                },
                "lati": {f"c{f.id}": {"da": "e", "a": "w"}, "c99": {"da": "e", "a": "w"}, "altro": "x"},
                "tratti": {f"c{f.id}": [{"x": 100, "y": 20}], "c98": [{"x": 0, "y": 0}]},
                "estraneo": 1,
            },
            "obliqua": {},
        },
    )
    stato = grafi.stato(s, g.id)
    assert stato["disposizione"]["nodi"] == {
        "posizioni": {f"n{a}": {"x": 40.0, "y": 60.0, "fissa": True}},
        "lati": {f"c{f.id}": {"da": "e", "a": "w"}},
        "tratti": {f"c{f.id}": [{"x": 100.0, "y": 20.0}]},
    }
    assert stato["notizie"] == [{"id": f"n{a}", "sezione": None}, {"id": f"n{b}", "sezione": None}]
    assert stato["disposizione"]["riquadri"] == {"posizioni": {}, "lati": {}, "tratti": {}}  # non mandata
    # Valori del tipo sbagliato si scartano, senza errori (una lista come lato, una vista che non è un oggetto).
    malformata = {"posizioni": [1], "lati": {f"c{f.id}": {"da": [], "a": "w"}}, "tratti": {f"c{f.id}": [3]}}
    grafi.salva_disposizione(s, g.id, {"riquadri": malformata, "nodi": stato["disposizione"]["nodi"]})
    assert grafi.stato(s, g.id)["disposizione"]["riquadri"] == {"posizioni": {}, "lati": {}, "tratti": {}}
    grafi.togli(s, g.id, notizie=[a])  # leggendo, la disposizione dei nodi tolti non c'è più
    assert grafi.stato(s, g.id)["disposizione"]["nodi"] == {"posizioni": {}, "lati": {}, "tratti": {}}


def test_ricerca_e_notizie_che_scadrebbero(s):
    g, [a, b] = grafo_con(s, 2)
    vecchia = s.get(Notizia, a)
    vecchia.pubblicata_il = adesso() - timedelta(days=30)
    fuori = Notizia(
        tipo="arxiv",
        url="x",
        fonte="cs.CR",
        titolo="Prompt injection",
        riassunto="r",
        pubblicata_il=adesso(),
        scoperta_il=adesso(),
    )
    s.add(fuori)
    s.commit()
    assert grafi.scadrebbero(s, g.id) == {a}
    assert [n.titolo for n in grafi.cerca(s, g.id, "prompt CS.cr")] == ["Prompt injection"]
    assert [n.id for n in grafi.cerca(s, g.id, "")] == [fuori.id]  # quelle già nel grafo no
    altro = grafi.crea(s, "Altro")
    grafi.aggiungi_notizia(s, altro.id, a)
    assert grafi.scadrebbero(s, g.id) == set()  # resta nell'altro grafo
