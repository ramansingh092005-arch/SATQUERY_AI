from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix="/gis", tags=["gis"])


class GeometryPayload(BaseModel):
    geojson: dict


@router.post("/area")
async def area(payload: GeometryPayload):
    """Phase 6: reproject to an equal-area CRS before computing — see project docs."""
    return {"status": "not yet implemented"}


@router.post("/distance")
async def distance(payload: GeometryPayload):
    return {"status": "not yet implemented"}


@router.post("/intersect")
async def intersect(payload: GeometryPayload):
    return {"status": "not yet implemented"}
