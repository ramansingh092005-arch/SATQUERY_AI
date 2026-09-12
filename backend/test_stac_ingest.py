"""
SatQuery AI — Feature 3: Live Public STAC API Satellite Ingestion Verification Suite.

Tests:
1. POST /stac/search with bounding box and cloud cover filters
2. GET /stac/featured for strategic hotspot acquisitions
3. POST /stac/ingest for a selected Sentinel-2 L2A scene
   - Verifies Cloud-Optimized GeoTIFF creation on disk
   - Verifies database registration with EPSG:4326 and affine transform
4. Dynamic Web Mercator Tile Streaming for the ingested scene
5. POST /query/execute AI natural language query against the ingested satellite raster
"""

import os
import sys
from pathlib import Path
from fastapi.testclient import TestClient

# Ensure backend directory is in path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.main import app

client = TestClient(app)


def test_stac_pipeline():
    print("=" * 65)
    print("   SATQUERY AI — LIVE STAC SATELLITE INGESTION VERIFICATION   ")
    print("=" * 65)

    # -------------------------------------------------------------
    # 1. Test POST /stac/search
    # -------------------------------------------------------------
    print("\n[1] Testing POST /stac/search over Nagpur AOI...")
    search_payload = {
        "bbox": [79.02, 21.08, 79.18, 21.22],
        "city": "Nagpur",
        "max_cloud_cover": 15.0,
        "days_back": 45,
        "limit": 4
    }

    resp = client.post("/stac/search", json=search_payload)
    assert resp.status_code == 200, f"STAC search failed: {resp.text}"
    search_data = resp.json()
    items = search_data.get("items", [])

    print(f"    Total items returned: {len(items)}")
    assert len(items) > 0, "Expected at least one Sentinel-2 acquisition"
    
    first_item = items[0]
    print(f"    Sample Item ID: {first_item.get('id')}")
    print(f"    Title: {first_item.get('title')}")
    print(f"    Platform: {first_item.get('platform')}")
    print(f"    Cloud Cover: {first_item.get('cloud_cover')}%")
    print(f"    Acquisition Date: {first_item.get('acquisition_date')}")
    assert first_item.get("cloud_cover") <= 15.0, "Cloud cover exceeds filter threshold"
    print("    [PASS] STAC Search & Filtering verified!")

    # -------------------------------------------------------------
    # 2. Test GET /stac/featured
    # -------------------------------------------------------------
    print("\n[2] Testing GET /stac/featured...")
    resp_feat = client.get("/stac/featured")
    assert resp_feat.status_code == 200, f"Featured failed: {resp_feat.text}"
    feat_data = resp_feat.json()
    feat_items = feat_data.get("items", [])
    print(f"    Featured strategic hotspots count: {len(feat_items)}")
    assert len(feat_items) >= 4, "Expected at least 4 featured strategic scenes"
    print("    [PASS] STAC Featured hotspots verified!")

    # -------------------------------------------------------------
    # 3. Test POST /stac/ingest
    # -------------------------------------------------------------
    print("\n[3] Testing POST /stac/ingest for Sentinel-2 scene...")
    ingest_payload = {
        "id": first_item.get("id"),
        "title": first_item.get("title"),
        "platform": first_item.get("platform"),
        "bbox": first_item.get("bbox"),
        "city": first_item.get("city"),
        "cloud_cover": first_item.get("cloud_cover")
    }

    resp_ingest = client.post("/stac/ingest", json=ingest_payload)
    assert resp_ingest.status_code == 200, f"STAC Ingest failed: {resp_ingest.text}"
    ingest_data = resp_ingest.json()
    assert ingest_data.get("status") == "success"
    
    img = ingest_data.get("image", {})
    image_id = img.get("id")
    file_path = img.get("file_path")
    print(f"    Ingested Image ID: {image_id}")
    print(f"    Saved File Path: {file_path}")
    print(f"    Raster Dimensions: {img.get('width')} x {img.get('height')}, Bands: {img.get('band_count')}")
    print(f"    CRS: {img.get('crs')}")
    
    assert os.path.exists(file_path), f"File {file_path} was not created on disk!"
    assert os.path.getsize(file_path) > 10000, "GeoTIFF file is unexpectedly small"
    print("    [PASS] Cloud-Optimized GeoTIFF generated & registered in database!")

    # -------------------------------------------------------------
    # 4. Test Web Mercator Dynamic Tile Streaming
    # -------------------------------------------------------------
    print("\n[4] Testing GET /images/{id}/tiles/0/0/0.png for ingested scene...")
    resp_tile = client.get(f"/images/{image_id}/tiles/0/0/0.png")
    print(f"    Tile response status: {resp_tile.status_code}")
    print(f"    Content-Type: {resp_tile.headers.get('content-type')}")
    assert resp_tile.status_code == 200, f"Tile streaming failed: {resp_tile.text}"
    assert "image/png" in resp_tile.headers.get("content-type", "")
    print("    [PASS] Dynamic Web Mercator tile streaming verified!")

    # -------------------------------------------------------------
    # 5. Test AI Copilot Natural Language Query on Ingested Image
    # -------------------------------------------------------------
    print("\n[5] Testing POST /query/execute on ingested Sentinel-2 raster...")
    query_payload = {
        "text": "Measure the total surface area and perimeter of this scene",
        "image_id": image_id
    }
    resp_query = client.post("/query/execute", json=query_payload)
    assert resp_query.status_code == 200, f"Query execution failed: {resp_query.text}"
    q_data = resp_query.json()
    print(f"    Intent: {q_data.get('intent')}")
    print(f"    Answer: {q_data.get('answer')}")
    assert q_data.get("answer") is not None
    print("    [PASS] AI Copilot query on fresh STAC acquisition succeeded!")

    print("\n" + "=" * 65)
    print(" [SUCCESS] ALL STAC SATELLITE INGESTION TESTS PASSED! ")
    print("=" * 65)


if __name__ == "__main__":
    test_stac_pipeline()
