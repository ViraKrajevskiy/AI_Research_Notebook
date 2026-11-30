"""Persist token usage for chat answers and generated artifacts.

Revision ID: b7f18a22c4d0
Revises: f3b7189d2a61
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b7f18a22c4d0"
down_revision: Union[str, Sequence[str], None] = "f3b7189d2a61"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    for table in ("messages", "artifacts"):
        op.add_column(table, sa.Column("tokens_used", sa.Integer(), nullable=False, server_default="0"))
        op.add_column(table, sa.Column("tokens_estimated", sa.Boolean(), nullable=False, server_default=sa.true()))


def downgrade() -> None:
    for table in ("artifacts", "messages"):
        op.drop_column(table, "tokens_estimated")
        op.drop_column(table, "tokens_used")
