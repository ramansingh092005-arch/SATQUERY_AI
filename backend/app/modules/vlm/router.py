import os
import asyncio
import logging
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.image import ImageMetadata
from app.modules.vlm.model import get_vlm_model

logger = logging.getLogger("satquery.vlm.router")

router = APIRouter(prefix="/vlm", tags=["vlm"])


class VLMAnswerRequest(BaseModel):
    image_id: Optional[str] = None
    raster_path: Optional[str] = None
    question: str = Field(..., description="Natural language question about the satellite scene")


class VLMCaptionRequest(BaseModel):
    image_id: Optional[str] = None
    raster_path: Optional[str] = None
    prompt: Optional[str] = Field(default=None, description="Optional caption prompt")


class VLMRespondRequest(BaseModel):
    query: str = Field(..., description="User question or query")
    image_id: Optional[str] = None
    raster_path: Optional[str] = None
    tool_outputs: Dict[str, Any] = Field(default_factory=dict, description="Upstream telemetry from CV/GIS tools")


def _resolve_image_path(
    image_id: Optional[str],
    raster_path: Optional[str],
    db: Session
) -> tuple[str, Optional[ImageMetadata]]:
    """Resolves raster file path from either an image_id or direct raster_path."""
    if image_id:
        record = db.query(ImageMetadata).filter(ImageMetadata.id == image_id).first()
        if not record:
            raise HTTPException(status_code=404, detail=f"Image with id '{image_id}' not found.")
        if not os.path.exists(record.file_path):
            raise HTTPException(status_code=404, detail=f"Raster file not found on disk at {record.file_path}")
        return record.file_path, record

    if raster_path:
        if not os.path.exists(raster_path):
            raise HTTPException(status_code=404, detail=f"Raster file not found at '{raster_path}'.")
        return raster_path, None

    # Default to first available image in DB if none provided
    first = db.query(ImageMetadata).first()
    if first and os.path.exists(first.file_path):
        return first.file_path, first

    raise HTTPException(status_code=400, detail="Must provide either 'image_id' or 'raster_path'.")


@router.get("/status")
async def get_status():
    """
    Phase 5 VLM status: returns active model architecture, weights path, and device.
    """
    vlm = get_vlm_model()
    return {
        "status": "ready",
        "device": vlm.device,
        "model_path": vlm.resolved_path,
        "is_finetuned": vlm.is_finetuned(),
        "architecture": "Salesforce/blip-vqa-base (VRSBench Fine-Tuned)" if vlm.is_finetuned() else "Salesforce/blip-vqa-base"
    }


@router.post("/answer")
async def answer_question(req: VLMAnswerRequest, db: Session = Depends(get_db)):
    """
    Phase 5: Visual Question Answering (VQA) on satellite imagery.
    Takes a natural language question and generates an answer conditioned on the image.
    """
    path, img_record = _resolve_image_path(req.image_id, req.raster_path, db)
    vlm = get_vlm_model()

    # Run in async thread pool to prevent blocking event loop
    result = await asyncio.to_thread(vlm.answer, path, req.question)
    result["image_id"] = img_record.id if img_record else None
    result["filename"] = img_record.filename if img_record else os.path.basename(path)
    return result


@router.post("/caption")
async def generate_caption(req: VLMCaptionRequest, db: Session = Depends(get_db)):
    """
    Phase 5: Automated remote sensing scene captioning.
    """
    path, img_record = _resolve_image_path(req.image_id, req.raster_path, db)
    vlm = get_vlm_model()

    result = await asyncio.to_thread(vlm.caption, path, req.prompt)
    result["image_id"] = img_record.id if img_record else None
    result["filename"] = img_record.filename if img_record else os.path.basename(path)
    return result


@router.post("/respond")
async def respond(req: VLMRespondRequest, db: Session = Depends(get_db)):
    """
    Phase 5: Multimodal Grounded Reasoning.
    Synthesizes BLIP-VQA visual generation with upstream CV detections, EuroSAT land cover,
    NDWI/NDVI masks, and geodesic GIS measurements into an auditable intelligence answer.
    """
    path, img_record = _resolve_image_path(req.image_id, req.raster_path, db)
    vlm = get_vlm_model()

    result = await asyncio.to_thread(vlm.grounded_respond, path, req.query, req.tool_outputs)
    result["image_id"] = img_record.id if img_record else None
    result["filename"] = img_record.filename if img_record else os.path.basename(path)
    return result
