from fastapi import APIRouter

router = APIRouter(prefix="/vision", tags=["vision"])


@router.post("/classify")
async def classify(image_id: str):
    """Phase 2: load the classifier once at startup (see app.main lifespan), run inference here."""
    return {"image_id": image_id, "status": "not yet implemented"}


@router.post("/detect")
async def detect(image_id: str):
    return {"image_id": image_id, "status": "not yet implemented"}


@router.post("/segment")
async def segment(image_id: str):
    return {"image_id": image_id, "status": "not yet implemented"}
