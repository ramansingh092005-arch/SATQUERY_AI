from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.db import engine, Base
import app.models  # registers models with Base

from app.modules.images.router import router as images_router
from app.modules.vision.router import router as vision_router
from app.modules.change.router import router as change_router
from app.modules.query.router import router as query_router
from app.modules.gis.router import router as gis_router
from app.modules.vlm.router import router as vlm_router
from app.modules.evidence.router import router as evidence_router


# Ensure tables exist immediately
Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: ensure tables exist
    Base.metadata.create_all(bind=engine)
    yield
    # Shutdown


app = FastAPI(
    title="SatQuery AI",
    version="0.1.0",
    description="AI-powered Satellite Imagery Analysis & Reasoning Engine",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(images_router)
app.include_router(vision_router)
app.include_router(change_router)
app.include_router(query_router)
app.include_router(gis_router)
app.include_router(vlm_router)
app.include_router(evidence_router)


@app.get("/health")
async def health():
    return {"status": "ok", "app": "SatQuery AI", "phase": 1}
