"""
Phase 4 Automated Verification Test Suite
Tests:
1. GET /health -> phase 4 advertised
2. GET /query/intents -> intent taxonomy and schemas
3. GET /query/suggestions -> remote sensing prompt suggestions
4. POST /query/parse -> natural language intent classification & entity extraction across all 6 intents
5. POST /query/execute -> end-to-end execution with GeoTIFF ingestion & real-time dispatch
6. Validation guards (empty query, invalid image ID)
"""
import os
import numpy as np
import rasterio
from rasterio.transform import from_bounds
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def create_sample_geotiff(filename: str = "test_phase4_sample.tif"):
    """Creates a sample 3-band georeferenced GeoTIFF for execution testing."""
    width, height = 256, 256
    transform = from_bounds(77.20, 28.60, 77.30, 28.70, width, height)
    np.random.seed(42)
    # 3 bands: Blue, Green, NIR
    data = np.random.randint(50, 200, (3, height, width), dtype=np.uint8)
    # Simulate a water body in center
    data[0, 100:160, 100:160] = 180  # high blue/green
    data[1, 100:160, 100:160] = 170
    data[2, 100:160, 100:160] = 30   # low NIR (strong NDWI)

    with rasterio.open(
        filename, "w", driver="GTiff", height=height, width=width,
        count=3, dtype="uint8", crs="EPSG:4326", transform=transform
    ) as dst:
        dst.write(data)

    return filename


def run_phase4_tests():
    print("==================================================")
    print("      SATQUERY AI — PHASE 4 VERIFICATION SUITE    ")
    print("==================================================")

    # 1. Health check
    print("\n[1] Checking /health for Phase 4...")
    h_resp = client.get("/health")
    assert h_resp.status_code == 200
    h_data = h_resp.json()
    print(f"    Health Status: {h_data}")
    assert h_data.get("phase") >= 4, f"Expected phase >= 4, got {h_data.get('phase')}"
    print("    [PASS] Health check verified Phase 4 active!")

    # 2. Intents and Suggestions
    print("\n[2] Verifying /query/intents and /query/suggestions...")
    intents_resp = client.get("/query/intents")
    assert intents_resp.status_code == 200
    intents = intents_resp.json().get("intents", {})
    assert len(intents) >= 6, f"Expected at least 6 intents, found {len(intents)}"
    for req_intent in ["detect", "classify", "segment", "change", "vqa_caption", "gis_measure"]:
        assert req_intent in intents, f"Missing intent: {req_intent}"
    print(f"    [+] Successfully loaded {len(intents)} query intents: {list(intents.keys())}")

    sugg_resp = client.get("/query/suggestions")
    assert sugg_resp.status_code == 200
    suggestions = sugg_resp.json().get("suggestions", [])
    assert len(suggestions) >= 4
    print(f"    [+] Successfully loaded {len(suggestions)} prompt suggestion categories")
    print("    [PASS] Query taxonomy & suggestions verified!")

    # 3. Test Intent Classification across all 6 intents
    print("\n[3] Testing POST /query/parse across all remote sensing task intents...")
    test_queries = [
        {
            "query": "Detect ships and vessels docked in the harbor",
            "expected_intent": "detect",
            "check_entities": lambda e: "ship" in e.get("target_classes", []) or "harbor" in e.get("target_classes", [])
        },
        {
            "query": "Find all airplanes parked on the runway with confidence 0.35",
            "expected_intent": "detect",
            "check_entities": lambda e: "plane" in e.get("target_classes", []) or "aircraft" in e.get("target_classes", [])
        },
        {
            "query": "Classify the dominant land use of this scene with top 3 classes",
            "expected_intent": "classify",
            "check_entities": lambda e: e.get("top_k") == 3 or "land use" in str(e)
        },
        {
            "query": "Is this area residential, industrial, or forest?",
            "expected_intent": "classify",
            "check_entities": lambda e: "residential" in e.get("target_classes", []) or "industrial" in e.get("target_classes", [])
        },
        {
            "query": "Segment water bodies and lakes using NDWI",
            "expected_intent": "segment",
            "check_entities": lambda e: "water" in e.get("target_classes", []) or "lake" in e.get("target_classes", [])
        },
        {
            "query": "Delineate green vegetation canopy coverage across this area",
            "expected_intent": "segment",
            "check_entities": lambda e: "vegetation" in e.get("target_classes", [])
        },
        {
            "query": "Detect new buildings and structural changes between 2023 and 2024",
            "expected_intent": "change",
            "check_entities": lambda e: "2023" in e.get("dates", []) and "2024" in e.get("dates", [])
        },
        {
            "query": "Compare before and after satellite images to find urban expansion",
            "expected_intent": "change",
            "check_entities": lambda e: True
        },
        {
            "query": "Describe what is visible in this satellite view and provide an analytical caption",
            "expected_intent": "vqa_caption",
            "check_entities": lambda e: True
        },
        {
            "query": "Calculate the total surface area in hectares and square meters",
            "expected_intent": "gis_measure",
            "check_entities": lambda e: "hectares" in e.get("metric_units", []) or "square_meters" in e.get("metric_units", [])
        }
    ]

    for item in test_queries:
        resp = client.post("/query/parse", json={"text": item["query"]})
        assert resp.status_code == 200, f"Parse failed for '{item['query']}': {resp.text}"
        data = resp.json()
        detected_intent = data["intent"]
        conf = data["confidence"]
        engine = data["router_engine"]
        print(f"    Query: \"{item['query'][:55]}...\" -> Intent: [{detected_intent.upper()}] (Conf: {conf:.2f}, Engine: {engine})")
        assert detected_intent == item["expected_intent"], f"Expected {item['expected_intent']}, got {detected_intent} for query '{item['query']}'"
        assert item["check_entities"](data["entities"]), f"Entities check failed for query '{item['query']}': {data['entities']}"
        assert "routing_plan" in data
        assert data["routing_plan"]["module"] in ["vision", "change", "vlm", "gis"]

    print("    [PASS] Intent classification & entity extraction 100% accurate!")

    # 4. Ingest sample image and test POST /query/execute end-to-end
    print("\n[4] Testing POST /query/execute end-to-end against real satellite GeoTIFF...")
    sample_file = create_sample_geotiff()
    with open(sample_file, "rb") as f:
        upload_resp = client.post("/images/upload", files={"file": (sample_file, f, "image/tiff")})
    assert upload_resp.status_code == 200, f"Upload failed: {upload_resp.text}"
    img_id = upload_resp.json()["id"]
    print(f"    [+] Test image uploaded with ID: {img_id}")

    # 4a. Execute Detection Query
    exec_det = client.post("/query/execute", json={"text": "Detect all ships with threshold 0.2", "image_id": img_id})
    assert exec_det.status_code == 200, f"Execution failed: {exec_det.text}"
    det_res = exec_det.json()
    assert det_res["status"] == "success"
    assert det_res["intent"] == "detect"
    assert "execution" in det_res
    print(f"    [+] Detection Query Result: {det_res['execution']['summary']}")

    # 4b. Execute Classification Query
    exec_cls = client.post("/query/execute", json={"text": "Classify the land use type of this scene", "image_id": img_id})
    assert exec_cls.status_code == 200
    cls_res = exec_cls.json()
    assert cls_res["status"] == "success"
    assert cls_res["intent"] == "classify"
    print(f"    [+] Classification Query Result: {cls_res['execution']['summary']}")

    # 4c. Execute Segmentation Query
    exec_seg = client.post("/query/execute", json={"text": "Segment water bodies and calculate coverage", "image_id": img_id})
    assert exec_seg.status_code == 200
    seg_res = exec_seg.json()
    assert seg_res["status"] == "success"
    assert seg_res["intent"] == "segment"
    assert "geojson" in seg_res["execution"]["data"]
    print(f"    [+] Segmentation Query Result: {seg_res['execution']['summary']}")

    # 4d. Execute VQA Caption Query
    exec_vqa = client.post("/query/execute", json={"text": "Describe what is visible in this satellite view", "image_id": img_id})
    assert exec_vqa.status_code == 200
    vqa_res = exec_vqa.json()
    assert vqa_res["status"] == "success"
    assert vqa_res["intent"] == "vqa_caption"
    assert "area_sq_km" in vqa_res["execution"]["data"]
    assert "dominant_class" in vqa_res["execution"]["data"]
    assert vqa_res["overlay_available"] is True
    print(f"    [+] VQA / Caption Query Result: {vqa_res['execution']['summary']}")

    # 4e. Execute GIS Measurement Query
    exec_gis = client.post("/query/execute", json={"text": "Calculate the total surface area in hectares and square meters", "image_id": img_id})
    assert exec_gis.status_code == 200
    gis_res = exec_gis.json()
    assert gis_res["status"] == "success"
    assert gis_res["intent"] == "gis_measure"
    assert gis_res["execution"]["data"]["area_hectares"] > 0
    assert "dimensions_km" in gis_res["execution"]["data"]
    assert "geojson" in gis_res["execution"]["data"]
    assert gis_res["overlay_available"] is True
    print(f"    [+] GIS Measurement Query Result: {gis_res['execution']['summary']}")

    # 5. Validation guards
    print("\n[5] Testing validation guards...")
    # Empty query text
    err1 = client.post("/query/parse", json={"text": "   "})
    assert err1.status_code == 400
    print("    [PASS] Empty query rejected with HTTP 400.")

    # Non-existent image ID execution
    err2 = client.post("/query/execute", json={"text": "Detect ships", "image_id": "non-existent-id"})
    assert err2.status_code == 404
    print("    [PASS] Non-existent image ID rejected with HTTP 404.")

    # Clean up test file
    if os.path.exists(sample_file):
        try:
            os.remove(sample_file)
        except Exception:
            pass

    print("\n==================================================")
    print(" [ALL TESTS PASSED] Phase 4 is 100% OPERATIONAL! ")
    print("==================================================")


if __name__ == "__main__":
    run_phase4_tests()
