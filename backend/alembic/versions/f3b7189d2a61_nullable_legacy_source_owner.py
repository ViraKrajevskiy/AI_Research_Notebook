"""Allow newly uploaded sources to omit legacy integer owners.

Revision ID: f3b7189d2a61
Revises: e6a72f18cb90
Create Date: 2026-11-30
"""
from typing import Sequence, Union

from alembic import op

revision: str = "f3b7189d2a61"
down_revision: Union[str, Sequence[str], None] = "e6a72f18cb90"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column("sources", "legacy_user_id", nullable=True)


def downgrade() -> None:
    op.alter_column("sources", "legacy_user_id", nullable=False)
