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
from app.modules.reliability.router import router as reliability_router
from app.modules.stac.router import router as stac_router



import asyncio
import logging

logger = logging.getLogger("satquery")

# Ensure tables exist immediately
Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: ensure tables exist
    Base.metadata.create_all(bind=engine)
    logger.info("SatQuery AI database initialized.")

    async def warm_models():
        logger.info("Pre-warming SatQuery AI engines in background...")
        try:
            from app.modules.vision.detector import get_obb_model
            await asyncio.to_thread(get_obb_model)
            logger.info("YOLOv8-OBB vision model warmed and ready.")
        except Exception as e:
            logger.warning(f"Could not pre-warm YOLO model: {e}")

        try:
            from app.modules.change.model import get_change_model
            await asyncio.to_thread(get_change_model)
            logger.info("SiameseUNet Change Detection model warmed and ready.")
        except Exception as e:
            logger.warning(f"Could not pre-warm SiameseUNet: {e}")

        try:
            from app.modules.query.parser import get_query_parser
            await asyncio.to_thread(get_query_parser)
            logger.info("Natural Language Query Parser warmed and ready.")
        except Exception as e:
            logger.warning(f"Could not pre-warm QueryParser: {e}")

        try:
            from app.modules.vlm.model import get_vlm_model
            await asyncio.to_thread(get_vlm_model)
            logger.info("SatQueryVQA (BLIP-VRSBench) warmed and ready.")
        except Exception as e:
            logger.warning(f"Could not pre-warm SatQueryVQA: {e}")

    # Launch model warming as background task so HTTP port 8000 is immediately open & responsive
    asyncio.create_task(warm_models())

    yield
    # Shutdown


from fastapi.responses import RedirectResponse

app = FastAPI(
    title="SatQuery AI",
    version="0.8.0",
    description="AI-powered Satellite Imagery Analysis & Reasoning Engine (Phase 8: Reliability & Factuality Layer)",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

import os
from fastapi.staticfiles import StaticFiles

app.include_router(images_router)
app.include_router(vision_router)
app.include_router(change_router)
app.include_router(query_router)
app.include_router(gis_router)
app.include_router(vlm_router)
app.include_router(evidence_router)
app.include_router(reliability_router)
app.include_router(stac_router)

# Mount static evidence storage directory
EVIDENCE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data", "evidence"))
os.makedirs(EVIDENCE_DIR, exist_ok=True)
app.mount("/static/evidence", StaticFiles(directory=EVIDENCE_DIR), name="evidence_static")


@app.get("/", include_in_schema=False)
async def root_redirect():
    """Redirect root / to Swagger UI docs."""
    return RedirectResponse(url="/docs")


@app.get("/doc", include_in_schema=False)
async def doc_redirect():
    return RedirectResponse(url="/docs")


@app.get("/health")
async def health():
    return {"status": "ok", "app": "SatQuery AI", "phase": 8}


