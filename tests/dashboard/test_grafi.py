"""Pagina Grafi (GRA-10), "Aggiungi a un grafo" (GRA-07) e note (GRA-15) nella dashboard."""

import json
from datetime import timedelta

import pytest

from gradiens.dati import grafi, notizie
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


def test_da_fuori_casa_si_crea_e_si_aggiunge_ma_non_si_toglie(con_notizia):
    """ACC-18 (GRA-09, ADR 0013): da fuori casa si crea un grafo e vi si aggiunge una notizia; togliere la notizia, una
    freccia, una sezione o il grafo viene rifiutato e il grafo resta com'era."""
    remoto = da_fuori(con_notizia.app)
    with con_notizia.app.state.sessioni() as s:
        a = s.query(Notizia).one().id
        altra = Notizia(
            tipo="arxiv",
            url="x",
            fonte="cs.CR",
            titolo="Paper",
            riassunto="r",
            pubblicata_il=adesso(),
            scoperta_il=adesso(),
        )
        s.add(altra)
        s.commit()
        b = altra.id
    creato = remoto.post("/grafi", data={"nome": "Dal telefono"})
    id = int(creato.headers["HX-Redirect"].removeprefix("/grafi/"))
    assert "Aggiunta al grafo" in remoto.post(f"/notizie/{a}/aggiungi-a-grafo", data={"grafo": id}).text
    assert remoto.post(f"/grafi/{id}/notizie", json={"notizia": b}).status_code == 200
    sezione = int(remoto.post(f"/grafi/{id}/sezioni", json={}).json()["sezioni"][0]["id"][1:])
    stato = remoto.post(f"/grafi/{id}/collegamenti", json={"da": a, "a": b}).json()
    freccia = int(stato["collegamenti"][0]["id"][1:])
    assert remoto.post(f"/notizie/{a}/nota", data={"testo": "<p>nota</p>"}).status_code == 204

    for corpo in ({"notizie": [a]}, {"collegamenti": [freccia]}, {"sezioni": [sezione]}):
        assert remoto.post(f"/grafi/{id}/togli", json=corpo).status_code == 403
    assert remoto.post(f"/grafi/{id}/elimina").status_code == 403
    dopo = _dati(remoto.get(f"/grafi/{id}").text)["stato"]
    assert (len(dopo["notizie"]), len(dopo["sezioni"]), len(dopo["collegamenti"])) == (2, 1, 1)
    assert "Solo dal PC" in remoto.get("/grafi").text


def test_una_notizia_tolta_dall_unico_grafo_scade_alla_pulizia_dopo(con_notizia):
    """ACC-16 (GRA-08): senza cuore e vecchia resta finché sta in un grafo; tolta, la pulizia la cancella."""
    c = con_notizia
    with c.app.state.sessioni() as s:
        n = s.query(Notizia).one()
        n.cuore, n.pubblicata_il = False, adesso() - timedelta(days=30)
        g = grafi.crea(s, "Agenti")
        grafi.aggiungi_notizia(s, g.id, n.id)
        id, notizia = g.id, n.id
        assert notizie.cancella_scadute(s) == 0
    assert _dati(c.get(f"/grafi/{id}").text)["stato"]["info"][f"n{notizia}"]["vecchia"] is True
    assert c.post(f"/grafi/{id}/togli", json={"notizie": [notizia]}).json()["notizie"] == []
    with c.app.state.sessioni() as s:
        assert notizie.cancella_scadute(s) == 1
        assert s.get(Notizia, notizia) is None


def _dati(pagina: str) -> dict:
    """I dati che la pagina del grafo passa a static/grafo.js."""
    return json.loads(pagina.split('<script id="dati-grafo" type="application/json">')[1].split("</script>")[0])


def test_pagina_del_grafo_e_modifiche_in_json(con_notizia):
    c = con_notizia
    with c.app.state.sessioni() as s:
        g = grafi.crea(s, "Agenti </script><b>")
        notizia = s.query(Notizia).one().id
        s.query(Notizia).one().nota = "<p>già scritta</p>"
        s.commit()
    pagina = c.get(f"/grafi/{g.id}").text
    assert "</script><b>" not in pagina.split("<main")[1]  # il nome sta nel JSON senza chiudere lo script
    dati = _dati(pagina)
    assert dati["stato"]["nome"] == "Agenti </script><b>" and dati["fuori_casa"] is False
    assert c.get("/grafi/9999").status_code == 404

    trovate = c.get(f"/grafi/{g.id}/cerca", params={"q": "collegare"}).json()
    assert [t["id"] for t in trovate] == [f"n{notizia}"] and trovate[0]["tipo_nome"] == "Sito"
    stato = c.post(f"/grafi/{g.id}/sezioni", json={}).json()
    sezione = stato["sezioni"][0]["id"]
    stato = c.post(f"/grafi/{g.id}/notizie", json={"notizia": notizia, "sezione": int(sezione[1:])}).json()
    assert stato["notizie"] == [{"id": f"n{notizia}", "sezione": sezione}]
    assert stato["info"][f"n{notizia}"]["nota"] == "<p>già scritta</p>"
    assert c.get(f"/grafi/{g.id}/cerca").json() == []  # già nel grafo
    assert c.post(f"/grafi/{g.id}/notizie", json={"notizia": notizia}).status_code == 422

    stato = c.post(f"/grafi/{g.id}/sezioni/{sezione[1:]}", json={"titolo": "Difese", "colore": grafi.COLORI[2]}).json()
    assert stato["sezioni"][0] | {"id": None} == {
        "id": None,
        "titolo": "Difese",
        "colore": grafi.COLORI[2],
        "genitore": None,
    }
    assert c.post(f"/grafi/{g.id}/sezioni/{sezione[1:]}", json={"titolo": ""}).json()["detail"].startswith("Scrivi")
    stato = c.post(f"/grafi/{g.id}/notizie/{notizia}", json={"sezione": None}).json()
    assert stato["notizie"][0]["sezione"] is None

    disposizione = {"posizioni": {f"n{notizia}": {"x": 20, "y": 40, "fissa": True}}, "lati": {}, "tratti": {}}
    assert c.post(f"/grafi/{g.id}/disposizione", json={"nodi": disposizione}).status_code == 204
    assert c.post(f"/grafi/{g.id}/visualizzazione", json={"vista": "nodi"}).status_code == 204
    assert c.post(f"/grafi/{g.id}/visualizzazione", json={"vista": "obliqua"}).status_code == 422
    stato = _dati(c.get(f"/grafi/{g.id}").text)["stato"]
    assert stato["visualizzazione"] == "nodi" and stato["disposizione"]["nodi"]["posizioni"][f"n{notizia}"]["x"] == 20

    stato = c.post(f"/grafi/{g.id}/togli", json={"notizie": [notizia], "sezioni": [int(sezione[1:])]}).json()
    assert stato["notizie"] == [] and stato["sezioni"] == []


def test_frecce_dalla_pagina_e_togliere_solo_dal_pc(con_notizia):
    c = con_notizia
    with c.app.state.sessioni() as s:
        g = grafi.crea(s, "Agenti")
        prima = s.query(Notizia).one()
        seconda = Notizia(
            tipo="arxiv",
            url="x",
            fonte="cs.CR",
            titolo="Paper",
            riassunto="r",
            pubblicata_il=adesso(),
            scoperta_il=adesso(),
        )
        s.add(seconda)
        s.commit()
        a, b = prima.id, seconda.id
        grafi.aggiungi_notizia(s, g.id, a)
        grafi.aggiungi_notizia(s, g.id, b)
    stato = c.post(f"/grafi/{g.id}/collegamenti", json={"da": a, "a": b}).json()
    freccia = stato["collegamenti"][0]
    assert (freccia["da"], freccia["a"], freccia["etichetta"]) == (f"n{a}", f"n{b}", "")
    assert c.post(f"/grafi/{g.id}/collegamenti", json={"da": a, "a": b}).status_code == 422
    stato = c.post(
        f"/grafi/{g.id}/collegamenti/{freccia['id'][1:]}", json={"etichetta": "cita", "da": b, "a": a}
    ).json()
    assert stato["collegamenti"][0] | {"id": None} == {"id": None, "da": f"n{b}", "a": f"n{a}", "etichetta": "cita"}

    remoto = da_fuori(c.app)
    assert _dati(remoto.get(f"/grafi/{g.id}").text)["fuori_casa"] is True
    assert remoto.post(f"/grafi/{g.id}/sezioni", json={}).status_code == 200  # aggiungere e modificare sì
    assert remoto.post(f"/grafi/{g.id}/togli", json={"collegamenti": [int(freccia["id"][1:])]}).status_code == 403
    assert c.post(f"/grafi/{g.id}/togli", json={"collegamenti": [int(freccia["id"][1:])]}).json()["collegamenti"] == []
