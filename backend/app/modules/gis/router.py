"""
SatQuery AI — Phase 6: Deterministic Geospatial Endpoints.
Exposes endpoints for mathematical, audit-grade geospatial calculations:
- /gis/area: Exact equal-area UTM surface area & perimeter
- /gis/distance: Geodesic minimum Euclidean distance
- /gis/intersect: GEOS-backed polygon intersection & overlap percentages
- /gis/proximity: STRtree spatial buffer indexing
- /gis/raster-telemetry: True ground dimensions & sensor GSD
"""
import os
import logging
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.image import ImageMetadata
from app.modules.gis.engine import (
    calculate_area_and_perimeter,
    calculate_distance,
    calculate_intersection,
    calculate_proximity,
    calculate_raster_telemetry
)

logger = logging.getLogger("satquery.gis.router")

router = APIRouter(prefix="/gis", tags=["gis"])


class AreaRequest(BaseModel):
    geojson: Dict[str, Any] = Field(..., description="GeoJSON Polygon, MultiPolygon, Feature, or FeatureCollection")
    crs: Optional[str] = Field(default="EPSG:4326", description="Source CRS (defaults to WGS84)")


class DistanceRequest(BaseModel):
    geom_a: Dict[str, Any] = Field(..., description="First GeoJSON geometry or feature")
    geom_b: Dict[str, Any] = Field(..., description="Second GeoJSON geometry or feature")
    crs: Optional[str] = Field(default="EPSG:4326", description="Source CRS")


class IntersectRequest(BaseModel):
    geom_a: Dict[str, Any] = Field(..., description="First GeoJSON geometry or feature")
    geom_b: Dict[str, Any] = Field(..., description="Second GeoJSON geometry or feature")
    crs: Optional[str] = Field(default="EPSG:4326", description="Source CRS")


class ProximityRequest(BaseModel):
    center: Dict[str, Any] = Field(..., description="Center GeoJSON geometry or point to buffer")
    targets: List[Dict[str, Any]] = Field(..., description="List of target GeoJSON geometries or features")
    radius_meters: float = Field(..., gt=0, description="Buffer search radius in meters")
    crs: Optional[str] = Field(default="EPSG:4326", description="Source CRS")


class RasterTelemetryRequest(BaseModel):
    image_id: Optional[str] = Field(default=None, description="Image ID in SatQuery database")
    raster_path: Optional[str] = Field(default=None, description="Direct file path on disk")


@router.post("/area")
async def compute_area(req: AreaRequest) -> Dict[str, Any]:
    """
    Computes exact, deterministic area and perimeter in equal-area UTM space.
    Returns metrics in square meters, hectares, and square kilometers.
    """
    try:
        return calculate_area_and_perimeter(req.geojson, source_crs=req.crs)
    except Exception as e:
        logger.error(f"Area computation error: {e}")
        raise HTTPException(status_code=400, detail=f"Area computation failed: {str(e)}")


@router.post("/distance")
async def compute_distance(req: DistanceRequest) -> Dict[str, Any]:
    """
    Computes exact minimum geodesic distance between two geometries in meters and kilometers.
    """
    try:
        return calculate_distance(req.geom_a, req.geom_b, source_crs=req.crs)
    except Exception as e:
        logger.error(f"Distance computation error: {e}")
        raise HTTPException(status_code=400, detail=f"Distance computation failed: {str(e)}")


@router.post("/intersect")
async def compute_intersect(req: IntersectRequest) -> Dict[str, Any]:
    """
    Computes boolean intersection and exact overlap area metrics between two geometries.
    """
    try:
        return calculate_intersection(req.geom_a, req.geom_b, source_crs=req.crs)
    except Exception as e:
        logger.error(f"Intersection computation error: {e}")
        raise HTTPException(status_code=400, detail=f"Intersection computation failed: {str(e)}")


@router.post("/proximity")
async def compute_proximity(req: ProximityRequest) -> Dict[str, Any]:
    """
    Finds target features within radius_meters of center geometry using STRtree spatial indexing.
    """
    try:
        return calculate_proximity(req.center, req.targets, radius_meters=req.radius_meters, source_crs=req.crs)
    except Exception as e:
        logger.error(f"Proximity computation error: {e}")
        raise HTTPException(status_code=400, detail=f"Proximity computation failed: {str(e)}")


@router.post("/raster-telemetry")
async def get_raster_telemetry(req: RasterTelemetryRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """
    Extracts physical ground dimensions, true footprint area, and sensor GSD
    directly from the GeoTIFF raster affine transform.
    """
    file_path = None
    if req.image_id:
        rec = db.query(ImageMetadata).filter(ImageMetadata.id == req.image_id).first()
        if not rec:
            raise HTTPException(status_code=404, detail=f"Image with id '{req.image_id}' not found.")
        file_path = rec.file_path
    elif req.raster_path:
        file_path = req.raster_path
    else:
        first = db.query(ImageMetadata).first()
        if first:
            file_path = first.file_path

    if not file_path or not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Raster file not found on disk.")

    try:
        return calculate_raster_telemetry(file_path)
    except Exception as e:
        logger.error(f"Raster telemetry error: {e}")
        raise HTTPException(status_code=500, detail=f"Raster telemetry failed: {str(e)}")
