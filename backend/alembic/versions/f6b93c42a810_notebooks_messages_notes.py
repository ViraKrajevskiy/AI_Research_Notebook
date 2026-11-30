"""Add user-owned notebook data and preserve legacy source ownership.

Revision ID: f6b93c42a810
Revises: c2a7d6e9f113
Create Date: 2026-11-30
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "f6b93c42a810"
down_revision: Union[str, Sequence[str], None] = "c2a7d6e9f113"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "notebooks",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("owner_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("title", sa.String(150), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_notebooks_owner_id", "notebooks", ["owner_id"])
    op.execute("INSERT INTO notebooks (id, title) SELECT DISTINCT notebook_id, 'Imported notebook' FROM sources")
    op.execute("SELECT setval(pg_get_serial_sequence('notebooks', 'id'), COALESCE((SELECT MAX(id) FROM notebooks), 1), EXISTS (SELECT 1 FROM notebooks))")

    op.drop_index("ix_sources_user_id", table_name="sources")
    op.alter_column("sources", "user_id", new_column_name="legacy_user_id")
    op.create_index("ix_sources_legacy_user_id", "sources", ["legacy_user_id"])
    op.add_column("sources", sa.Column("owner_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_index("ix_sources_owner_id", "sources", ["owner_id"])
    op.create_foreign_key("fk_sources_notebook_id_notebooks", "sources", "notebooks", ["notebook_id"], ["id"], ondelete="CASCADE")
    op.create_foreign_key("fk_sources_owner_id_users", "sources", "users", ["owner_id"], ["id"], ondelete="CASCADE")

    op.create_table(
        "messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("notebook_id", sa.Integer(), nullable=False),
        sa.Column("role", sa.String(12), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("via_voice", sa.Boolean(), nullable=False),
        sa.Column("evidence", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["notebook_id"], ["notebooks.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_messages_notebook_id", "messages", ["notebook_id"])
    op.create_table(
        "citations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("message_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_id", sa.Integer(), nullable=True),
        sa.Column("chunk_id", sa.Integer(), nullable=True),
        sa.Column("marker", sa.Integer(), nullable=False),
        sa.Column("quote", sa.Text(), nullable=False),
        sa.Column("page", sa.Integer(), nullable=True),
        sa.Column("start_s", sa.Float(), nullable=True),
        sa.Column("end_s", sa.Float(), nullable=True),
        sa.ForeignKeyConstraint(["message_id"], ["messages.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["source_id"], ["sources.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["chunk_id"], ["chunks.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_citations_message_id", "citations", ["message_id"])
    op.create_table(
        "notes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("notebook_id", sa.Integer(), nullable=False),
        sa.Column("origin", sa.String(20), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("message_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("source_id", sa.Integer(), nullable=True),
        sa.Column("quote", sa.Text(), nullable=True),
        sa.Column("page", sa.Integer(), nullable=True),
        sa.Column("start_s", sa.Float(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["notebook_id"], ["notebooks.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["message_id"], ["messages.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["source_id"], ["sources.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_notes_notebook_id", "notes", ["notebook_id"])
    op.create_table(
        "artifacts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("notebook_id", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("progress", sa.Integer(), nullable=False),
        sa.Column("content", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("audio_key", sa.String(500), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["notebook_id"], ["notebooks.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_artifacts_notebook_id", "artifacts", ["notebook_id"])


def downgrade() -> None:
    op.drop_index("ix_artifacts_notebook_id", table_name="artifacts")
    op.drop_table("artifacts")
    op.drop_index("ix_notes_notebook_id", table_name="notes")
    op.drop_table("notes")
    op.drop_index("ix_citations_message_id", table_name="citations")
    op.drop_table("citations")
    op.drop_index("ix_messages_notebook_id", table_name="messages")
    op.drop_table("messages")
    op.drop_constraint("fk_sources_owner_id_users", "sources", type_="foreignkey")
    op.drop_constraint("fk_sources_notebook_id_notebooks", "sources", type_="foreignkey")
    op.drop_index("ix_sources_owner_id", table_name="sources")
    op.drop_column("sources", "owner_id")
    op.drop_index("ix_sources_legacy_user_id", table_name="sources")
    op.alter_column("sources", "legacy_user_id", new_column_name="user_id")
    op.create_index("ix_sources_user_id", "sources", ["user_id"])
    op.drop_index("ix_notebooks_owner_id", table_name="notebooks")
    op.drop_table("notebooks")
