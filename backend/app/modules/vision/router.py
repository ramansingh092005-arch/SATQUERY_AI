import os
import asyncio
import logging
import uuid
from pathlib import Path
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, Body
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
import rasterio

from app.core.config import settings
from app.core.db import get_db
from app.models.image import ImageMetadata
from app.modules.vision.detector import detect_oriented_objects
from app.modules.vision.segmenter import segment_land_cover
from app.modules.vision.classifier import classify_scene
from app.modules.vision.fusion import fuse_optical_sar_ihs, fuse_optical_sar_pca

logger = logging.getLogger("satquery.vision.router")

router = APIRouter(prefix="/vision", tags=["vision"])


class VisionRequest(BaseModel):
    image_id: str
    conf_threshold: Optional[float] = Field(default=0.25, ge=0.05, le=1.0)
    target_class: Optional[str] = Field(default="all")  # "water", "vegetation", "all" or specific class
    target_classes: Optional[List[str]] = Field(default=None)
    filter_physical_size: Optional[bool] = Field(default=True)
    filter_water_context: Optional[bool] = Field(default=True)


class FusionRequest(BaseModel):
    optical_id: str
    sar_id: str
    method: Optional[str] = "ihs"  # "ihs" or "pca"
    sar_weight: Optional[float] = Field(default=0.5, ge=0.0, le=1.0)


def _get_image_record(image_id: str, db: Session) -> ImageMetadata:
    record = db.query(ImageMetadata).filter(ImageMetadata.id == image_id).first()
    if not record:
        raise HTTPException(status_code=404, detail=f"Image with id '{image_id}' not found.")
    if not os.path.exists(record.file_path):
        raise HTTPException(status_code=404, detail=f"Raster file not found on disk at {record.file_path}")
    return record


@router.post("/classify")
async def classify(
    payload: Optional[VisionRequest] = None,
    image_id: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Phase 2: Land Cover & Scene Classification (EuroSAT categories).
    Returns top-k predicted land use classes with confidence scores.
    """
    target_id = payload.image_id if payload else image_id
    if not target_id:
        raise HTTPException(status_code=400, detail="Missing 'image_id' in request.")

    record = _get_image_record(target_id, db)
    
    # Run in worker thread to prevent event loop blocking
    result = await asyncio.to_thread(classify_scene, record.file_path)
    result["image_id"] = target_id
    result["filename"] = record.filename
    return result


@router.post("/detect")
async def detect(
    payload: Optional[VisionRequest] = None,
    image_id: Optional[str] = Query(None),
    conf: Optional[float] = Query(0.25),
    filter_physical_size: Optional[bool] = Query(True),
    filter_water_context: Optional[bool] = Query(True),
    target_class: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Phase 2: Oriented Object Detection (YOLOv8-OBB).
    Detects aircraft, vessels, tanks, bridges, harbors, etc.,
    and reprojects pixel bounding boxes to WGS84 GeoJSON polygons.
    Applies physical metric bounds and environmental water context checks by default.
    """
    target_id = payload.image_id if payload else image_id
    conf_thresh = payload.conf_threshold if (payload and payload.conf_threshold) else conf
    phys_filter = payload.filter_physical_size if (payload and payload.filter_physical_size is not None) else filter_physical_size
    water_filter = payload.filter_water_context if (payload and payload.filter_water_context is not None) else filter_water_context

    t_classes = None
    if payload and payload.target_classes:
        t_classes = payload.target_classes
    elif payload and payload.target_class and payload.target_class != "all":
        t_classes = [payload.target_class]
    elif target_class and target_class != "all":
        t_classes = [target_class]

    if not target_id:
        raise HTTPException(status_code=400, detail="Missing 'image_id' in request.")

    record = _get_image_record(target_id, db)

    result = await asyncio.to_thread(
        detect_oriented_objects,
        record.file_path,
        conf_threshold=conf_thresh,
        filter_physical_size=phys_filter,
        filter_water_context=water_filter,
        target_classes=t_classes
    )
    result["image_id"] = target_id
    result["filename"] = record.filename
    return result


@router.post("/segment")
async def segment(
    payload: Optional[VisionRequest] = None,
    image_id: Optional[str] = Query(None),
    target_class: Optional[str] = Query("all"),
    db: Session = Depends(get_db)
):
    """
    Phase 2: Semantic Segmentation & Water/Vegetation Delineation.
    Computes spectral index masks (NDWI, NDVI) and vectorizes them
    into WGS84 GeoJSON polygons with ground surface area metrics.
    """
    target_id = payload.image_id if payload else image_id
    cls_target = payload.target_class if (payload and payload.target_class) else target_class

    if not target_id:
        raise HTTPException(status_code=400, detail="Missing 'image_id' in request.")

    record = _get_image_record(target_id, db)

    result = await asyncio.to_thread(
        segment_land_cover,
        record.file_path,
        target_class=cls_target
    )
    result["image_id"] = target_id
    result["filename"] = record.filename
    return result


@router.post("/fuse")
async def fuse(
    payload: FusionRequest,
    db: Session = Depends(get_db)
):
    """
    Phase 2: Algorithmic Optical-SAR Transform Fusion (IHS / PCA).
    Fuses a multi-spectral optical image with a radar SAR image,
    produces an all-weather cloud-penetrated GeoTIFF, and registers it in the catalog.
    """
    opt_record = _get_image_record(payload.optical_id, db)
    sar_record = _get_image_record(payload.sar_id, db)

    fused_id = str(uuid.uuid4())
    fused_filename = f"fused_{payload.method}_{payload.optical_id[:6]}_{payload.sar_id[:6]}.tif"
    output_path = str(Path(settings.data_dir) / f"{fused_id}_{fused_filename}")

    if payload.method == "pca":
        fusion_fn = fuse_optical_sar_pca
        fusion_kwargs = {"optical_path": opt_record.file_path, "sar_path": sar_record.file_path, "output_path": output_path}
    else:
        fusion_fn = fuse_optical_sar_ihs
        fusion_kwargs = {
            "optical_path": opt_record.file_path,
            "sar_path": sar_record.file_path,
            "output_path": output_path,
            "sar_weight": payload.sar_weight
        }

    fusion_meta = await asyncio.to_thread(fusion_fn, **fusion_kwargs)

    # Ingest the fused GeoTIFF into the images database table
    try:
        with rasterio.open(output_path) as src:
            w, h = src.width, src.height
            count = src.count
            dtypes = [str(d) for d in src.dtypes]
            res_x, res_y = float(src.res[0]), float(src.res[1])
            bounds = opt_record.bounds
            crs = opt_record.crs
    except Exception as e:
        logger.error(f"Failed to inspect fused raster: {e}")
        w, h, count = opt_record.width, opt_record.height, 3
        dtypes = ["uint8", "uint8", "uint8"]
        res_x, res_y = opt_record.resolution_x, opt_record.resolution_y
        bounds = opt_record.bounds
        crs = opt_record.crs

    new_record = ImageMetadata(
        id=fused_id,
        filename=fused_filename,
        file_path=output_path,
        filesize=os.path.getsize(output_path) if os.path.exists(output_path) else 0,
        crs=crs,
        bounds=bounds,
        width=w,
        height=h,
        resolution_x=res_x,
        resolution_y=res_y,
        band_count=count,
        dtypes=dtypes
    )
    db.add(new_record)
    db.commit()
    db.refresh(new_record)

    return {
        "status": "success",
        "fusion_metadata": fusion_meta,
        "fused_image": new_record.to_dict()
    }
