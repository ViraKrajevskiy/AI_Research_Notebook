from fastapi import APIRouter

from app.llm.zehn import provider_status

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/providers")
def list_providers():
    """Expose provider names and configured flags, never secret values."""
    return {"providers": provider_status()}
