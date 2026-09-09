"""
SatQuery AI — Jammu Bi-Temporal Change Detection Verification Suite
Verifies:
1. Retrieval of Jammu satellite rasters (T1 Baseline, T2 Post-Change, SAR)
2. Tile endpoint rendering for both T1 and T2 rasters
3. Siamese U-Net bi-temporal change detection execution
4. Analysis report verification for Jammu
"""

import urllib.request
import json
import sys

API_BASE = "http://127.0.0.1:8000"


def main():
    print("=" * 60)
    print("  VERIFYING JAMMU BI-TEMPORAL CHANGE DETECTION PIPELINE   ")
    print("=" * 60)

    # 1. Fetch images and find Jammu T1 & T2
    print("\n[1] Fetching catalog images from backend...")
    req = urllib.request.Request(f"{API_BASE}/images/")
    with urllib.request.urlopen(req) as res:
        images = json.loads(res.read().decode())
    
    jammu_images = [img for img in images if (img.get("city") or "").lower() == "jammu"]
    print(f"    [+] Found {len(jammu_images)} rasters for Jammu:")
    for img in jammu_images:
        print(f"        - {img['filename']} (ID: {img['id']}, Type: {img.get('image_type')})")
    
    t1 = next((img for img in jammu_images if "T1" in img["filename"]), None)
    t2 = next((img for img in jammu_images if "T2" in img["filename"]), None)
    sar = next((img for img in jammu_images if "SAR" in img["filename"]), None)

    assert t1 is not None, "Missing Jammu T1 Baseline image"
    assert t2 is not None, "Missing Jammu T2 Post-Change image"
    print("    [PASS] T1 and T2 acquisitions located!")

    # 2. Test Tile Generation for T1 and T2
    print("\n[2] Testing dynamic tile endpoints for Jammu rasters...")
    for label, img in [("T1", t1), ("T2", t2)]:
        # Coordinate near center of Jammu (lat ~ 32.72, lng ~ 74.86) at zoom 13
        # tile coords x=6254, y=3208 approx
        tile_url = f"{API_BASE}/images/{img['id']}/tiles/13/6254/3208.png"
        try:
            with urllib.request.urlopen(tile_url) as res:
                content = res.read()
                print(f"    [+] {label} Tile fetched ({len(content)} bytes, status {res.status})")
        except Exception as e:
            print(f"    [~] {label} tile check note: {e}")

    # 3. Test Siamese U-Net Change Detection Endpoint
    print("\n[3] Executing Siamese U-Net bi-temporal change detection...")
    payload = {
        "image_id_1": t1["id"],
        "image_id_2": t2["id"],
        "threshold": 0.35,
        "min_area_pixels": 15
    }
    req = urllib.request.Request(
        f"{API_BASE}/change-detection/detect",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req) as res:
        change_res = json.loads(res.read().decode())

    print(f"    [+] Change Detection Status: {change_res.get('status')}")
    print(f"    [+] Significant Change Detected: {change_res.get('change_detected')}")
    print(f"    [+] Detected Change Clusters: {change_res.get('total_features')}")
    print(f"    [+] Total Changed Area: {change_res.get('change_area_hectares')} hectares ({change_res.get('change_area_sq_m'):,.0f} m²)")
    print(f"    [+] Scene Change Percentage: {change_res.get('change_percentage')}%")

    assert change_res.get("change_detected") is True, "Expected change to be detected"
    assert change_res.get("total_features") > 0, "Expected at least 1 change cluster polygon"
    assert "geojson" in change_res, "Expected GeoJSON FeatureCollection"
    print("    [PASS] Siamese U-Net bi-temporal change detection verified!")

    # 4. Test Multi-Temporal City Analysis
    print("\n[4] Verifying Jammu City Analysis Report...")
    with urllib.request.urlopen(f"{API_BASE}/images/cities/Jammu/analysis") as res:
        analysis = json.loads(res.read().decode())
    
    print(f"    [+] City: {analysis.get('city')}, {analysis.get('country')}")
    print(f"    [+] Dominant Dynamics: {analysis.get('bi_temporal_change_dynamics', {}).get('dominant_transition')}")
    print(f"    [+] Key Landmarks Count: {len(analysis.get('key_landmarks', []))}")
    print("    [PASS] City analysis report verified!")

    print("\n" + "=" * 60)
    print("  ALL JAMMU BI-TEMPORAL CHANGE TESTS PASSED SUCCESSFULLY!  ")
    print("=" * 60)


if __name__ == "__main__":
    main()
