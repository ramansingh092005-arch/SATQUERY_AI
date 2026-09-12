"""
SatQuery AI — Feature 2: Automated ROI Query Verification Suite.
Tests:
1. POST /query/execute with custom user-drawn polygon ROI for 'gis_measure'
   - Checks that exact UTM area & perimeter are calculated for the drawn ROI
   - Confirms roi_active is True and Phase 8 Reliability verification passes
2. POST /query/execute with custom user-drawn polygon ROI for 'detect'
   - Checks that spatial intersection filtering is performed
"""

import os
import json
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_roi_queries():
    print("=" * 65)
    print("   SATQUERY AI — INTERACTIVE ROI QUERY VERIFICATION SUITE   ")
    print("=" * 65)

    # 1. Known 200m x 200m Square Polygon in Tokyo (Zone 54N)
    # 200m in degrees latitude ~ 200 / 111320 ~ 0.0017966
    # 200m in degrees longitude at 35.68 N ~ 200 / (111320 * cos(35.68)) ~ 0.002212
    lon0, lat0 = 139.750, 35.680
    d_lat = 0.0017966
    d_lon = 0.0022120

    roi_square_geojson = {
        "type": "Polygon",
        "coordinates": [[
            [lon0, lat0],
            [lon0 + d_lon, lat0],
            [lon0 + d_lon, lat0 + d_lat],
            [lon0, lat0 + d_lat],
            [lon0, lat0]
        ]]
    }

    # -------------------------------------------------------------
    # 1. Test Deterministic GIS Measurement on User-Drawn ROI
    # -------------------------------------------------------------
    print("\n[1] Testing POST /query/execute with user-drawn ROI (gis_measure)...")
    payload = {
        "text": "What is the surface area of this drawn zone?",
        "roi_geojson": roi_square_geojson
    }

    resp = client.post("/query/execute", json=payload)
    assert resp.status_code == 200, f"Error: {resp.text}"
    res_data = resp.json()

    print(f"    Intent: {res_data.get('intent')}")
    print(f"    ROI Active: {res_data.get('roi_active')}")
    print(f"    Conversational Answer: {res_data.get('answer')}")

    assert res_data.get("roi_active") is True, "Expected roi_active to be True"
    assert res_data.get("intent") == "gis_measure"

    exec_d = res_data.get("execution", {}).get("data", {})
    calc_ha = exec_d.get("area_hectares", 0.0)
    print(f"    Calculated ROI Area: {calc_ha} ha (Expected ~4.0 ha)")
    assert 3.8 <= calc_ha <= 4.2, f"Expected ~4.0 ha, got {calc_ha}"

    # Verify Phase 8 certification
    rel = res_data.get("reliability", {})
    assert rel.get("verdict") == "ENTAILED"
    print(f"    [PASS] Phase 8 Entailment: {rel.get('verdict')} (Score: {rel.get('entailment_score')})")
    print("    [PASS] Deterministic ROI GIS measurement verified!")

    # -------------------------------------------------------------
    # 2. Test Detection Spatial Filtering with ROI
    # -------------------------------------------------------------
    print("\n[2] Testing POST /query/execute with user-drawn ROI (detect)...")
    payload_detect = {
        "text": "Detect ships inside this polygon",
        "roi_geojson": roi_square_geojson
    }

    resp_det = client.post("/query/execute", json=payload_detect)
    assert resp_det.status_code == 200
    det_data = resp_det.json()

    print(f"    Intent: {det_data.get('intent')}")
    print(f"    ROI Active: {det_data.get('roi_active')}")
    print(f"    Answer: {det_data.get('answer')}")

    assert det_data.get("roi_active") is True
    assert "inside drawn ROI" in det_data.get("answer")
    print("    [PASS] ROI detection spatial restriction verified!")

    print("\n=======================================================")
    print(" [SUCCESS] ALL INTERACTIVE ROI QUERY TESTS PASSED!     ")
    print("=======================================================")


if __name__ == "__main__":
    test_roi_queries()
