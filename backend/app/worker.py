import os
import logging

from celery import Celery
from celery.signals import worker_ready
from sqlalchemy import select, update

from app.db.database import Session as SessionLocal
from app.rag.ingest import ingest
from app.models.rag import Source
from app.services.artifact_service import generate_artifact

log = logging.getLogger(__name__)

celery_app = Celery(
    "ai_research_notebook",
    broker=os.getenv("REDIS_URL", "redis://localhost:6379/0"),
    backend=os.getenv("REDIS_URL", "redis://localhost:6379/0"),
)
celery_app.conf.update(
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    task_track_started=True,
    broker_connection_retry_on_startup=True,
)

@worker_ready.connect
def resume_interrupted_ingestions(sender=None, **kwargs):
    """Requeue source jobs left in processing after the worker was stopped."""
    with SessionLocal() as db:
        source_ids = db.scalars(select(Source.id).where(Source.status == "processing")).all()
        if not source_ids:
            return
        db.execute(
            update(Source)
            .where(Source.id.in_(source_ids), Source.status == "processing")
            .values(status="queued")
        )
        db.commit()
    for source_id in source_ids:
        process_source.delay(source_id)
    log.warning("Requeued %s interrupted source ingestion task(s)", len(source_ids))


@celery_app.task(bind=True, name="sources.ingest", autoretry_for=(Exception,), retry_backoff=True,
                 retry_jitter=True, retry_kwargs={"max_retries": 3})
def process_source(self, source_id: int):
    with SessionLocal() as db:
        claimed = db.execute(
            update(Source)
            .where(Source.id == source_id, Source.status == "queued")
            .values(status="processing", error=None)
        )
        db.commit()
        # Ignore deleted, completed, or concurrently claimed jobs.
        if claimed.rowcount == 0:
            return
        if not ingest(db, source_id):
            source = db.get(Source, source_id)
            if source is None:
                return
            if source.status == "cancelled":
                return
            if self.request.retries < 3:
                source.status = "queued"
                db.commit()
            raise RuntimeError(f"Ingestion failed for source {source_id}")


@celery_app.task(bind=True, name="artifacts.generate", autoretry_for=(Exception,), retry_backoff=True,
                 retry_jitter=True, retry_kwargs={"max_retries": 3})
def process_artifact(self, artifact_id: str, provider: str = "mock"):
    if not generate_artifact(artifact_id, provider):
        raise RuntimeError(f"Artifact generation failed for {artifact_id}")
