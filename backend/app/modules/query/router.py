from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix="/query", tags=["query"])


class QueryRequest(BaseModel):
    text: str
    image_id: str | None = None


@router.post("/parse")
async def parse_query(req: QueryRequest):
    """Phase 4: intent classifier + entity extraction go here, then TaskRouter dispatches."""
    return {"query": req.text, "task": "not yet implemented"}
