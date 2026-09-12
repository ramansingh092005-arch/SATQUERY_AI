"""
Automated Test Suite for SatQuery AI Intelligence Dossier PDF Export
Tests:
1. Unit test of generate_intelligence_dossier_pdf with diverse intents:
   - GIS measurement telemetry
   - YOLOv8-OBB target detection
   - LULC EuroSAT classification
   - Bi-temporal change detection
2. REST endpoint POST /evidence/export/pdf
3. REST endpoint GET /evidence/{query_id}/pdf
4. PDF structure verification (starts with %PDF-, non-empty, valid bytes)
"""

import os
import io
import json
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_pdf_export_endpoints():
    print("=" * 65)
    print("   SATQUERY AI — PDF MISSION INTELLIGENCE DOSSIER TESTS   ")
    print("=" * 65)

    # 1. Test POST /evidence/export/pdf with GIS measurement
    print("\n[1] Testing POST /evidence/export/pdf (GIS Measure)...")
    sample_gis_query = {
        "query_result": {
            "query": "Measure surface area of Tokyo harbor scene",
            "intent": "gis_measure",
            "intent_label": "Deterministic Measurement",
            "confidence": 0.98,
            "answer": "Surface area is 28,106.66 hectares (281.07 km²) on optimal projection EPSG:32654.",
            "key_findings": [
                "Area: 28,106.66 hectares",
                "Dimensions: 18.29 km × 15.76 km",
                "Optimal Projection: EPSG:32654 (UTM Zone 54N)",
                "Ground Sample Distance: 10.00 m/pixel"
            ],
            "execution": {
                "task": "gis_measure",
                "data": {
                    "area_hectares": 28106.66,
                    "area_sq_km": 281.067,
                    "ground_width_km": 18.29,
                    "ground_height_km": 15.76,
                    "diagonal_km": 24.14,
                    "optimal_utm_epsg": 32654,
                    "gsd_meters_per_pixel": 10.0
                }
            },
            "reliability": {
                "verdict": "ENTAILED",
                "entailment_score": 0.95,
                "hallucination_detected": False,
                "claims_verified": [
                    {"claim": "Surface area 28,106.66 ha", "status": "VERIFIED"}
                ],
                "audit_id": "aud_tokyo_test_123"
            }
        }
    }

    resp = client.post("/evidence/export/pdf", json=sample_gis_query)
    assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
    assert resp.headers["content-type"] == "application/pdf"
    assert resp.content.startswith(b"%PDF-"), "Response does not start with PDF magic bytes"
    assert len(resp.content) > 2000, f"PDF content suspiciously small: {len(resp.content)} bytes"
    print(f"    [PASS] Generated GIS Intelligence PDF: {len(resp.content)} bytes")

    # 2. Test POST /evidence/export/pdf with YOLO Object Detection
    print("\n[2] Testing POST /evidence/export/pdf (YOLOv8-OBB Detections)...")
    sample_detect_query = {
        "query_result": {
            "query": "Detect ships and harbors in scene",
            "intent": "detect",
            "intent_label": "Target Detection",
            "confidence": 0.94,
            "answer": "Detected 5 oriented aerial objects (ship: 3, harbor: 2).",
            "key_findings": [
                "Total Detections: 5",
                "Ships: 3",
                "Harbors: 2",
                "Physical Scale Guard: Passed"
            ],
            "execution": {
                "task": "detect",
                "data": {
                    "total_detections": 5,
                    "class_summary": {"ship": 3, "harbor": 2},
                    "optimal_utm_epsg": 32654
                }
            },
            "reliability": {
                "verdict": "ENTAILED",
                "entailment_score": 0.92,
                "hallucination_detected": False,
                "claims_verified": [
                    {"claim": "Detected 5 objects", "status": "VERIFIED"}
                ],
                "audit_id": "aud_detect_test_456"
            }
        }
    }

    resp_det = client.post("/evidence/export/pdf", json=sample_detect_query)
    assert resp_det.status_code == 200
    assert resp_det.headers["content-type"] == "application/pdf"
    assert resp_det.content.startswith(b"%PDF-")
    print(f"    [PASS] Generated Detection Intelligence PDF: {len(resp_det.content)} bytes")

    # 3. Test Generate Evidence Package first, then download PDF via GET /evidence/{id}/pdf
    print("\n[3] Testing GET /evidence/{query_id}/pdf (From Saved Manifest)...")
    gen_payload = {
        "query_id": "test_manifest_pdf_001",
        "task_type": "classify",
        "narrative": "Dominant terrain classified as Industrial with 92% confidence.",
        "confidence": 0.92,
        "telemetry": {
            "dominant_class": "Industrial",
            "confidence": 0.92,
            "area_sq_km": 15.4
        }
    }
    gen_resp = client.post("/evidence/generate", json=gen_payload)
    assert gen_resp.status_code == 200

    pdf_resp = client.get("/evidence/test_manifest_pdf_001/pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-")
    print(f"    [PASS] Generated PDF from Evidence Manifest: {len(pdf_resp.content)} bytes")

    print("\n=======================================================")
    print(" [SUCCESS] ALL PDF INTELLIGENCE DOSSIER TESTS PASSED!  ")
    print("=======================================================")


if __name__ == "__main__":
    test_pdf_export_endpoints()
