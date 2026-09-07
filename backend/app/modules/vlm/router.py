from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix="/vlm", tags=["vlm"])


class VLMRequest(BaseModel):
    query: str
    tool_outputs: dict = {}


@router.post("/respond")
async def respond(req: VLMRequest):
    """
    Phase 5: call the VLM (QLoRA-tuned or frozen — decide this early, see project docs)
    AFTER tool_outputs from vision/change/gis exist, and feed them into the prompt.
    """
    return {"query": req.query, "status": "not yet implemented"}
