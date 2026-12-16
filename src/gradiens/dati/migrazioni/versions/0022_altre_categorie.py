"""Tutte le categorie seguite di un paper arXiv (ARX-01, decisione 77).

Una colonna facoltativa delle notizie: `ADD COLUMN` non ricrea la tabella, quindi non tocca i dati collegati. Per i
paper già salvati resta vuota: le altre categorie non erano state conservate.

Revisione: 0022
Precedente: 0021
"""

import sqlalchemy as sa
from alembic import op

revision = "0022"
down_revision = "0021"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("notizie", sa.Column("altre_categorie", sa.Text, nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("notizie") as t:
        t.drop_column("altre_categorie")
