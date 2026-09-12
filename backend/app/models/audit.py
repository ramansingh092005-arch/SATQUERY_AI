import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, DateTime, Text, JSON, Boolean
from app.core.db import Base


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    query_id = Column(String(64), index=True, nullable=False)
    query_text = Column(Text, nullable=False)
    intent = Column(String(50), nullable=True)
    image_id = Column(String(36), nullable=True)
    raw_answer = Column(Text, nullable=True)
    verified_answer = Column(Text, nullable=True)
    verdict = Column(String(50), default="ENTAILED")  # ENTAILED | PARTIALLY_SUPPORTED | CONTRADICTION | HALLUCINATION_DETECTED
    entailment_score = Column(Float, default=1.0)
    hallucination_detected = Column(Boolean, default=False)
    claims_verified = Column(JSON, nullable=True)
    telemetry_snapshot = Column(JSON, nullable=True)
    latency_ms = Column(Float, default=0.0)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "query_id": self.query_id,
            "query_text": self.query_text,
            "intent": self.intent,
            "image_id": self.image_id,
            "raw_answer": self.raw_answer,
            "verified_answer": self.verified_answer,
            "verdict": self.verdict,
            "entailment_score": round(self.entailment_score, 3) if self.entailment_score is not None else 1.0,
            "hallucination_detected": self.hallucination_detected,
            "claims_verified": self.claims_verified or [],
            "telemetry_snapshot": self.telemetry_snapshot or {},
            "latency_ms": round(self.latency_ms, 2) if self.latency_ms is not None else 0.0,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }
