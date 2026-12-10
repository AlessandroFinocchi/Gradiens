"""Pagina Grafi (GRA-10), "Aggiungi a un grafo" (GRA-07) e note (GRA-15) nella dashboard."""

import pytest

from gradiens.dati import grafi
from gradiens.dati.modelli import Notizia, SezioneGrafo
from gradiens.dati.notizie import adesso
from tests.dashboard.test_da_fuori_casa import HTMX, da_fuori


@pytest.fixture
def con_notizia(client):
    with client.app.state.sessioni() as s:
        s.add(
            Notizia(
                tipo="sito",
                url="https://example.org/a",
                fonte="example.org",
                titolo="Notizia da collegare",
                riassunto="Riassunto.",
                pubblicata_il=adesso(),
                scoperta_il=adesso(),
                cuore=True,
            )
        )
        s.commit()
    client.headers.update(HTMX)
    return client


def test_pagina_grafi_vuota_poi_crea_rinomina_ed_elimina(con_notizia):
    c = con_notizia
    pagina = c.get("/grafi").text
    assert "Ancora nessun grafo" in pagina and 'href="/grafi" aria-current="page"' in pagina
    creato = c.post("/grafi", data={"nome": "Sicurezza <b>LLM</b>"})
    assert creato.status_code == 204 and creato.headers["HX-Redirect"].startswith("/grafi/")
    id = creato.headers["HX-Redirect"].removeprefix("/grafi/")
    assert "Sicurezza &lt;b&gt;LLM&lt;/b&gt;" in c.get("/grafi").text
    assert "0 notizie · nessuna sezione · a riquadri · modificato oggi" in c.get("/grafi").text
    assert c.post("/grafi", data={"nome": " "}).status_code == 422
    assert c.post(f"/grafi/{id}/rinomina", data={"nome": "Agenti"}).status_code == 204
    assert c.post("/grafi/9999/rinomina", data={"nome": "x"}).status_code == 404
    assert c.post(f"/grafi/{id}/elimina", headers={"HX-Current-URL": "http://127.0.0.1/grafi"}).status_code == 204
    assert "Ancora nessun grafo" in c.get("/grafi").text


def test_aggiungi_a_un_grafo_dall_elenco_e_dalla_pagina_della_notizia(con_notizia):
    c = con_notizia
    with c.app.state.sessioni() as s:
        g = grafi.crea(s, "Agenti")
        s.add(SezioneGrafo(grafo_id=g.id, titolo="Difese", colore="#2F8A74"))
        s.commit()
        sezione = s.query(SezioneGrafo).one().id
        notizia = s.query(Notizia).one().id
    modulo = c.get(f"/notizie/{notizia}/aggiungi-a-grafo").text
    assert "Agenti" in modulo and "Difese" in modulo and "Nuovo grafo…" in modulo
    assert 'name="nome"' in c.get(f"/notizie/{notizia}/aggiungi-a-grafo?grafo=nuovo").text

    dall_elenco = c.post(f"/notizie/{notizia}/aggiungi-a-grafo", data={"grafo": g.id, "sezione": sezione})
    assert "Aggiunta al grafo «Agenti»" in dall_elenco.text
    # Il grafo dove sta già non si propone più; un nome vuoto per il nuovo grafo ridà il box con l'errore.
    assert ">Agenti<" not in c.get(f"/notizie/{notizia}/aggiungi-a-grafo").text
    assert "Scrivi il nome" in c.post(f"/notizie/{notizia}/aggiungi-a-grafo", data={"grafo": "nuovo"}).text

    dalla_pagina = c.post(
        f"/notizie/{notizia}/aggiungi-a-grafo",
        data={"grafo": "nuovo", "nome": "Ricerca"},
        headers={"HX-Current-URL": f"http://127.0.0.1/notizie/{notizia}"},
    )
    assert dalla_pagina.headers["HX-Refresh"] == "true"
    pagina = c.get(f"/notizie/{notizia}").text
    assert "nella sezione «Difese»" in pagina and "Ricerca" in pagina and "sotto la radice" in pagina
    assert 'hx-get="/notizie/9999/aggiungi-a-grafo"' not in pagina
    assert c.get("/notizie/9999/aggiungi-a-grafo").status_code == 404


def test_nota_salvata_ripulita_e_mostrata_nella_pagina(con_notizia):
    c = con_notizia
    with c.app.state.sessioni() as s:
        notizia = s.query(Notizia).one().id
    testo = '<p onclick="x()">da <b>verificare</b><script>alert(1)</script></p>'
    assert c.post(f"/notizie/{notizia}/nota", data={"testo": testo}).status_code == 204
    pagina = c.get(f"/notizie/{notizia}").text
    assert "<p>da <strong>verificare</strong></p>" in pagina and "alert(1)" not in pagina
    assert c.post("/notizie/9999/nota", data={"testo": "x"}).status_code == 404


def test_da_fuori_casa_si_crea_e_si_scrive_ma_non_si_elimina(con_notizia):
    remoto = da_fuori(con_notizia.app)
    with con_notizia.app.state.sessioni() as s:
        notizia = s.query(Notizia).one().id
    creato = remoto.post("/grafi", data={"nome": "Dal telefono"})
    id = creato.headers["HX-Redirect"].removeprefix("/grafi/")
    assert remoto.post(f"/notizie/{notizia}/nota", data={"testo": "<p>nota</p>"}).status_code == 204
    assert remoto.post(f"/grafi/{id}/elimina").status_code == 403
    assert "Solo dal PC" in remoto.get("/grafi").text
