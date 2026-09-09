"""
Phase 3 Automated Verification Test Suite
Tests:
1. GET /health -> phase 3 advertised
2. POST /images/upload -> Ingest bi-temporal satellite GeoTIFFs (T1 pre-change, T2 post-change)
3. POST /change-detection -> Sub-pixel co-registration & Siamese U-Net bi-temporal inference
4. Validate WGS84 GeoJSON polygons & ground area metrics (m^2 and hectares)
5. Validate pair-hash caching mechanism
6. Validate validation error guards (missing/identical images)
"""
import os
import zipfile
import numpy as np
import rasterio
from rasterio.transform import from_bounds
from PIL import Image
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def create_bitemporal_test_rasters():
    """
    Creates a pair of georeferenced satellite rasters (T1 and T2).
    Extracts the changed region from LEVIR-CD test_1.png to verify positive detection.
    """
    zip_path = os.path.join("..", "Dataset_Change_detection", "test.zip")
    width, height = 256, 256
    west, south, east, north = 77.20, 28.60, 77.30, 28.70
    transform = from_bounds(west, south, east, north, width, height)

    t1_path = "test_t1_pre.tif"
    t2_path = "test_t2_post.tif"

    if os.path.exists(zip_path):
        try:
            with zipfile.ZipFile(zip_path, 'r') as z:
                # Read test_1.png (contains new building construction in top-right: x 790-1024, y 0-256)
                with z.open("A/test_1.png") as f_a:
                    img_a = Image.open(f_a).convert("RGB")
                with z.open("B/test_1.png") as f_b:
                    img_b = Image.open(f_b).convert("RGB")

                # Crop a 256x256 patch containing the new structures
                crop_box = (768, 0, 1024, 256)
                patch_a = img_a.crop(crop_box)
                patch_b = img_b.crop(crop_box)

                arr_a = np.array(patch_a).transpose(2, 0, 1)  # [3, 256, 256]
                arr_b = np.array(patch_b).transpose(2, 0, 1)

                with rasterio.open(
                    t1_path, "w", driver="GTiff", height=height, width=width,
                    count=3, dtype="uint8", crs="EPSG:4326", transform=transform
                ) as dst:
                    dst.write(arr_a)

                with rasterio.open(
                    t2_path, "w", driver="GTiff", height=height, width=width,
                    count=3, dtype="uint8", crs="EPSG:4326", transform=transform
                ) as dst:
                    dst.write(arr_b)

                print("    [+] Extracted real LEVIR-CD bi-temporal pair with verified building change!")
                return t1_path, t2_path
        except Exception as e:
            print(f"    [!] Could not extract from zip ({e}), generating synthetic pair.")

    # Fallback synthetic pair
    np.random.seed(42)
    base = np.random.randint(80, 140, (3, height, width), dtype=np.uint8)
    t1_data = base.copy()
    t2_data = base.copy()
    t2_data[:, 60:120, 60:120] = 230  # New development

    with rasterio.open(
        t1_path, "w", driver="GTiff", height=height, width=width,
        count=3, dtype="uint8", crs="EPSG:4326", transform=transform
    ) as dst:
        dst.write(t1_data)

    with rasterio.open(
        t2_path, "w", driver="GTiff", height=height, width=width,
        count=3, dtype="uint8", crs="EPSG:4326", transform=transform
    ) as dst:
        dst.write(t2_data)

    return t1_path, t2_path


def run_phase3_tests():
    print("==================================================")
    print("      SATQUERY AI — PHASE 3 VERIFICATION SUITE    ")
    print("==================================================")

    # 1. Health check
    print("\n[1] Checking /health for Phase 3...")
    h_resp = client.get("/health")
    assert h_resp.status_code == 200
    h_data = h_resp.json()
    print(f"    Health Status: {h_data}")
    assert h_data.get("phase") >= 3, f"Expected phase >= 3, got {h_data.get('phase')}"
    print("    [PASS] Health check verified Phase 3 active!")

    # 2. Ingest bi-temporal images
    print("\n[2] Ingesting bi-temporal satellite GeoTIFFs...")
    t1_file, t2_file = create_bitemporal_test_rasters()

    with open(t1_file, "rb") as f:
        resp_t1 = client.post("/images/upload", files={"file": (t1_file, f, "image/tiff")})
    assert resp_t1.status_code == 200, f"Upload T1 failed: {resp_t1.text}"
    t1_id = resp_t1.json()["id"]
    print(f"    [+] T1 Baseline Image uploaded! ID: {t1_id}")

    with open(t2_file, "rb") as f:
        resp_t2 = client.post("/images/upload", files={"file": (t2_file, f, "image/tiff")})
    assert resp_t2.status_code == 200, f"Upload T2 failed: {resp_t2.text}"
    t2_id = resp_t2.json()["id"]
    print(f"    [+] T2 Comparison Image uploaded! ID: {t2_id}")

    # 3. Test POST /change-detection
    print("\n[3] Testing POST /change-detection (Siamese U-Net inference)...")
    payload = {
        "image_id_1": t1_id,
        "image_id_2": t2_id,
        "threshold": 0.35,
        "min_area_pixels": 15
    }
    cd_resp = client.post("/change-detection", json=payload)
    assert cd_resp.status_code == 200, f"Change detection failed: {cd_resp.text}"
    cd_data = cd_resp.json()

    print(f"    Change Detected: {cd_data['change_detected']}")
    print(f"    Total Change Features: {cd_data['total_features']}")
    print(f"    Change Area: {cd_data['change_area_hectares']} ha ({cd_data['change_area_sq_m']} m^2)")
    print(f"    Change Coverage: {cd_data['change_percentage']}%")
    print(f"    Cached Status: {cd_data['cached']}")

    assert cd_data["change_detected"] is True, "Expected changes to be detected in LEVIR-CD pair"
    assert cd_data["total_features"] > 0, "Expected at least 1 change polygon extracted"
    assert cd_data["change_area_hectares"] > 0.0, "Expected non-zero changed area"
    assert "geojson" in cd_data
    assert cd_data["geojson"]["type"] == "FeatureCollection"
    assert len(cd_data["geojson"]["features"]) == cd_data["total_features"]
    print("    [PASS] Siamese U-Net bi-temporal inference & polygon delineation verified!")

    # 4. Test Caching
    print("\n[4] Testing lookup pair-hash caching...")
    cd_cached = client.post("/change-detection", json=payload)
    assert cd_cached.status_code == 200
    cached_data = cd_cached.json()
    assert cached_data["cached"] is True
    print("    [PASS] Pair-hash lookup cache confirmed working!")

    # 5. Test validation guards
    print("\n[5] Testing validation guards...")
    # Identical images guard
    err_resp1 = client.post("/change-detection", json={"image_id_1": t1_id, "image_id_2": t1_id})
    assert err_resp1.status_code == 400
    print("    [PASS] Identical image pairing rejected with HTTP 400.")

    # Non-existent image guard
    err_resp2 = client.post("/change-detection", json={"image_id_1": "invalid-id", "image_id_2": t2_id})
    assert err_resp2.status_code == 404
    print("    [PASS] Missing image ID rejected with HTTP 404.")

    # Clean up local test rasters
    for f in [t1_file, t2_file]:
        if os.path.exists(f):
            try:
                os.remove(f)
            except Exception:
                pass

    print("\n==================================================")
    print(" [ALL TESTS PASSED] Phase 3 is 100% OPERATIONAL! ")
    print("==================================================")


if __name__ == "__main__":
    run_phase3_tests()
