from fastapi import FastAPI
from fastapi.responses import Response

app = FastAPI()

@app.get("/health")
def health_check():
    return Response(status_code=200)


import app.models as _models  # noqa: F401
from app.api.routes.sources import router as sources_router

app.include_router(sources_router, prefix="/api")
