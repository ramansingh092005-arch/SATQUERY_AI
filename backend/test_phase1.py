"""
Phase 1 Ingestion & Tile Test Script
Creates a synthetic georeferenced GeoTIFF (Sentinel-2 style RGB bands)
and tests:
1. POST /images/upload
2. GET /images/
3. GET /images/{id}/metadata
4. GET /images/{id}/tiles/{z}/{x}/{y}.png
5. GET /images/{id}/thumbnail
"""
import numpy as np
import rasterio
from rasterio.transform import from_bounds
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def create_sample_geotiff(filepath="sample_sentinel2.tif"):
    # Create a 256x256 3-band raster over coordinates [77.20, 28.60, 77.30, 28.70] (approx New Delhi)
    width = 256
    height = 256
    bands = 3
    # Bounding box: min_lon, min_lat, max_lon, max_lat
    west, south, east, north = 77.20, 28.60, 77.30, 28.70
    transform = from_bounds(west, south, east, north, width, height)
    
    # Create gradient synthetic imagery
    x = np.linspace(0, 1, width)
    y = np.linspace(0, 1, height)
    xx, yy = np.meshgrid(x, y)
    
    r = (np.sin(xx * 6) * 127 + 128).astype(np.uint8)
    g = (np.cos(yy * 6) * 127 + 128).astype(np.uint8)
    b = ((xx + yy) * 127).astype(np.uint8)
    data = np.stack([r, g, b])
    
    with rasterio.open(
        filepath,
        "w",
        driver="GTiff",
        height=height,
        width=width,
        count=bands,
        dtype=data.dtype,
        crs="EPSG:4326",
        transform=transform
    ) as dst:
        dst.write(data)
    
    print(f"[+] Sample GeoTIFF generated: {filepath}")
    return filepath

def test_pipeline():
    sample_file = create_sample_geotiff()
    
    print("\n--- Testing 1. POST /images/upload ---")
    with open(sample_file, "rb") as f:
        resp = client.post("/images/upload", files={"file": (sample_file, f, "image/tiff")})
    assert resp.status_code == 200, f"Upload failed: {resp.text}"
    img_data = resp.json()
    image_id = img_data["id"]
    print(f"Uploaded successfully! ID: {image_id}")
    print(f"Metadata: CRS={img_data['crs']}, Dimensions={img_data['width']}x{img_data['height']}, Bands={img_data['band_count']}")
    
    print("\n--- Testing 2. GET /images/ ---")
    list_resp = client.get("/images/")
    assert list_resp.status_code == 200
    images = list_resp.json()
    print(f"Total images in DB: {len(images)}")
    assert any(img["id"] == image_id for img in images)
    
    print("\n--- Testing 3. GET /images/{id}/metadata ---")
    meta_resp = client.get(f"/images/{image_id}/metadata")
    assert meta_resp.status_code == 200
    meta = meta_resp.json()
    assert "geojson" in meta
    print(f"GeoJSON Bounding Polygon: {meta['geojson']['geometry']['type']}")
    
    print("\n--- Testing 4. GET /images/{id}/tiles/{z}/{x}/{y}.png ---")
    # For lon 77.25, lat 28.65, zoom 12
    import mercantile
    tile = mercantile.tile(77.25, 28.65, 12)
    tile_resp = client.get(f"/images/{image_id}/tiles/{tile.z}/{tile.x}/{tile.y}.png")
    assert tile_resp.status_code == 200
    assert tile_resp.headers["content-type"] == "image/png"
    print(f"Dynamic Tile at z={tile.z}, x={tile.x}, y={tile.y} returned {len(tile_resp.content)} bytes (image/png)")
    
    print("\n--- Testing 5. GET /images/{id}/thumbnail ---")
    thumb_resp = client.get(f"/images/{image_id}/thumbnail")
    assert thumb_resp.status_code == 200
    assert thumb_resp.headers["content-type"] == "image/png"
    print(f"Thumbnail preview returned {len(thumb_resp.content)} bytes (image/png)")
    
    print("\n[SUCCESS] Phase 1 backend image pipeline verified 100% working!")

if __name__ == "__main__":
    test_pipeline()
