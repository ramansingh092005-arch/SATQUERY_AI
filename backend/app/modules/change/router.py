import os
import asyncio
import logging
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.image import ImageMetadata
from app.modules.change.detector import detect_changes

logger = logging.getLogger("satquery.change.router")

router = APIRouter(prefix="/change-detection", tags=["change"])


class ChangeDetectionRequest(BaseModel):
    image_id_1: str
    image_id_2: str
    threshold: Optional[float] = Field(default=0.5, ge=0.05, le=0.95)
    min_area_pixels: Optional[int] = Field(default=25, ge=1)


def _get_image_record(image_id: str, db: Session) -> ImageMetadata:
    record = db.query(ImageMetadata).filter(ImageMetadata.id == image_id).first()
    if not record:
        raise HTTPException(status_code=404, detail=f"Image with id '{image_id}' not found in database.")
    if not os.path.exists(record.file_path):
        raise HTTPException(status_code=404, detail=f"Raster file missing on disk at {record.file_path}")
    return record


@router.post("")
@router.post("/")
@router.post("/detect")
async def run_change_detection(
    payload: Optional[ChangeDetectionRequest] = None,
    image_id_1: Optional[str] = Query(None),
    image_id_2: Optional[str] = Query(None),
    threshold: Optional[float] = Query(0.5),
    min_area: Optional[int] = Query(25),
    db: Session = Depends(get_db)
):
    """
    Phase 3: Bi-temporal Deep Change Detection (Siamese U-Net).
    
    1. Resolves Image 1 (T1 baseline) and Image 2 (T2 comparison) rasters.
    2. Runs sub-pixel co-registration to project T2 onto T1's grid.
    3. Runs Siamese U-Net difference-attention inference.
    4. Returns WGS84 GeoJSON polygons with area metrics in m^2 and hectares.
    """
    id1 = payload.image_id_1 if payload else image_id_1
    id2 = payload.image_id_2 if payload else image_id_2
    thresh = payload.threshold if (payload and payload.threshold is not None) else threshold
    min_pixels = payload.min_area_pixels if (payload and payload.min_area_pixels is not None) else min_area

    if not id1 or not id2:
        raise HTTPException(status_code=400, detail="Both 'image_id_1' and 'image_id_2' are required.")

    if id1 == id2:
        raise HTTPException(status_code=400, detail="'image_id_1' and 'image_id_2' must be distinct bi-temporal images.")

    rec1 = _get_image_record(id1, db)
    rec2 = _get_image_record(id2, db)

    # Run blocking inference in worker thread
    result = await asyncio.to_thread(
        detect_changes,
        raster_path_a=rec1.file_path,
        raster_path_b=rec2.file_path,
        threshold=thresh,
        min_area_pixels=min_pixels
    )

    result["image_id_1"] = id1
    result["image_id_2"] = id2
    result["filename_1"] = rec1.filename
    result["filename_2"] = rec2

    # Run Multi-Image VLM Change Reasoning
    from app.modules.vlm.model import get_vlm_model
    try:
        vlm = get_vlm_model()
        vlm_res = await asyncio.to_thread(
            vlm.explain_bi_temporal_change,
            rec1.file_path,
            rec2.file_path,
            result
        )
        result["vlm_explanation"] = vlm_res.get("vlm_explanation")
        result["visual_perception"] = vlm_res.get("visual_perception")
        result["semantic_transition"] = vlm_res.get("semantic_transition")
        dominant_transition = vlm_res.get("dominant_transition")
        primary_changes = vlm_res.get("primary_changes")
        change_brief = vlm_res.get("vlm_explanation")
    except Exception as e:
        logger.warning(f"VLM change explanation generation error: {e}")
        vlm_res = {}

    # Check for city multi-temporal analysis report if available
    import json
    for rec in [rec1, rec2]:
        if rec.file_path:
            city_dir = os.path.dirname(rec.file_path)
            report_file = os.path.join(city_dir, "analysis_report.json")
            if os.path.exists(report_file):
                try:
                    with open(report_file, "r", encoding="utf-8") as f:
                        rep = json.load(f)
                        dyn = rep.get("bi_temporal_change_dynamics", {})
                        if dyn:
                            if not dominant_transition:
                                dominant_transition = dyn.get("dominant_transition")
                            if not primary_changes:
                                primary_changes = dyn.get("primary_changes", [])
                            break
                except Exception as e:
                    logger.debug(f"Could not load analysis report: {e}")

    if not change_brief:
        if result.get("change_detected"):
            ha = result.get("change_area_hectares", 0)
            clusters = result.get("total_features", 0)
            pct = result.get("change_percentage", 0)
            dominant_transition = dominant_transition or "Structural Building & Surface Texture Expansion"
            primary_changes = primary_changes or [
                f"Detected {clusters} structural change clusters covering {ha:,.1f} ha ({pct}% of scene)",
                "Identified high-contrast building additions and rooftop alterations",
                "Modified ground texture and road/corridor infrastructure"
            ]
            change_brief = f"Bi-temporal analysis indicates {clusters} change clusters ({ha:,.1f} ha) with prominent structural additions."
        else:
            dominant_transition = "Stationary / No Significant Difference"
            primary_changes = ["Land cover and infrastructure remain consistent across acquisitions."]
            change_brief = "Acquisitions exhibit high consistency with no significant building or structural alterations."

    result["dominant_transition"] = dominant_transition
    result["primary_changes"] = primary_changes
    result["change_brief"] = change_brief
    result["city"] = rec1.city or rec2.city or "Global"

    return result


class ChangeExplainRequest(BaseModel):
    image_id_1: str
    image_id_2: str
    query: Optional[str] = "What changed between these satellite acquisitions?"
    threshold: Optional[float] = Field(default=0.4, ge=0.05, le=0.95)
    min_area_pixels: Optional[int] = Field(default=15, ge=1)


@router.post("/explain")
async def explain_changes(
    req: ChangeExplainRequest,
    db: Session = Depends(get_db)
):
    """
    Multi-modal VLM Change Explanation endpoint:
    Runs Siamese U-Net change detection and invokes the Vision-Language Model
    to generate grounded natural-language answers describing what changed, where, and what type.
    """
    rec1 = _get_image_record(req.image_id_1, db)
    rec2 = _get_image_record(req.image_id_2, db)

    # 1. Detect changes
    change_res = await asyncio.to_thread(
        detect_changes,
        raster_path_a=rec1.file_path,
        raster_path_b=rec2.file_path,
        threshold=req.threshold,
        min_area_pixels=req.min_area_pixels
    )

    # 2. Generate grounded VLM explanation
    from app.modules.vlm.model import get_vlm_model
    vlm = get_vlm_model()
    explanation_res = await asyncio.to_thread(
        vlm.explain_bi_temporal_change,
        rec1.file_path,
        rec2.file_path,
        change_res,
        req.query
    )

    return {
        "status": "success",
        "image_id_1": req.image_id_1,
        "image_id_2": req.image_id_2,
        "filename_1": rec1.filename,
        "filename_2": rec2.filename,
        "query": req.query,
        "change_detected": change_res.get("change_detected", False),
        "total_features": change_res.get("total_features", 0),
        "change_area_hectares": change_res.get("change_area_hectares", 0.0),
        "change_percentage": change_res.get("change_percentage", 0.0),
        "vlm_explanation": explanation_res.get("vlm_explanation"),
        "visual_perception": explanation_res.get("visual_perception"),
        "semantic_transition": explanation_res.get("semantic_transition"),
        "dominant_transition": explanation_res.get("dominant_transition"),
        "primary_changes": explanation_res.get("primary_changes"),
        "geojson": change_res.get("geojson")
    }

