"""Un tetto di paper per ogni categoria arXiv, al posto di quello totale (ARX-03, decisione 78).

Il tetto totale si divide in parti uguali tra le categorie seguite, per difetto: il consumo di quota non sale.
`ADD COLUMN` e `DROP COLUMN` non ricreano le tabelle, quindi non toccano vincoli e dati collegati.

Revisione: 0023
Precedente: 0022
"""

import sqlalchemy as sa
from alembic import op

revision = "0023"
down_revision = "0022"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("categorie_arxiv", sa.Column("tetto", sa.Integer, nullable=False, server_default="30"))
    op.execute(
        "UPDATE categorie_arxiv SET tetto = max(1, (SELECT tetto_arxiv FROM impostazioni)"
        " / (SELECT count(*) FROM categorie_arxiv))"
    )
    op.drop_column("impostazioni", "tetto_arxiv")


def downgrade() -> None:
    op.add_column("impostazioni", sa.Column("tetto_arxiv", sa.Integer, nullable=False, server_default="30"))
    op.execute("UPDATE impostazioni SET tetto_arxiv = min(500, (SELECT coalesce(sum(tetto), 30) FROM categorie_arxiv))")
    op.drop_column("categorie_arxiv", "tetto")
