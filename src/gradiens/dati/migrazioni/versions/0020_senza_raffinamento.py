"""Via il raffinamento degli interessi (decisione 74): colonne degli interessi e proposte di raffinamento.

Restano le proposte di nuovi interessi (INT-06), che non hanno un interesse.

Revisione: 0020
Precedente: 0019
"""

import sqlalchemy as sa
from alembic import op

revision = "0020"
down_revision = "0019"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("DELETE FROM proposte WHERE interesse_id IS NOT NULL")
    with op.batch_alter_table("proposte") as t:
        t.drop_column("interesse_id")
    with op.batch_alter_table("interessi") as t:
        t.drop_column("raffinamento")
        t.drop_column("ultima_proposta_il")


def downgrade() -> None:
    with op.batch_alter_table("interessi") as t:
        t.add_column(sa.Column("raffinamento", sa.Text, nullable=True))
        t.add_column(sa.Column("ultima_proposta_il", sa.DateTime, nullable=True))
    with op.batch_alter_table("proposte") as t:
        t.add_column(
            sa.Column("interesse_id", sa.Integer, sa.ForeignKey("interessi.id", ondelete="CASCADE"), nullable=True)
        )
