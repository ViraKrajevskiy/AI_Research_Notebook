"""Persist per-account preferences.

Revision ID: e6a72f18cb90
Revises: d4c82a9f17b0
Create Date: 2026-11-30
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "e6a72f18cb90"
down_revision: Union[str, Sequence[str], None] = "d4c82a9f17b0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_settings",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("theme", sa.String(10), server_default="system", nullable=False),
        sa.Column("language", sa.String(5), server_default="ru", nullable=False),
        sa.Column("accent", sa.String(20), server_default="ink", nullable=False),
        sa.Column("text_size", sa.String(5), server_default="m", nullable=False),
        sa.Column("brief_answers", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )


def downgrade() -> None:
    op.drop_table("user_settings")
