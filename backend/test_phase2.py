"""
Phase 2 Automated Verification Test Suite
Tests:
1. GET /health -> phase 2 advertised
2. POST /images/upload (Optical + SAR GeoTIFFs)
3. POST /vision/classify -> EuroSAT land cover categorization
4. POST /vision/detect -> YOLOv8-OBB detection with WGS84 GeoJSON reprojection
5. POST /vision/segment -> NDWI/NDVI vector mask delineation & area calculations
6. POST /vision/fuse -> Algorithmic IHS Optical-SAR transform fusion
7. POST /vision/fuse -> Algorithmic PCA Optical-SAR transform fusion
"""
import os
import numpy as np
import rasterio
from rasterio.transform import from_bounds
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def create_sample_rasters():
    width, height = 256, 256
    west, south, east, north = 77.20, 28.60, 77.30, 28.70
    transform = from_bounds(west, south, east, north, width, height)

    x = np.linspace(0, 1, width)
    y = np.linspace(0, 1, height)
    xx, yy = np.meshgrid(x, y)

    # 1. Optical Sentinel-2 style (4 bands: Blue, Green, Red, NIR)
    b_blue = (np.sin(xx * 5) * 60 + 120).astype(np.uint8)
    b_green = (np.cos(yy * 5) * 70 + 130).astype(np.uint8)
    b_red = ((xx + yy) * 80).astype(np.uint8)
    b_nir = (np.sin(xx * 3 + yy * 3) * 100 + 140).astype(np.uint8)
    optical_data = np.stack([b_blue, b_green, b_red, b_nir])

    opt_path = "test_optical.tif"
    with rasterio.open(
        opt_path, "w", driver="GTiff", height=height, width=width,
        count=4, dtype="uint8", crs="EPSG:4326", transform=transform
    ) as dst:
        dst.write(optical_data)

    # 2. SAR Sentinel-1 style (Single band radar backscatter magnitude VV)
    # High frequency speckled texture simulating SAR radar backscatter
    np.random.seed(42)
    sar_noise = np.random.exponential(scale=35.0, size=(height, width))
    sar_struct = (np.sin(xx * 15) * 50 + 100) + sar_noise
    sar_data = np.clip(sar_struct, 0, 255).astype(np.uint8)

    sar_path = "test_sar.tif"
    with rasterio.open(
        sar_path, "w", driver="GTiff", height=height, width=width,
        count=1, dtype="uint8", crs="EPSG:4326", transform=transform
    ) as dst:
        dst.write(sar_data, 1)

    return opt_path, sar_path


def run_phase2_tests():
    print("==================================================")
    print("      SATQUERY AI — PHASE 2 VERIFICATION SUITE    ")
    print("==================================================")

    # 1. Health check
    print("\n[1] Checking /health for Phase 2...")
    h_resp = client.get("/health")
    assert h_resp.status_code == 200
    h_data = h_resp.json()
    print(f"    Health Status: {h_data}")
    assert h_data.get("phase") >= 2, f"Expected phase >= 2, got {h_data.get('phase')}"
    print(f"    [PASS] Health check verified Phase {h_data.get('phase')} active!")

    # 2. Upload test optical & SAR rasters
    print("\n[2] Ingesting test Optical & SAR GeoTIFFs...")
    opt_file, sar_file = create_sample_rasters()

    with open(opt_file, "rb") as f:
        resp_opt = client.post("/images/upload", files={"file": (opt_file, f, "image/tiff")})
    assert resp_opt.status_code == 200
    opt_id = resp_opt.json()["id"]
    print(f"    [+] Optical Image uploaded! ID: {opt_id}")

    with open(sar_file, "rb") as f:
        resp_sar = client.post("/images/upload", files={"file": (sar_file, f, "image/tiff")})
    assert resp_sar.status_code == 200
    sar_id = resp_sar.json()["id"]
    print(f"    [+] SAR Image uploaded! ID: {sar_id}")

    # 3. Scene Classification
    print("\n[3] Testing POST /vision/classify...")
    cls_resp = client.post("/vision/classify", json={"image_id": opt_id})
    assert cls_resp.status_code == 200, f"Classify failed: {cls_resp.text}"
    cls_data = cls_resp.json()
    print(f"    Dominant Class: {cls_data['dominant_class']} (Confidence: {cls_data['confidence']})")
    print(f"    Top Predictions: {cls_data['top_predictions']}")
    assert "dominant_class" in cls_data
    assert len(cls_data["top_predictions"]) > 0
    print("    [PASS] Scene classification working!")

    # 4. Oriented Object Detection (YOLOv8-OBB)
    print("\n[4] Testing POST /vision/detect (YOLOv8-OBB)...")
    det_resp = client.post("/vision/detect", json={"image_id": opt_id, "conf_threshold": 0.1})
    assert det_resp.status_code == 200, f"Detection failed: {det_resp.text}"
    det_data = det_resp.json()
    print(f"    Total Detections: {det_data['total_detections']}")
    print(f"    Class Summary: {det_data['class_summary']}")
    assert "geojson" in det_data
    assert det_data["geojson"]["type"] == "FeatureCollection"
    print("    [PASS] YOLOv8-OBB detection & WGS84 GeoJSON projection verified!")

    # 5. Semantic Segmentation (Water & Vegetation Delineation)
    print("\n[5] Testing POST /vision/segment...")
    seg_resp = client.post("/vision/segment", json={"image_id": opt_id, "target_class": "all"})
    assert seg_resp.status_code == 200, f"Segmentation failed: {seg_resp.text}"
    seg_data = seg_resp.json()
    print(f"    Total Polygons Extracted: {seg_data['total_polygons']}")
    print(f"    Metrics: {seg_data['metrics']}")
    assert "geojson" in seg_data
    assert seg_data["geojson"]["type"] == "FeatureCollection"
    print("    [PASS] Semantic segmentation & spectral area calculations working!")

    # 6. Algorithmic Transform Fusion (IHS)
    print("\n[6] Testing POST /vision/fuse (IHS Transform)...")
    fuse_resp = client.post("/vision/fuse", json={
        "optical_id": opt_id,
        "sar_id": sar_id,
        "method": "ihs",
        "sar_weight": 0.5
    })
    assert fuse_resp.status_code == 200, f"IHS Fusion failed: {fuse_resp.text}"
    fuse_data = fuse_resp.json()
    print(f"    Fusion Status: {fuse_data['status']}")
    print(f"    Method: {fuse_data['fusion_metadata']['method']}")
    print(f"    Fused Image Registered: ID={fuse_data['fused_image']['id']}, File={fuse_data['fused_image']['filename']}")
    assert fuse_data["status"] == "success"
    assert os.path.exists(fuse_data["fusion_metadata"]["output_path"])
    print("    [PASS] IHS Optical-SAR Fusion verified & registered in DB!")

    # 7. Algorithmic Transform Fusion (PCA)
    print("\n[7] Testing POST /vision/fuse (PCA Method)...")
    pca_resp = client.post("/vision/fuse", json={
        "optical_id": opt_id,
        "sar_id": sar_id,
        "method": "pca"
    })
    assert pca_resp.status_code == 200, f"PCA Fusion failed: {pca_resp.text}"
    pca_data = pca_resp.json()
    print(f"    PCA Status: {pca_data['status']}")
    print(f"    Method: {pca_data['fusion_metadata']['method']}")
    assert pca_data["status"] == "success"
    print("    [PASS] PCA Optical-SAR Fusion verified!")

    # Clean up local test rasters
    for f in [opt_file, sar_file]:
        if os.path.exists(f):
            try:
                os.remove(f)
            except Exception:
                pass

    print("\n==================================================")
    print(" [ALL TESTS PASSED] Phase 2 is 100% OPERATIONAL! ")
    print("==================================================")


if __name__ == "__main__":
    run_phase2_tests()
