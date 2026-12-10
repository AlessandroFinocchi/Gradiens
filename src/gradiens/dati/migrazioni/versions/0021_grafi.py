"""Grafi di notizie (PRD 8.1, ADR 0014) e note delle notizie (GRA-15).

Quattro tabelle nuove: grafi, sezioni, notizie nei grafi e collegamenti. La nota è una colonna facoltativa delle
notizie: `ADD COLUMN` non ricrea la tabella, quindi non tocca pertinenze e argomenti collegati.

Revisione: 0021
Precedente: 0020
"""

import sqlalchemy as sa
from alembic import op

revision = "0021"
down_revision = "0020"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("notizie", sa.Column("nota", sa.Text, nullable=True))
    op.create_table(
        "grafi",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("visualizzazione", sa.String(8), nullable=False),
        sa.Column("creato_il", sa.DateTime, nullable=False),
        sa.Column("modificato_il", sa.DateTime, nullable=False),
        sa.Column("disposizione_riquadri", sa.Text, nullable=True),
        sa.Column("disposizione_nodi", sa.Text, nullable=True),
        sa.CheckConstraint("visualizzazione IN ('riquadri', 'nodi')", name="visualizzazione_valida"),
    )
    op.create_table(
        "sezioni_grafi",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("grafo_id", sa.Integer, sa.ForeignKey("grafi.id", ondelete="CASCADE"), nullable=False),
        sa.Column("titolo", sa.String(200), nullable=False),
        sa.Column("colore", sa.String(7), nullable=False),
        sa.Column("genitore_id", sa.Integer, sa.ForeignKey("sezioni_grafi.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_sezioni_grafi_grafo_id", "sezioni_grafi", ["grafo_id"])
    op.create_table(
        "notizie_grafi",
        sa.Column("grafo_id", sa.Integer, sa.ForeignKey("grafi.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("notizia_id", sa.Integer, sa.ForeignKey("notizie.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("sezione_id", sa.Integer, sa.ForeignKey("sezioni_grafi.id", ondelete="SET NULL"), nullable=True),
        sa.Column("aggiunta_il", sa.DateTime, nullable=False),
    )
    op.create_index("ix_notizie_grafi_notizia_id", "notizie_grafi", ["notizia_id"])
    op.create_table(
        "collegamenti",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("grafo_id", sa.Integer, nullable=False),
        sa.Column("da_id", sa.Integer, nullable=False),
        sa.Column("a_id", sa.Integer, nullable=False),
        sa.Column("etichetta", sa.String(60), nullable=False),
        sa.ForeignKeyConstraint(
            ["grafo_id", "da_id"], ["notizie_grafi.grafo_id", "notizie_grafi.notizia_id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["grafo_id", "a_id"], ["notizie_grafi.grafo_id", "notizie_grafi.notizia_id"], ondelete="CASCADE"
        ),
        sa.UniqueConstraint("grafo_id", "da_id", "a_id", name="un_collegamento_per_verso"),
        sa.CheckConstraint("da_id != a_id", name="non_su_se_stessa"),
    )
    op.create_index("ix_collegamenti_grafo_id", "collegamenti", ["grafo_id"])


def downgrade() -> None:
    op.drop_table("collegamenti")
    op.drop_table("notizie_grafi")
    op.drop_table("sezioni_grafi")
    op.drop_table("grafi")
    with op.batch_alter_table("notizie") as t:
        t.drop_column("nota")
