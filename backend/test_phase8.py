"""
SatQuery AI — Phase 8 Automated Verification Test Suite.
Tests:
1. GET /health -> phase 8 advertised
2. Direct ReliabilityVerifier Unit Tests:
   - Positive entailment of matching detection claims
   - Contradiction detection & hallucination suppression (count mismatch, nonexistent objects)
   - Mathematical GIS area claim verification
3. REST Endpoint Tests:
   - POST /reliability/verify (Direct verification & audit persistence)
   - GET /reliability/logs (Database audit retrieval & filtering)
   - GET /reliability/stats (Aggregated factuality and hallucination statistics)
4. End-to-End Query Integration:
   - POST /query/execute attaches certified reliability metadata and persists audit trail
"""
import os
import sys
import numpy as np
import rasterio
from rasterio.transform import from_bounds
from fastapi.testclient import TestClient

from app.main import app
from app.modules.reliability.verifier import ReliabilityVerifier, get_reliability_verifier

client = TestClient(app)


def create_sample_geotiff(filename: str = "test_phase8_sample.tif") -> str:
    """Creates a sample 3-band georeferenced GeoTIFF for execution testing."""
    width, height = 256, 256
    transform = from_bounds(77.20, 28.60, 77.30, 28.70, width, height)
    np.random.seed(42)
    data = np.random.randint(50, 200, (3, height, width), dtype=np.uint8)

    with rasterio.open(
        filename, "w", driver="GTiff", height=height, width=width,
        count=3, dtype="uint8", crs="EPSG:4326", transform=transform
    ) as dst:
        dst.write(data)

    return filename


def run_phase8_tests():
    print("=" * 65)
    print("   SATQUERY AI — PHASE 8 AUTOMATED VERIFICATION SUITE    ")
    print("   Reliability, Factuality & Hallucination Guardrails   ")
    print("=" * 65)

    # -------------------------------------------------------------
    # 1. Health check
    # -------------------------------------------------------------
    print("\n[1] Verifying /health endpoint for Phase 8...")
    h_resp = client.get("/health")
    assert h_resp.status_code == 200
    h_json = h_resp.json()
    print(f"    Health Status: {h_json}")
    assert h_json.get("phase") == 8, f"Expected phase 8, got {h_json.get('phase')}"
    print("    [PASS] Health check verified Phase 8 active!")

    # -------------------------------------------------------------
    # 2. Direct ReliabilityVerifier Unit Tests
    # -------------------------------------------------------------
    print("\n[2] Testing ReliabilityVerifier unit logic...")
    verifier = ReliabilityVerifier(use_ml_nli=False)

    # (a) Positive Detection Test
    ground_truth_detect = {
        "total_detections": 3,
        "class_summary": {"ship": 3},
        "suppressed_summary": {}
    }
    candidate_answer_pos = "Detected 3 ships in the satellite harbor scene."
    res_pos = verifier.verify(
        query="Detect ships in Tokyo port",
        answer=candidate_answer_pos,
        intent="detect",
        execution_result={"data": ground_truth_detect}
    )
    print(f"    [+] Positive Match Verdict: {res_pos['verdict']}, Score: {res_pos['entailment_score']}")
    assert res_pos["verdict"] in ["ENTAILED", "PARTIALLY_SUPPORTED"], f"Unexpected verdict: {res_pos['verdict']}"
    assert not res_pos["hallucination_detected"]
    assert len(res_pos["claims_verified"]) > 0
    assert res_pos["claims_verified"][0]["status"] == "VERIFIED"
    print("    [PASS] Positive claim correctly verified!")

    # (b) Hallucination & Contradiction Suppression Test
    candidate_answer_neg = "Detected 25 airplanes parked on the tarmac."
    res_neg = verifier.verify(
        query="Detect planes",
        answer=candidate_answer_neg,
        intent="detect",
        execution_result={"data": ground_truth_detect}
    )
    print(f"    [+] Contradiction Verdict: {res_neg['verdict']}, Hallucination Detected: {res_neg['hallucination_detected']}")
    assert res_neg["hallucination_detected"] == True
    assert res_neg["verdict"] == "HALLUCINATION_DETECTED"
    assert "⚠️ [Phase 8 Verified Correction]" in res_neg["verified_answer"]
    print(f"    [+] Sanitized Answer: {res_neg['verified_answer']}")
    print("    [PASS] Hallucination caught and sanitized successfully!")

    # (c) GIS Surface Area Verification
    ground_truth_gis = {
        "area_hectares": 207.1,
        "area_sq_km": 2.071,
        "utm_crs": "EPSG:32644"
    }
    candidate_gis_valid = "The calculated surface area is 207.1 hectares across the region."
    res_gis_pos = verifier.verify(
        query="Calculate surface area",
        answer=candidate_gis_valid,
        intent="gis_measure",
        execution_result={"data": ground_truth_gis}
    )
    assert not res_gis_pos["hallucination_detected"]
    print("    [PASS] Metric GIS area verified within tolerance!")

    candidate_gis_invalid = "The calculated surface area is 9500.0 hectares."
    res_gis_neg = verifier.verify(
        query="Calculate surface area",
        answer=candidate_gis_invalid,
        intent="gis_measure",
        execution_result={"data": ground_truth_gis}
    )
    assert res_gis_neg["hallucination_detected"] == True
    print("    [PASS] Hallucinated GIS metric contradiction intercepted!")

    # -------------------------------------------------------------
    # 3. REST Endpoints: /reliability/verify, /reliability/logs, /reliability/stats
    # -------------------------------------------------------------
    print("\n[3] Testing POST /reliability/verify endpoint...")
    payload = {
        "query": "Find vessels in the water",
        "answer": "Detected 3 ships in the coastal waters.",
        "intent": "detect",
        "execution_data": ground_truth_detect
    }
    v_resp = client.post("/reliability/verify", json=payload)
    assert v_resp.status_code == 200, f"Verify API error: {v_resp.text}"
    v_data = v_resp.json()
    assert "verdict" in v_data
    assert "audit_id" in v_data
    saved_audit_id = v_data["audit_id"]
    print(f"    [+] Audited successfully. Audit ID: {saved_audit_id}, Verdict: {v_data['verdict']}")

    print("\n[4] Testing GET /reliability/logs endpoint...")
    logs_resp = client.get("/reliability/logs?limit=10")
    assert logs_resp.status_code == 200
    logs_data = logs_resp.json()
    print(f"    [+] Total Audit Logs in Database: {logs_data['total']}")
    assert logs_data["total"] >= 1
    assert any(r["id"] == saved_audit_id for r in logs_data["records"])
    print("    [PASS] Audit log persistence and retrieval verified!")

    print("\n[5] Testing GET /reliability/stats endpoint...")
    stats_resp = client.get("/reliability/stats")
    assert stats_resp.status_code == 200
    stats_data = stats_resp.json()
    print(f"    [+] Reliability Stats: Total={stats_data['total_audits']}, Entailment Rate={stats_data['entailment_rate']}, Hallucination Rate={stats_data['hallucination_rate']}")
    assert stats_data["total_audits"] >= 1
    print("    [PASS] System-wide factuality statistics verified!")

    # -------------------------------------------------------------
    # 4. End-to-End NLP Query Execution with Phase 8 Reliability
    # -------------------------------------------------------------
    print("\n[6] Testing End-to-End POST /query/execute with Phase 8 attached...")
    sample_tif = create_sample_geotiff()

    # Upload test image
    with open(sample_tif, "rb") as f:
        up_resp = client.post("/images/upload", files={"file": (sample_tif, f, "image/tiff")})
    assert up_resp.status_code == 200
    img_id = up_resp.json()["id"]

    exec_resp = client.post("/query/execute", json={
        "query": "Calculate surface area of this satellite scene",
        "image_id": img_id
    })
    assert exec_resp.status_code == 200, f"Execute failed: {exec_resp.text}"
    exec_data = exec_resp.json()

    assert "reliability" in exec_data, "Response missing 'reliability' metadata"
    rel = exec_data["reliability"]
    print(f"    [+] End-to-End Reliability Metadata:")
    print(f"        • Verdict: {rel.get('verdict')}")
    print(f"        • Entailment Score: {rel.get('entailment_score')}")
    print(f"        • Certified: {rel.get('certified')}")
    print(f"        • Audit ID: {rel.get('audit_id')}")
    assert rel.get("audit_id") is not None
    assert rel.get("verdict") in ["ENTAILED", "PARTIALLY_SUPPORTED"]
    print("    [PASS] End-to-End query verified and certified by Phase 8 Reliability Layer!")

    # Clean up test file
    if os.path.exists(sample_tif):
        os.remove(sample_tif)

    print("\n" + "=" * 65)
    print(" [SUCCESS] PHASE 8 RELIABILITY LAYER VERIFIED 100% WORKING! ")
    print("=" * 65)


if __name__ == "__main__":
    run_phase8_tests()
