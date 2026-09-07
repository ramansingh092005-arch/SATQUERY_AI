from fastapi import APIRouter

router = APIRouter(prefix="/change-detection", tags=["change"])


@router.post("/")
async def change_detection(image_id_1: str, image_id_2: str):
    """Phase 3: co-register the two images before inference (see project docs) — easy to forget."""
    return {"image_id_1": image_id_1, "image_id_2": image_id_2, "status": "not yet implemented"}
