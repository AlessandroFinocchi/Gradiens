from datetime import timedelta

import pytest

from gradiens.dati import esecuzioni, impostazioni, interessi, notizie
from gradiens.dati import siti as dati_siti
from gradiens.dati.database import crea_motore, fabbrica_sessioni, migra
from gradiens.dati.impostazioni import ImpostazioneNonValida
from gradiens.dati.modelli import Esecuzione, Grafo, Notizia, NotiziaInGrafo, Pertinenza
from gradiens.dati.notizie import Filtri, adesso


@pytest.fixture
def s(tmp_path):
    motore = crea_motore(tmp_path / "prova.db")
    migra(motore)
    with fabbrica_sessioni(motore)() as sessione:
        yield sessione


def notizia(s, url, tipo="arxiv", giorni_fa=1, cuore=False, punteggi=(), fonte="cs.CR", altre=None):
    quando = adesso() - timedelta(days=giorni_fa)
    n = Notizia(
        tipo=tipo,
        url=url,
        fonte=fonte,
        altre_categorie=altre,
        titolo=url,
        riassunto="r",
        pubblicata_il=quando,
        scoperta_il=quando,
        cuore=cuore,
    )
    n.pertinenze = [Pertinenza(interesse_id=i, punteggio=p) for i, p in punteggi]
    s.add(n)
    s.commit()
    return n


def titoli(lista):
    return [n.url for n in lista]


def test_notizie_mostrate_solo_sopra_soglia_e_negli_ultimi_7_giorni(s):
    sic = interessi.aggiungi(s, "Sicurezza", "attacchi")
    notizia(s, "alta", punteggi=[(sic.id, 90)])
    notizia(s, "bassa", punteggi=[(sic.id, 40)])
    notizia(s, "vecchia", giorni_fa=8, punteggi=[(sic.id, 95)])
    notizia(s, "sulla-soglia", punteggi=[(sic.id, 60)])
    assert titoli(notizie.elenca(s, Filtri(), soglia=60)) == ["alta", "sulla-soglia"]


def test_ogni_fonte_puo_avere_la_sua_soglia(s):
    """ESE-06, decisione 73: la soglia della fonte vale al posto della generale; a 0 si vede anche una notizia
    senza pertinenze, ma non quando si filtra per interesse."""
    sic = interessi.aggiungi(s, "Sicurezza", "attacchi")
    impostazioni.aggiungi_canale(s, "UC" + "a" * 22, "Canale")
    impostazioni.salva_soglia(s, impostazioni.canali_youtube(s)[0], 0)
    dati_siti.aggiungi(s, "https://www.nature.com/news", {})
    impostazioni.salva_soglia(s, dati_siti.elenca(s)[0], 80)
    notizia(s, "video-senza-pertinenze", tipo="video", fonte="Canale")
    notizia(s, "short-basso", tipo="short", fonte="Canale", punteggi=[(sic.id, 10)])
    notizia(s, "nature-70", tipo="sito", fonte="nature.com", punteggi=[(sic.id, 70)])
    notizia(s, "nature-85", tipo="sito", fonte="nature.com", punteggi=[(sic.id, 85)])
    notizia(s, "altro-sito-70", tipo="sito", fonte="altro.it", punteggi=[(sic.id, 70)])
    notizia(s, "paper-con-lo-stesso-nome", fonte="Canale", punteggi=[(sic.id, 10)])  # la soglia è del canale
    assert set(titoli(notizie.elenca(s, Filtri(), 60))) == {
        "video-senza-pertinenze",
        "short-basso",
        "nature-85",
        "altro-sito-70",
    }
    assert set(titoli(notizie.elenca(s, Filtri(interessi=[sic.id]), 60))) == {
        "short-basso",
        "nature-85",
        "altro-sito-70",
    }


def test_un_paper_e_di_tutte_le_sue_categorie_con_la_soglia_piu_bassa(s):
    """ARX-01, decisione 77: si trova con ogni sua categoria, una volta sola, e basta la soglia più bassa tra le
    loro; una categoria senza soglia conta con quella generale. La regola è la stessa al salvataggio."""
    sic = interessi.aggiungi(s, "Sicurezza", "attacchi")
    for codice, soglia in (("cs.AI", 70), ("cs.MA", 40), ("cs.LG", None)):
        impostazioni.aggiungi_categoria(s, codice)
        impostazioni.salva_soglia(s, next(c for c in impostazioni.elenca_categorie(s) if c.codice == codice), soglia)
    casi = [  # fonte, altre categorie, punteggio, soglia attesa
        ("cs.AI", None, 65, 70),
        ("cs.AI", "cs.MA", 45, 40),
        ("cs.MA", "cs.AI", 46, 40),
        ("cs.AI", "cs.LG cs.MA", 35, 40),
        ("cs.AI", "cs.LG", 62, 60),
        ("cs.AI", "cs.LG", 55, 60),
        ("cs.NE", None, 61, 60),  # categoria non più seguita: la generale
    ]
    soglie = notizie.soglie_fonti(s, 60)
    for n, (fonte, altre, punteggio, attesa) in enumerate(casi):
        salvata = notizia(s, str(n), fonte=fonte, altre=altre, punteggi=[(sic.id, punteggio)])
        assert notizie.soglia_di(soglie, 60, "arxiv", salvata.fonti) == attesa
    assert sorted(titoli(notizie.elenca(s, Filtri(), 60))) == ["1", "2", "4", "6"]
    assert sorted(titoli(notizie.elenca(s, Filtri(fonti=["cs.MA"]), 60))) == ["1", "2"]
    assert sorted(titoli(notizie.elenca(s, Filtri(fonti=["cs.AI", "cs.MA"]), 60))) == ["1", "2", "4"]
    assert titoli(notizie.elenca(s, Filtri(fonti=["cs.M"]), 60)) == []  # il codice intero, non un pezzo
    assert sorted(titoli(notizie.elenca(s, Filtri(testo="cs.lg"), 60))) == ["4"]
    assert list(notizie.fonti(s, ["arxiv"], {})) == ["cs.AI", "cs.LG", "cs.MA", "cs.NE"]


def test_soglia_di_una_fonte_da_0_a_100_o_vuota():
    assert [impostazioni.soglia_fonte(t) for t in ("", " 0 ", "100")] == [None, 0, 100]
    for sbagliata in ("101", "-1", "abc", "5.5"):
        with pytest.raises(ImpostazioneNonValida):
            impostazioni.soglia_fonte(sbagliata)


def test_ordinamento_per_interesse_filtrato_e_per_data(s):
    a = interessi.aggiungi(s, "A", "a")
    b = interessi.aggiungi(s, "B", "b")
    notizia(s, "forte-in-a", giorni_fa=3, punteggi=[(a.id, 95), (b.id, 61)])
    notizia(s, "forte-in-b", giorni_fa=1, punteggi=[(a.id, 70), (b.id, 99)])
    assert titoli(notizie.elenca(s, Filtri(), 60)) == ["forte-in-b", "forte-in-a"]
    assert titoli(notizie.elenca(s, Filtri(interessi=[a.id]), 60)) == ["forte-in-a", "forte-in-b"]
    # più interessi in OR: conta il punteggio più alto tra quelli scelti
    assert titoli(notizie.elenca(s, Filtri(interessi=[a.id, b.id]), 60)) == ["forte-in-b", "forte-in-a"]
    assert titoli(notizie.elenca(s, Filtri(ordine="data", crescente=True), 60)) == ["forte-in-a", "forte-in-b"]


def test_filtri_tipo_fonte_cuore(s):
    a = interessi.aggiungi(s, "A", "a")
    notizia(s, "paper", punteggi=[(a.id, 80)], cuore=True)
    notizia(s, "video", tipo="video", fonte="Lab", punteggi=[(a.id, 80)])
    assert titoli(notizie.elenca(s, Filtri(tipi=["video"]), 60)) == ["video"]
    assert titoli(notizie.elenca(s, Filtri(fonti=["cs.CR"]), 60)) == ["paper"]
    assert set(titoli(notizie.elenca(s, Filtri(fonti=["cs.CR", "Lab"]), 60))) == {"paper", "video"}
    assert titoli(notizie.elenca(s, Filtri(solo_cuore=True), 60)) == ["paper"]


def test_fonti_dei_tipi_scelti_con_il_nome_delle_categorie(s):
    impostazioni.aggiungi_categoria(s, "cs.CR", "Crittografia e Sicurezza")
    notizia(s, "paper")
    notizia(s, "paper-ml", fonte="cs.LG")  # categoria principale non scelta: resta il codice
    notizia(s, "sito", tipo="sito", fonte="hwupgrade.it")
    notizia(s, "video", tipo="video", fonte="Lab")
    nomi = impostazioni.nomi_categorie(s)
    assert nomi == {"cs.CR": "Crittografia e Sicurezza"}
    tutte = {"cs.CR": "Crittografia e Sicurezza", "cs.LG": "cs.LG", "hwupgrade.it": "hwupgrade.it", "Lab": "Lab"}
    assert notizie.fonti(s, [], nomi) == tutte
    assert list(notizie.fonti(s, [], nomi)) == ["cs.CR", "cs.LG", "hwupgrade.it", "Lab"]  # in ordine di nome
    assert notizie.fonti(s, ["arxiv"], nomi) == {"cs.CR": "Crittografia e Sicurezza", "cs.LG": "cs.LG"}
    assert notizie.fonti(s, ["arxiv", "sito"], nomi).keys() == {"cs.CR", "cs.LG", "hwupgrade.it"}
    nome = notizie.nome_fonte
    assert nome(Notizia(tipo="sito", fonte="cs.CR"), nomi) == "cs.CR"  # il nome vale solo per arXiv
    assert nome(Notizia(tipo="arxiv", fonte="cs.LG", altre_categorie="cs.CR"), nomi) == (
        "cs.LG, Crittografia e Sicurezza"
    )


def test_archivio_tiene_le_notizie_con_cuore_anche_vecchie_e_senza_interesse(s):
    a = interessi.aggiungi(s, "A", "a")
    interessi.aggiungi(s, "B", "b")
    notizia(s, "vecchia-col-cuore", giorni_fa=40, cuore=True, punteggi=[(a.id, 80)])
    notizia(s, "senza-cuore", punteggi=[(a.id, 80)])
    interessi.elimina(s, a.id)  # INT-09: in archivio resta, senza punteggi
    s.expire_all()
    archivio = notizie.elenca(s, Filtri(archivio=True), 60)
    assert titoli(archivio) == ["vecchia-col-cuore"]
    assert archivio[0].pertinenze == []


def test_cancellazione_dopo_7_giorni_tranne_l_archivio(s):
    a = interessi.aggiungi(s, "A", "a")
    notizia(s, "recente", giorni_fa=6, punteggi=[(a.id, 80)])
    notizia(s, "vecchia", giorni_fa=8, punteggi=[(a.id, 80)])
    notizia(s, "vecchia-con-cuore", giorni_fa=30, cuore=True, punteggi=[(a.id, 80)])
    assert notizie.cancella_scadute(s) == 1
    assert sorted(n.url for n in s.query(Notizia)) == ["recente", "vecchia-con-cuore"]
    assert s.query(Pertinenza).count() == 2  # i punteggi della notizia cancellata se ne vanno con lei


def test_una_notizia_in_un_grafo_non_scade_finche_non_esce_dall_ultimo(s):
    """GRA-08: il grafo protegge la notizia senza metterle il cuore; GRA-15: la nota non la protegge."""
    vecchia = notizia(s, "nel-grafo", giorni_fa=30)
    con_nota = notizia(s, "con-nota", giorni_fa=30)
    con_nota.nota = "<p>da rileggere</p>"
    uno, due = Grafo(nome="Uno", **_date_grafo()), Grafo(nome="Due", **_date_grafo())
    s.add_all([uno, due])
    s.flush()
    s.add_all([NotiziaInGrafo(grafo_id=g.id, notizia_id=vecchia.id, aggiunta_il=adesso()) for g in (uno, due)])
    s.commit()
    assert notizie.cancella_scadute(s) == 1  # solo quella con la nota
    assert not vecchia.cuore

    s.delete(uno)  # eliminare un grafo toglie la notizia da quel grafo, non dagli altri
    s.commit()
    assert notizie.cancella_scadute(s) == 0
    s.delete(due)
    s.commit()
    assert notizie.cancella_scadute(s) == 1
    assert s.query(Notizia).count() == 0


def _date_grafo():
    return {"creato_il": adesso(), "modificato_il": adesso()}


def test_in_evidenza_le_migliori_3_per_fonte_delle_ultime_24_ore(s):
    a = interessi.aggiungi(s, "A", "a")
    for punteggio in [95, 90, 85, 80]:
        notizia(s, f"paper-{punteggio}", giorni_fa=0, punteggi=[(a.id, punteggio)])
    notizia(s, "paper-sotto-soglia", giorni_fa=0, punteggi=[(a.id, 50)])
    vecchio = notizia(s, "paper-di-ieri-l-altro", giorni_fa=0, punteggi=[(a.id, 99)])
    vecchio.scoperta_il = adesso() - timedelta(hours=30)
    notizia(s, "short", tipo="short", fonte="Lab", giorni_fa=0, punteggi=[(a.id, 70)])
    s.commit()
    gruppi = notizie.in_evidenza(s, 60)
    assert titoli(gruppi["arxiv"]) == ["paper-95", "paper-90", "paper-85"]
    assert titoli(gruppi["youtube"]) == ["short"] and gruppi["siti"] == []


def test_riepilogo_di_un_esecuzione_anche_nel_formato_vecchio(s):
    e = esecuzioni.inizia(s, "cli")
    esecuzioni.termina(
        s,
        e.id,
        "completata",
        {
            "durata_s": 12.5,
            "fonti": {
                "siti": {
                    "esaminate": 5,
                    "mostrate": 2,
                    "errori": 1,
                    "stati": [{"fonte": "a.it", "stato": "ok"}, {"fonte": "b.it", "stato": "accesso bloccato"}],
                },
                "arxiv": {"esaminate": 3, "mostrate": 1, "errori": 0, "problemi": [{"fonte": "cs.CR", "stato": "x"}]},
            },
            "token": {"prefiltro": {"ingresso": 100, "uscita": 10}, "elaborazione": {"ingresso": 1000, "uscita": 90}},
        },
    )
    r = esecuzioni.riepilogo(s.get(Esecuzione, e.id))
    assert (r["totali"]["esaminate"], r["totali"]["mostrate"], r["totali"]["errori"], r["totali"]["token"]) == (
        8,
        3,
        1,
        1200,
    )
    assert [st["fonte"] for st in r["stati"]] == ["b.it", "a.it"]  # prima i problemi
    assert len(r["problemi"]) == 1 and r["escluse"] == []
    assert esecuzioni.riepilogo(esecuzioni.inizia(s, "cli"))["totali"]["esaminate"] == 0  # in corso: vuoto


def test_cuore(s):
    n = notizia(s, "x")
    assert notizie.imposta_cuore(s, n.id, True).cuore
    assert not notizie.imposta_cuore(s, n.id, False).cuore


def test_registro_delle_notizie_viste(s):
    notizie.segna_viste(s, ["u1", "u2", "u1"])
    s.commit()
    assert notizie.gia_viste(s, ["u1", "u3"]) == {"u1"}


def test_almeno_un_interesse_e_nomi_unici(s):
    unico = interessi.aggiungi(s, "Unico", "d")
    with pytest.raises(ImpostazioneNonValida):
        interessi.elimina(s, unico.id)
    with pytest.raises(ImpostazioneNonValida):
        interessi.aggiungi(s, "Unico", "altra")
    with pytest.raises(ImpostazioneNonValida):
        interessi.aggiungi(s, "  ", "d")


def test_categorie_arxiv_validate(s):
    impostazioni.aggiungi_categoria(s, " cs.CR ")
    impostazioni.aggiungi_categoria(s, "cs.CR", " Sicurezza ")  # già presente: cambia solo il nome
    assert [(c.codice, c.nome) for c in impostazioni.elenca_categorie(s)] == [("cs.CR", "Sicurezza")]
    with pytest.raises(ImpostazioneNonValida):
        impostazioni.aggiungi_categoria(s, "cs.AI", "x" * 101)
    assert impostazioni.categorie_arxiv(s) == ["cs.CR"]
    with pytest.raises(ImpostazioneNonValida):
        impostazioni.aggiungi_categoria(s, "cs.CR OR 1=1")
    impostazioni.rimuovi_categoria(s, "cs.CR")  # anche l'ultima: arXiv è facoltativo (decisione 56 dei requisiti)
    assert impostazioni.categorie_arxiv(s) == []


def test_esecuzioni_rimaste_in_corso_diventano_interrotte(s):
    e = esecuzioni.inizia(s, "cli")
    assert esecuzioni.segna_interrotte(s) == 1
    s.expire_all()
    assert s.get(Esecuzione, e.id).stato == "interrotta"
    assert s.get(Esecuzione, e.id).motivo == "Gradiens è stato spento durante l'esecuzione."


def test_ricerca_su_titolo_traduzione_riassunto_e_fonte(s):
    a = interessi.aggiungi(s, "A", "a")
    ransomware = notizia(s, "rw", punteggi=[(a.id, 80)], cuore=True)
    ransomware.titolo, ransomware.titolo_it, ransomware.riassunto = (
        "Ransomware hits hospital",
        "Ransomware colpisce un ospedale",
        "Attacco all'ASL di Roma.",
    )
    notizia(s, "chip", tipo="sito", fonte="hwupgrade.it", punteggi=[(a.id, 80)])
    notizia(s, "100%", punteggi=[(a.id, 80)])
    s.commit()
    cerca = lambda testo, **altri: titoli(notizie.elenca(s, Filtri(testo=testo, **altri), 60))  # noqa: E731
    assert cerca("RANSOMWARE") == ["rw"]  # maiuscole e minuscole
    assert cerca("ospedale roma") == ["rw"]  # ogni parola, anche in campi diversi
    assert cerca("ospedale milano") == []
    assert cerca("hwupgrade") == ["chip"]  # anche la fonte
    assert cerca("%") == ["100%"]  # i caratteri speciali di LIKE valgono come testo
    assert titoli(notizie.elenca(s, Filtri(archivio=True, testo="asl"), 60)) == ["rw"]  # anche nell'Archivio
