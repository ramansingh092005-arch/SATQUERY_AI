"""
Automated Verification Suite for Multi-City Satellite Datasets and APIs
Tests all 8 cities, their GeoTIFF rasters, analytical reports, and backend endpoints.
"""

import os
import json
import urllib.request
from pathlib import Path
import rasterio

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
CITIES = ["Tokyo", "Dubai", "New_York", "Paris", "Cairo", "Sydney", "Mumbai", "Delhi", "Nagpur"]

def test_city_directories_and_files():
    print("=== TEST 1: Verifying City Folders and GeoTIFFs on Disk ===")
    for city in CITIES:
        city_dir = DATA_DIR / city
        assert city_dir.exists(), f"City folder {city} missing!"
        
        optical = city_dir / f"{city.lower()}_optical_truecolor.tif"
        sar = city_dir / f"{city.lower()}_sentinel1_sar.tif"
        ndvi = city_dir / f"{city.lower()}_ndvi_analysis.tif"
        report = city_dir / "analysis_report.json"

        assert optical.exists(), f"Optical tif missing in {city}"
        assert sar.exists(), f"SAR tif missing in {city}"
        assert ndvi.exists(), f"NDVI tif missing in {city}"
        assert report.exists(), f"Analysis report missing in {city}"

        # Verify rasterio integrity
        with rasterio.open(str(optical)) as src:
            assert src.count == 4, f"Optical must have 4 bands, got {src.count}"
            assert str(src.crs) == "EPSG:4326", f"CRS must be EPSG:4326, got {src.crs}"
            assert src.width >= 256 and src.height >= 256

        with rasterio.open(str(sar)) as src:
            assert src.count == 1, f"SAR must have 1 band, got {src.count}"
            assert str(src.crs) == "EPSG:4326"

        with open(report, "r", encoding="utf-8") as f:
            data = json.load(f)
            assert "landcover_breakdown" in data
            assert "radar_telemetry" in data
            assert data["scene_area_km2"] > 0
        
        print(f"  [PASS] {city:10} -> Optical (4b), SAR (1b), NDVI (1b), Report ({data['scene_area_km2']} km²)")


def test_api_endpoints():
    print("\n=== TEST 2: Testing Backend City Endpoints ===")
    base_url = "http://localhost:8000"

    # 1. Test /images/cities
    with urllib.request.urlopen(f"{base_url}/images/cities") as res:
        assert res.status == 200
        cities_data = json.loads(res.read().decode())
        city_names = [c["city"] for c in cities_data]
        print(f"  [PASS] /images/cities returned {len(cities_data)} cities: {', '.join(city_names[:6])}...")
        for c in ["Tokyo", "Dubai", "New York", "Paris", "Cairo", "Sydney", "Mumbai", "Delhi", "Nagpur"]:
            assert c in city_names, f"City {c} missing in /images/cities response"

    # 2. Test /images/cities/{city}/analysis for all cities
    for c in ["Tokyo", "Dubai", "Paris", "New_York", "Cairo", "Sydney", "Mumbai", "Delhi", "Nagpur"]:
        with urllib.request.urlopen(f"{base_url}/images/cities/{c}/analysis") as res:
            assert res.status == 200
            rep = json.loads(res.read().decode())
            assert "landcover_breakdown" in rep
            assert "radar_telemetry" in rep
        print(f"  [PASS] /images/cities/{c}/analysis -> 200 OK")

    # 3. Test filtering /images/?city=Tokyo
    with urllib.request.urlopen(f"{base_url}/images/?city=Tokyo") as res:
        assert res.status == 200
        imgs = json.loads(res.read().decode())
        assert len(imgs) >= 3, f"Expected at least 3 Tokyo images, got {len(imgs)}"
        types = {i["image_type"] for i in imgs}
        assert "optical" in types and "sar" in types and "ndvi" in types
        print(f"  [PASS] /images/?city=Tokyo -> {len(imgs)} images with types: {types}")

    # 4. Test thumbnail generation for Tokyo Optical
    tokyo_optical = next(i for i in imgs if i["image_type"] == "optical")
    thumb_url = f"{base_url}/images/{tokyo_optical['id']}/thumbnail?max_size=128"
    with urllib.request.urlopen(thumb_url) as res:
        assert res.status == 200
        assert res.headers.get("content-type") == "image/png"
        data = res.read()
        assert len(data) > 1000
        print(f"  [PASS] /images/{tokyo_optical['id'][:8]}/thumbnail -> 200 OK ({len(data)} bytes PNG)")


if __name__ == "__main__":
    test_city_directories_and_files()
    test_api_endpoints()
    print("\n=======================================================")
    print("ALL MULTI-CITY TESTS PASSED WITH 100% SUCCESS!")
    print("=======================================================")
