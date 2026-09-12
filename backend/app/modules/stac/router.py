import logging
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.stac.client import search_stac, get_featured_stac_scenes
from app.modules.stac.ingestor import ingest_stac_item

logger = logging.getLogger("satquery.stac.router")

router = APIRouter(prefix="/stac", tags=["stac"])


class StacSearchRequest(BaseModel):
    bbox: Optional[List[float]] = Field(None, description="Bounding box [minx, miny, maxx, maxy] in WGS84")
    city: Optional[str] = Field(None, description="Target city or region name")
    max_cloud_cover: float = Field(20.0, description="Maximum allowed cloud cover percentage (0-100)")
    days_back: int = Field(60, description="Number of days to search back from today")
    limit: int = Field(6, description="Maximum number of scenes to return")


class StacIngestRequest(BaseModel):
    id: Optional[str] = None
    title: Optional[str] = None
    platform: Optional[str] = "Sentinel-2B"
    bbox: Optional[List[float]] = None
    city: Optional[str] = None
    visual_url: Optional[str] = None
    cloud_cover: Optional[float] = None


@router.post("/search")
async def search_stac_endpoint(req: StacSearchRequest):
    """
    Discovers fresh open-access Sentinel-2 Level-2A satellite passes via public STAC APIs.
    """
    try:
        results = search_stac(
            bbox=req.bbox,
            city=req.city,
            max_cloud_cover=req.max_cloud_cover,
            days_back=req.days_back,
            limit=req.limit
        )
        return {
            "total_found": len(results),
            "max_cloud_cover": req.max_cloud_cover,
            "days_back": req.days_back,
            "items": results
        }
    except Exception as e:
        logger.error(f"STAC search failed: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to query STAC catalogue: {str(e)}")


@router.post("/ingest")
async def ingest_stac_endpoint(req: StacIngestRequest, db: Session = Depends(get_db)):
    """
    Ingests a public Sentinel-2 STAC satellite acquisition into the SatQuery AI engine,
    generating a georeferenced GeoTIFF with pyramid overviews for immediate tile streaming and AI queries.
    """
    try:
        item_dict = req.model_dump()
        new_image = ingest_stac_item(item_dict, db)
        return {
            "status": "success",
            "message": f"Successfully ingested {new_image.get('filename')}",
            "image": new_image
        }
    except Exception as e:
        logger.error(f"STAC ingestion failed: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to ingest STAC satellite acquisition: {str(e)}")


@router.get("/featured")
async def get_featured_endpoint():
    """
    Returns pre-curated Sentinel-2 passes across global strategic hotspots.
    """
    featured = get_featured_stac_scenes()
    return {
        "count": len(featured),
        "items": featured
    }
