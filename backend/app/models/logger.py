# app/db/base.py
from datetime import datetime

from sqlalchemy import DateTime, String, event, func, inspect
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.db.database import Base


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class AuditLog(Base):
    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    table_name: Mapped[str] = mapped_column(String(100), index=True)
    record_id: Mapped[str] = mapped_column(String(64), index=True)
    action: Mapped[str] = mapped_column(String(10))
    changes: Mapped[dict | None] = mapped_column(JSONB)
    user_id: Mapped[int | None] = mapped_column(index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


def _s(v):
    return v if isinstance(v, (str, int, float, bool, type(None))) else str(v)


@event.listens_for(Session, "after_flush")
def write_audit(session, flush_context):
    rows = []
    user_id = session.info.get("user_id")

    def add(obj, action, changes):
        state = inspect(obj)
        rows.append({
            "table_name": obj.__tablename__,
            "record_id": str(state.identity[0]) if state.identity else "",
            "action": action,
            "changes": changes,
            "user_id": user_id,
        })

    for obj in session.new:
        if isinstance(obj, AuditLog) or obj.__tablename__ == "chunks":
            continue
        cols = inspect(obj).mapper.column_attrs
        add(obj, "create", {a.key: {"new": _s(getattr(obj, a.key))} for a in cols})

    for obj in session.dirty:
        if isinstance(obj, AuditLog) or obj.__tablename__ == "chunks" or not session.is_modified(obj):
            continue
        state = inspect(obj)
        changes = {}
        for a in state.mapper.column_attrs:
            if a.key == "updated_at":
                continue
            h = state.attrs[a.key].history
            if h.has_changes():
                changes[a.key] = {
                    "old": _s(h.deleted[0]) if h.deleted else None,
                    "new": _s(h.added[0]) if h.added else None,
                }
        if changes:
            add(obj, "update", changes)

    for obj in session.deleted:
        if isinstance(obj, AuditLog) or obj.__tablename__ == "chunks":
            continue
        add(obj, "delete", None)

    if rows:
        session.connection().execute(AuditLog.__table__.insert(), rows)
