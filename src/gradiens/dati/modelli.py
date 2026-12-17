"""Tabelle del database. Ogni modifica qui richiede una migrazione in `migrazioni/versions/`.

Le date sono salvate in UTC senza fuso orario; la dashboard le mostra nell'ora locale.
"""

from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, ForeignKeyConstraint, String, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

TEMI = ("auto", "light", "dark")
TIPI_NOTIZIA = ("arxiv", "sito", "video", "short")
FONTE_DI_TIPO = {"arxiv": "arxiv", "video": "youtube", "short": "youtube", "sito": "siti"}
VISUALIZZAZIONI = ("riquadri", "nodi")  # GRA-05
TETTO_ARXIV = 30  # ARX-03: paper per esecuzione di una categoria appena aggiunta


class Base(DeclarativeBase):
    pass


class Impostazioni(Base):
    """Impostazioni modificabili dalla dashboard. Ha sempre una sola riga, con id 1."""

    __tablename__ = "impostazioni"
    __table_args__ = (CheckConstraint(f"tema IN {TEMI}", name="tema_valido"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    tema: Mapped[str] = mapped_column(String(5), default="auto")
    soglia: Mapped[int] = mapped_column(default=60)  # ESE-06
    finestra_giorni: Mapped[int] = mapped_column(default=7)  # ESE-03
    provider_prefiltro: Mapped[str] = mapped_column(String(20), default="claude-code")  # LLM-03
    modello_prefiltro: Mapped[str] = mapped_column(String(60), default="haiku")
    provider_elaborazione: Mapped[str] = mapped_column(String(20), default="claude-code")
    modello_elaborazione: Mapped[str] = mapped_column(String(60), default="haiku")
    escludi_sponsorizzati: Mapped[bool] = mapped_column(default=True)  # WEB-23
    escludi_pagamento: Mapped[bool] = mapped_column(default=True)  # WEB-23
    orario_programmato: Mapped[str] = mapped_column(String(5), default="07:00")  # ESE-01, "HH:MM" nell'ora del PC
    programmazione_in_pausa: Mapped[bool] = mapped_column(default=False)  # TG-10
    # TG-01: il token sta nel .env; qui il nome del bot e l'unica chat autorizzata (TG-02).
    telegram_bot: Mapped[str | None] = mapped_column(String(64))
    telegram_chat_id: Mapped[int | None] = mapped_column(BigInteger)
    telegram_chat_nome: Mapped[str | None] = mapped_column(String(200))
    ultima_proposta_interesse_il: Mapped[datetime | None]  # INT-06: contano i cuori messi dopo questa data
    configurazione_completata: Mapped[bool] = mapped_column(default=False)  # UI-11: la procedura guidata non torna
    # ADR 0013: dashboard da fuori casa con Tailscale Serve. Il nome resta salvato anche ad accesso spento.
    accesso_remoto: Mapped[bool] = mapped_column(default=False)
    indirizzo_remoto: Mapped[str | None] = mapped_column(String(253))  # solo il nome, es. "pc.tail1234.ts.net"
    sidebar_fissa: Mapped[bool] = mapped_column(default=False)  # UI-01: resta espansa (clic sul simbolo)


class Interesse(Base):
    __tablename__ = "interessi"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(80), unique=True)
    descrizione: Mapped[str] = mapped_column(Text)


class CanaleYoutube(Base):
    __tablename__ = "canali_youtube"

    id: Mapped[str] = mapped_column(String(24), primary_key=True)  # UC…
    nome: Mapped[str] = mapped_column(String(200))
    soglia: Mapped[int | None]  # ESE-06, decisione 73: vuota = quella generale


class Sito(Base):
    """Un sito seguito, con il suo profilo (WEB-02) e lo stato dell'ultima raccolta (WEB-26)."""

    __tablename__ = "siti"

    id: Mapped[int] = mapped_column(primary_key=True)
    url: Mapped[str] = mapped_column(String(1000), unique=True)
    profilo: Mapped[str] = mapped_column(Text)  # JSON di fonti.siti.Profilo
    profilo_precedente: Mapped[str | None] = mapped_column(Text)  # dopo una rigenerazione, per le differenze (WEB-25)
    stato: Mapped[str | None] = mapped_column(String(40))
    dettaglio: Mapped[str | None] = mapped_column(Text)
    guasti_consecutivi: Mapped[int] = mapped_column(default=0)  # 3 di fila: si rigenera il profilo (WEB-24)
    # ADR 0011: la raccolta successiva cerca da qui, se finestra e profilo sono quelli dell'impronta `coperto_con`.
    coperto_fino_a: Mapped[datetime | None]
    coperto_con: Mapped[str | None] = mapped_column(String(64))
    soglia: Mapped[int | None]  # ESE-06, decisione 73: vuota = quella generale


class CategoriaArxiv(Base):
    __tablename__ = "categorie_arxiv"

    codice: Mapped[str] = mapped_column(String(32), primary_key=True)  # es. cs.CR
    nome: Mapped[str | None] = mapped_column(String(100))  # es. "Crittografia e Sicurezza", per i filtri
    soglia: Mapped[int | None]  # ESE-06, decisione 73: vuota = quella generale
    tetto: Mapped[int] = mapped_column(default=TETTO_ARXIV)  # ARX-03, decisione 78: paper per esecuzione


class Esecuzione(Base):
    __tablename__ = "esecuzioni"

    id: Mapped[int] = mapped_column(primary_key=True)
    avviata_il: Mapped[datetime]
    finita_il: Mapped[datetime | None]
    avviata_da: Mapped[str] = mapped_column(String(20))  # dashboard, cli, telegram, programmazione
    stato: Mapped[str] = mapped_column(String(10), default="in_corso")
    motivo: Mapped[str | None] = mapped_column(Text)
    metriche: Mapped[str | None] = mapped_column(Text)  # JSON: per tipo di fonte e token per ruolo


class Notizia(Base):
    __tablename__ = "notizie"

    id: Mapped[int] = mapped_column(primary_key=True)
    tipo: Mapped[str] = mapped_column(String(6))
    url: Mapped[str] = mapped_column(String(1000), unique=True)
    fonte: Mapped[str] = mapped_column(String(200))
    # ARX-01: le altre categorie seguite di un paper, oltre a `fonte`, separate da uno spazio
    altre_categorie: Mapped[str | None] = mapped_column(Text)
    titolo: Mapped[str] = mapped_column(Text)  # titolo originale
    titolo_it: Mapped[str | None] = mapped_column(Text)  # solo se l'originale non è in italiano
    sommario: Mapped[str | None] = mapped_column(Text)  # es. l'abstract di arXiv (ARX-04)
    riassunto: Mapped[str] = mapped_column(Text)
    pubblicata_il: Mapped[datetime]  # per le date incerte è la data di scoperta (WEB-15)
    data_incerta: Mapped[bool] = mapped_column(default=False)
    scoperta_il: Mapped[datetime]
    stato: Mapped[str | None] = mapped_column(String(40))  # es. "contenuto parziale"
    cuore: Mapped[bool] = mapped_column(default=False, index=True)
    cuore_il: Mapped[datetime | None]  # quando è stato messo il cuore (INT-04, INT-06)
    esecuzione_id: Mapped[int | None] = mapped_column(ForeignKey("esecuzioni.id", ondelete="SET NULL"))
    argomento_id: Mapped[int | None] = mapped_column(
        ForeignKey("argomenti.id", ondelete="SET NULL"), index=True
    )  # ESE-08
    nota: Mapped[str | None] = mapped_column(Text)  # GRA-15: HTML ridotto ai soli tag della barra di formattazione

    argomento: Mapped[Argomento | None] = relationship(back_populates="notizie")

    pertinenze: Mapped[list[Pertinenza]] = relationship(
        back_populates="notizia", cascade="all, delete-orphan", order_by="Pertinenza.punteggio.desc()"
    )

    @property
    def fonti(self) -> list[str]:
        """La fonte e, per un paper, tutte le sue categorie seguite (ARX-01)."""
        return [self.fonte, *(self.altre_categorie or "").split()]


class Argomento(Base):
    """Un singolo evento e la sua evoluzione (ESE-08), oppure un tema scelto dall'utente (ESE-08b)."""

    __tablename__ = "argomenti"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(200))
    creato_il: Mapped[datetime]
    # ESE-08b: raccoglie ogni notizia sul soggetto, resta anche vuoto; la descrizione la legge l'LLM.
    tema: Mapped[bool] = mapped_column(default=False)
    descrizione: Mapped[str | None] = mapped_column(Text)
    # Riassunto dell'evoluzione, chiesto dall'utente (decisione 72): quando e su quante notizie è stato scritto.
    evoluzione: Mapped[str | None] = mapped_column(Text)
    evoluzione_il: Mapped[datetime | None]
    evoluzione_notizie: Mapped[int | None]

    notizie: Mapped[list[Notizia]] = relationship(back_populates="argomento", order_by="Notizia.pubblicata_il.desc()")


class Pertinenza(Base):
    __tablename__ = "pertinenze"

    notizia_id: Mapped[int] = mapped_column(ForeignKey("notizie.id", ondelete="CASCADE"), primary_key=True)
    interesse_id: Mapped[int] = mapped_column(ForeignKey("interessi.id", ondelete="CASCADE"), primary_key=True)
    punteggio: Mapped[int]

    notizia: Mapped[Notizia] = relationship(back_populates="pertinenze")
    interesse: Mapped[Interesse] = relationship()


class Proposta(Base):
    """Proposta dell'LLM da approvare (INT-06): un interesse nuovo con nome e descrizione."""

    __tablename__ = "proposte"

    id: Mapped[int] = mapped_column(primary_key=True)
    testo: Mapped[str] = mapped_column(Text)  # descrizione del nuovo interesse
    nome: Mapped[str | None] = mapped_column(String(80))
    notizie: Mapped[int]  # notizie con il cuore da cui nasce
    creata_il: Mapped[datetime]


class NotiziaVista(Base):
    """Registro delle notizie già viste, scartate comprese: non si rivalutano (ESE-07)."""

    __tablename__ = "notizie_viste"

    url: Mapped[str] = mapped_column(String(1000), primary_key=True)
    vista_il: Mapped[datetime]


class NotiziaDaRiprovare(Base):
    """Notizie rimandate perché la fonte ha limitato le richieste (es. YouTube che blocca l'IP): si riprovano
    alle esecuzioni successive anche se sono uscite dal feed, finché restano nella finestra di raccolta."""

    __tablename__ = "notizie_da_riprovare"

    url: Mapped[str] = mapped_column(String(1000), primary_key=True)
    tipo: Mapped[str] = mapped_column(String(6))
    fonte: Mapped[str] = mapped_column(String(200))
    titolo: Mapped[str] = mapped_column(Text)
    sommario: Mapped[str] = mapped_column(Text)
    pubblicata_il: Mapped[datetime]


class Grafo(Base):
    """Notizie collegate a mano dall'utente (GRA-01), con sezioni e collegamenti.

    La disposizione (GRA-06, GRA-12) è un JSON per visualizzazione, come lo tiene la pagina del grafo:
    `{"posizioni": {nodo: {x, y, fissa}}, "lati": {freccia: {da, a}}, "tratti": {freccia: [{x, y}]}}`, con i nodi
    scritti "radice", "n<id notizia>", "s<id sezione>" e le frecce "c<id collegamento>" (ADR 0014)."""

    __tablename__ = "grafi"
    __table_args__ = (CheckConstraint(f"visualizzazione IN {VISUALIZZAZIONI}", name="visualizzazione_valida"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(200))
    visualizzazione: Mapped[str] = mapped_column(String(8), default="riquadri")
    creato_il: Mapped[datetime]
    modificato_il: Mapped[datetime]  # GRA-10: la pagina Grafi mette prima i modificati di recente
    disposizione_riquadri: Mapped[str | None] = mapped_column(Text)
    disposizione_nodi: Mapped[str | None] = mapped_column(Text)


class SezioneGrafo(Base):
    """Parte di un grafo con titolo e colore (GRA-02). Senza genitore sta sotto la radice."""

    __tablename__ = "sezioni_grafi"

    id: Mapped[int] = mapped_column(primary_key=True)
    grafo_id: Mapped[int] = mapped_column(ForeignKey("grafi.id", ondelete="CASCADE"), index=True)
    titolo: Mapped[str] = mapped_column(String(200))
    colore: Mapped[str] = mapped_column(String(7))  # "#rrggbb", uno dei colori proposti dalla pagina del grafo
    # Eliminando una sezione il contenuto passa al genitore (GRA-09): lo fa il codice, non il database.
    genitore_id: Mapped[int | None] = mapped_column(ForeignKey("sezioni_grafi.id", ondelete="SET NULL"))


class NotiziaInGrafo(Base):
    """Una notizia in un grafo, al più una volta (GRA-01). Finché ce n'è una, la notizia non scade (GRA-08)."""

    __tablename__ = "notizie_grafi"

    grafo_id: Mapped[int] = mapped_column(ForeignKey("grafi.id", ondelete="CASCADE"), primary_key=True)
    notizia_id: Mapped[int] = mapped_column(ForeignKey("notizie.id", ondelete="CASCADE"), primary_key=True, index=True)
    sezione_id: Mapped[int | None] = mapped_column(ForeignKey("sezioni_grafi.id", ondelete="SET NULL"))
    aggiunta_il: Mapped[datetime]


class Collegamento(Base):
    """Freccia tra due notizie dello stesso grafo, al più una per verso (GRA-03). Le chiavi esterne puntano alle
    notizie nel grafo: togliendo una notizia dal grafo spariscono anche le sue frecce (GRA-09)."""

    __tablename__ = "collegamenti"
    __table_args__ = (
        ForeignKeyConstraint(
            ["grafo_id", "da_id"], ["notizie_grafi.grafo_id", "notizie_grafi.notizia_id"], ondelete="CASCADE"
        ),
        ForeignKeyConstraint(
            ["grafo_id", "a_id"], ["notizie_grafi.grafo_id", "notizie_grafi.notizia_id"], ondelete="CASCADE"
        ),
        UniqueConstraint("grafo_id", "da_id", "a_id", name="un_collegamento_per_verso"),
        CheckConstraint("da_id != a_id", name="non_su_se_stessa"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    grafo_id: Mapped[int] = mapped_column(index=True)
    da_id: Mapped[int]
    a_id: Mapped[int]
    etichetta: Mapped[str] = mapped_column(String(60), default="")
