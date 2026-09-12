"""
SatQuery AI — Phase 8: Reliability & Factuality Router.
Provides REST endpoints to verify outputs, inspect audit trails, and review system-wide factuality statistics.
"""
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import desc, func

from app.core.db import get_db
from app.models.audit import AuditLog
from app.modules.reliability.verifier import get_reliability_verifier

router = APIRouter(prefix="/reliability", tags=["reliability"])


class VerifyRequest(BaseModel):
    query: str = Field(..., description="User input prompt or natural language inquiry")
    answer: str = Field(..., description="Candidate generated answer text to audit")
    intent: str = Field(..., description="Task intent (detect, gis_measure, classify, change, vqa_caption)")
    execution_data: Optional[Dict[str, Any]] = Field(default=None, description="Ground truth execution output or telemetry")
    image_id: Optional[str] = Field(default=None, description="Target raster ID")


class HumanFeedbackRequest(BaseModel):
    audit_id: str = Field(..., description="Audit record ID to attach feedback to")
    is_correct: bool = Field(..., description="Analyst verification: True if answer was factually correct")
    notes: Optional[str] = Field(default=None, description="Optional feedback notes")


@router.post("/verify")
async def verify_output(req: VerifyRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """
    Phase 8: Conducts real-time NLI entailment and factual verification on any candidate answer.
    """
    verifier = get_reliability_verifier()
    result = verifier.verify(
        query=req.query,
        answer=req.answer,
        intent=req.intent,
        execution_result=req.execution_data or {}
    )

    # Automatically persist to database audit log
    try:
        import uuid
        audit_entry = AuditLog(
            query_id=f"verify_{uuid.uuid4().hex[:12]}",
            query_text=req.query,
            intent=req.intent,
            image_id=req.image_id,
            raw_answer=req.answer,
            verified_answer=result["verified_answer"],
            verdict=result["verdict"],
            entailment_score=result["entailment_score"],
            hallucination_detected=result["hallucination_detected"],
            claims_verified=result["claims_verified"],
            telemetry_snapshot=req.execution_data or {},
            latency_ms=result["latency_ms"]
        )
        db.add(audit_entry)
        db.commit()
        db.refresh(audit_entry)
        result["audit_id"] = audit_entry.id
    except Exception as e:
        db.rollback()
        result["audit_id"] = None
        result["db_note"] = f"Audit log save note: {e}"

    return result


@router.get("/logs")
async def get_audit_logs(
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    verdict: Optional[str] = None,
    hallucination_only: bool = False,
    intent: Optional[str] = None,
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """
    Returns paginated audit logs detailing factual verification history and hallucination records.
    """
    query = db.query(AuditLog)

    if verdict:
        query = query.filter(AuditLog.verdict == verdict.upper())
    if hallucination_only:
        query = query.filter(AuditLog.hallucination_detected == True)
    if intent:
        query = query.filter(AuditLog.intent == intent.lower())

    total = query.count()
    records = query.order_by(desc(AuditLog.created_at)).offset(offset).limit(limit).all()

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "records": [r.to_dict() for r in records]
    }


@router.get("/stats")
async def get_reliability_stats(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """
    Computes system-wide reliability, entailment distribution, and hallucination suppression metrics.
    """
    total = db.query(AuditLog).count()
    if total == 0:
        return {
            "total_audits": 0,
            "entailment_rate": "100.0%",
            "hallucination_rate": "0.0%",
            "average_entailment_score": 1.0,
            "verdict_distribution": {
                "ENTAILED": 0,
                "PARTIALLY_SUPPORTED": 0,
                "CONTRADICTION": 0,
                "HALLUCINATION_DETECTED": 0
            },
            "status": "Awaiting queries"
        }

    hallucinations = db.query(AuditLog).filter(AuditLog.hallucination_detected == True).count()
    entailed = db.query(AuditLog).filter(AuditLog.verdict == "ENTAILED").count()
    partially = db.query(AuditLog).filter(AuditLog.verdict == "PARTIALLY_SUPPORTED").count()
    contradictions = db.query(AuditLog).filter(AuditLog.verdict == "CONTRADICTION").count()

    avg_score = db.query(func.avg(AuditLog.entailment_score)).scalar() or 1.0
    avg_latency = db.query(func.avg(AuditLog.latency_ms)).scalar() or 0.0

    return {
        "total_audits": total,
        "entailment_rate": f"{round((entailed / total) * 100, 1)}%",
        "hallucination_rate": f"{round((hallucinations / total) * 100, 1)}%",
        "average_entailment_score": round(float(avg_score), 3),
        "average_latency_ms": round(float(avg_latency), 2),
        "verdict_distribution": {
            "ENTAILED": entailed,
            "PARTIALLY_SUPPORTED": partially,
            "CONTRADICTION": contradictions,
            "HALLUCINATION_DETECTED": hallucinations
        },
        "status": "Active & Guarded"
    }
