from fastapi import APIRouter

router = APIRouter(prefix="/evidence", tags=["evidence"])


@router.get("/{query_id}")
async def get_evidence(query_id: str):
    """Phase 7: assemble {overlay_image_url, geojson, confidence} from earlier phase outputs."""
    return {"query_id": query_id, "status": "not yet implemented"}
