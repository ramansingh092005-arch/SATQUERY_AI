"""
SatQuery AI - Dedicated Jammu Bi-Temporal Dataset Generator & Ingestor
Generates realistic georeferenced GeoTIFFs for Jammu, India:
  - Jammu_T1_Baseline_2020.tif (Pre-change optical acquisition)
  - Jammu_T2_PostChange_2024.tif (Post-change optical acquisition with new infrastructure)
  - Jammu_SAR_Radar.tif (Sentinel-1 C-band SAR radar imagery)
  - analysis_report.json (Multi-temporal urban analysis report)
And auto-ingests them into the SatQuery database.
"""

import os
import sys
import json
import math
import uuid
from pathlib import Path
import numpy as np
import rasterio
from rasterio.transform import from_bounds
from pyproj import Transformer
from shapely.geometry import box
from shapely.ops import transform

# Paths
BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
JAMMU_DIR = DATA_DIR / "Jammu"
JAMMU_DIR.mkdir(parents=True, exist_ok=True)

# Add backend to sys.path for database imports
sys.path.insert(0, str(BASE_DIR / "backend"))

# Jammu Geographical Configuration
JAMMU_BOUNDS = [74.8000, 32.6500, 74.9500, 32.7800]  # [West, South, East, North] in WGS84
UTM_EPSG = 32643  # UTM Zone 43N
H, W = 512, 512

LANDMARKS = [
    {"name": "Tawi River Bridge Corridor", "lat": 32.7180, "lng": 74.8680},
    {"name": "Bahu Fort & Heritage Ridge", "lat": 32.7290, "lng": 74.8760},
    {"name": "Jammu University Campus", "lat": 32.7150, "lng": 74.8710},
    {"name": "Raghunath Bazar Old City Center", "lat": 32.7275, "lng": 74.8580},
    {"name": "Satwari Airport / Defense Zone", "lat": 32.6880, "lng": 74.8380},
    {"name": "New South Expressway Expansion", "lat": 32.6650, "lng": 74.8950}
]


def compute_utm_area(bounds, utm_epsg):
    west, south, east, north = bounds
    wgs84_box = box(west, south, east, north)
    transformer = Transformer.from_crs("EPSG:4326", f"EPSG:{utm_epsg}", always_xy=True)
    utm_box = transform(transformer.transform, wgs84_box)
    return round(utm_box.area / 1_000_000.0, 2)


def generate_tawi_river_mask(h, w):
    """Generates realistic Tawi River geometry flowing through Jammu."""
    y, x = np.mgrid[0:h, 0:w]
    ny = y / h
    nx = x / w

    # River enters from northeast (nx~0.72, ny~0.05), winds southwest through center
    river_center = 0.72 - 0.35 * ny + 0.08 * np.sin(ny * 5.0)
    # River width varies between 18 and 30 pixels
    river_width = 0.035 + 0.01 * np.sin(ny * 7.0)
    water_mask = np.abs(nx - river_center) < river_width
    return water_mask, river_center


def generate_jammu_datasets():
    print("=" * 60)
    print("   GENERATING JAMMU BI-TEMPORAL CHANGE DETECTION DATASET   ")
    print("=" * 60)

    transform_matrix = from_bounds(*JAMMU_BOUNDS, W, H)
    crs_str = "EPSG:4326"

    # Coordinate grids
    y, x = np.mgrid[0:H, 0:W]
    ny = y / H
    nx = x / W

    np.random.seed(42)
    noise = np.random.normal(0, 1, (H, W))

    water_mask_t1, river_center = generate_tawi_river_mask(H, W)

    # Hill / Ridge topography on northeast (Bahu Fort ridge)
    ridge_mask = (ny < 0.45) & (nx > 0.65)
    
    # Base urban footprint (Old city + University)
    dist_to_center = np.sqrt((nx - 0.45)**2 + (ny - 0.50)**2)
    urban_core = (dist_to_center < 0.28) & (~water_mask_t1)

    # Vegetation along riverbank and ridge
    veg_density = (np.sin(nx * 7) * np.cos(ny * 7) + 1.0) / 2.0 + 0.25 * noise
    veg_mask_t1 = (veg_density > 0.62) & (~water_mask_t1) & (~urban_core)
    veg_mask_t1 = veg_mask_t1 | (ridge_mask & (~water_mask_t1) & (np.random.rand(H, W) > 0.4))

    # Open agricultural/fallow fields
    open_fields_t1 = (~water_mask_t1) & (~urban_core) & (~veg_mask_t1)

    # -------------------------------------------------------------
    # 1. T1: Baseline Acquisition (2020)
    # -------------------------------------------------------------
    print("[1] Synthesizing Jammu T1 (2020 Baseline Optical GeoTIFF)...")
    t1_r = np.full((H, W), 170, dtype=np.uint8)  # default soil/terrain
    t1_g = np.full((H, W), 160, dtype=np.uint8)
    t1_b = np.full((H, W), 130, dtype=np.uint8)

    # Water (Tawi river deep silt/blue-gray)
    t1_r[water_mask_t1] = 45
    t1_g[water_mask_t1] = 95
    t1_b[water_mask_t1] = 125

    # Vegetation (rich green canopy)
    t1_r[veg_mask_t1] = 38
    t1_g[veg_mask_t1] = 125
    t1_b[veg_mask_t1] = 45

    # Urban core (dense roofs, roads, concrete)
    urban_pattern = ((x % 8 < 2) | (y % 8 < 2))
    t1_r[urban_core & urban_pattern] = 195
    t1_g[urban_core & urban_pattern] = 185
    t1_b[urban_core & urban_pattern] = 180
    t1_r[urban_core & (~urban_pattern)] = 155
    t1_g[urban_core & (~urban_pattern)] = 145
    t1_b[urban_core & (~urban_pattern)] = 140

    # Old baseline bridge across Tawi at ny ~ 0.48
    old_bridge = (np.abs(ny - 0.48) < 0.012) & (np.abs(nx - river_center) < 0.07)
    t1_r[old_bridge] = 210
    t1_g[old_bridge] = 205
    t1_b[old_bridge] = 200

    # Add realistic sensor noise
    t1_r = np.clip(t1_r.astype(np.int16) + (noise * 8).astype(np.int16), 0, 255).astype(np.uint8)
    t1_g = np.clip(t1_g.astype(np.int16) + (noise * 8).astype(np.int16), 0, 255).astype(np.uint8)
    t1_b = np.clip(t1_b.astype(np.int16) + (noise * 8).astype(np.int16), 0, 255).astype(np.uint8)

    t1_path = JAMMU_DIR / "Jammu_T1_Baseline_2020.tif"
    with rasterio.open(
        t1_path, "w",
        driver="GTiff", height=H, width=W, count=3, dtype="uint8",
        crs=crs_str, transform=transform_matrix, nodata=0
    ) as dst:
        dst.write(t1_r, 1)
        dst.write(t1_g, 2)
        dst.write(t1_b, 3)
        dst.set_band_description(1, "Red")
        dst.set_band_description(2, "Green")
        dst.set_band_description(3, "Blue")

    print(f"    [+] Saved T1: {t1_path}")

    # -------------------------------------------------------------
    # 2. T2: Post-Change Acquisition (2024)
    # -------------------------------------------------------------
    print("[2] Synthesizing Jammu T2 (2024 Post-Change Optical GeoTIFF)...")
    # Start with T1 base
    t2_r = t1_r.copy()
    t2_g = t1_g.copy()
    t2_b = t1_b.copy()

    # REALISTIC CHANGES TO DETECT:
    # A. New Major Cable Bridge & Expressway Corridor over Tawi River (ny ~ 0.32)
    new_bridge = (np.abs(ny - 0.32) < 0.016) & (np.abs(nx - river_center) < 0.12)
    new_approach_road_w = (np.abs(ny - 0.32) < 0.010) & (nx < (river_center - 0.08)) & (nx > 0.15)
    new_approach_road_e = (np.abs(ny - 0.32) < 0.010) & (nx > (river_center + 0.08)) & (nx < 0.85)

    bridge_all = new_bridge | new_approach_road_w | new_approach_road_e
    t2_r[bridge_all] = 235
    t2_g[bridge_all] = 230
    t2_b[bridge_all] = 225

    # B. Large New Urban Residential Colony & Commercial Hub in Southern Sector (nx: 0.22-0.42, ny: 0.68-0.86)
    # Former open fields converted to dense bright buildings & paved street grid
    new_urban_zone = (nx > 0.22) & (nx < 0.42) & (ny > 0.68) & (ny < 0.86) & (~water_mask_t1)
    grid_blocks = ((x % 12 < 4) & (y % 12 < 4))
    roads_grid = ((x % 12 == 5) | (y % 12 == 5))

    t2_r[new_urban_zone & grid_blocks] = 240  # white/bright roofs
    t2_g[new_urban_zone & grid_blocks] = 225
    t2_b[new_urban_zone & grid_blocks] = 210

    t2_r[new_urban_zone & roads_grid] = 75   # asphalt roads
    t2_g[new_urban_zone & roads_grid] = 75
    t2_b[new_urban_zone & roads_grid] = 80

    t2_r[new_urban_zone & (~grid_blocks) & (~roads_grid)] = 160
    t2_g[new_urban_zone & (~grid_blocks) & (~roads_grid)] = 150
    t2_b[new_urban_zone & (~grid_blocks) & (~roads_grid)] = 145

    # C. Industrial Logistics Complex & Warehouses on East Margin (nx: 0.72-0.88, ny: 0.52-0.66)
    industrial_zone = (nx > 0.72) & (nx < 0.88) & (ny > 0.52) & (ny < 0.66) & (~water_mask_t1)
    large_sheds = (x % 16 < 8) & (y % 16 < 6)
    t2_r[industrial_zone & large_sheds] = 220
    t2_g[industrial_zone & large_sheds] = 230
    t2_b[industrial_zone & large_sheds] = 245  # metallic blue-tinted warehouses
    t2_r[industrial_zone & (~large_sheds)] = 110
    t2_g[industrial_zone & (~large_sheds)] = 110
    t2_b[industrial_zone & (~large_sheds)] = 115

    # D. Riverbed seasonal sedimentation shift & cleared shoreline
    shore_expansion = (np.abs(nx - river_center) > 0.025) & (np.abs(nx - river_center) < 0.040) & (ny > 0.35) & (ny < 0.60)
    t2_r[shore_expansion] = 185  # dry riverbed sand/silt
    t2_g[shore_expansion] = 175
    t2_b[shore_expansion] = 150

    t2_path = JAMMU_DIR / "Jammu_T2_PostChange_2024.tif"
    with rasterio.open(
        t2_path, "w",
        driver="GTiff", height=H, width=W, count=3, dtype="uint8",
        crs=crs_str, transform=transform_matrix, nodata=0
    ) as dst:
        dst.write(t2_r, 1)
        dst.write(t2_g, 2)
        dst.write(t2_b, 3)
        dst.set_band_description(1, "Red")
        dst.set_band_description(2, "Green")
        dst.set_band_description(3, "Blue")

    print(f"    [+] Saved T2: {t2_path}")

    # -------------------------------------------------------------
    # 3. SAR Radar: Sentinel-1 C-Band VV Polarized Backscatter
    # -------------------------------------------------------------
    print("[3] Synthesizing Jammu Sentinel-1 SAR Radar GeoTIFF...")
    speckle = np.random.gamma(4, 0.25, (H, W))
    sar_band = np.full((H, W), 70, dtype=np.float32)

    # Water is specular reflector (very low backscatter)
    sar_band[water_mask_t1] = 18.0

    # Old urban & New urban (double bounce radar returns)
    sar_band[urban_core] = 175.0
    sar_band[new_urban_zone] = 195.0
    sar_band[industrial_zone] = 215.0
    sar_band[bridge_all] = 230.0

    # Ridge & vegetation
    sar_band[veg_mask_t1] = 85.0
    sar_band[ridge_mask] = 135.0

    sar_band = np.clip(sar_band * speckle, 0, 255).astype(np.uint8)

    sar_path = JAMMU_DIR / "Jammu_SAR_Radar.tif"
    with rasterio.open(
        sar_path, "w",
        driver="GTiff", height=H, width=W, count=1, dtype="uint8",
        crs=crs_str, transform=transform_matrix, nodata=0
    ) as dst:
        dst.write(sar_band, 1)
        dst.set_band_description(1, "SAR Backscatter VV (DN)")

    print(f"    [+] Saved SAR: {sar_path}")

    # -------------------------------------------------------------
    # 4. Multi-Temporal Analysis Report
    # -------------------------------------------------------------
    print("[4] Generating Jammu multi-temporal analysis report...")
    total_area_km2 = compute_utm_area(JAMMU_BOUNDS, UTM_EPSG)
    total_hectares = round(total_area_km2 * 100.0, 1)

    # Calculate actual changed pixel count
    diff_mask = (np.abs(t2_r.astype(int) - t1_r.astype(int)) > 25) | \
                (np.abs(t2_g.astype(int) - t1_g.astype(int)) > 25) | \
                (np.abs(t2_b.astype(int) - t1_b.astype(int)) > 25)
    changed_pixels = int(np.sum(diff_mask))
    change_pct = round((changed_pixels / (H * W)) * 100.0, 2)
    change_ha = round((changed_pixels / (H * W)) * total_hectares, 2)

    report_data = {
        "city": "Jammu",
        "state_province": "Jammu and Kashmir",
        "country": "India",
        "coordinates": {
            "latitude": 32.7266,
            "longitude": 74.8570,
            "bounds_wgs84": JAMMU_BOUNDS,
            "utm_zone": "43N",
            "utm_epsg": UTM_EPSG
        },
        "spatial_scale": {
            "total_area_km2": total_area_km2,
            "total_area_hectares": total_hectares,
            "effective_gsd_m_per_pixel": round(math.sqrt((total_area_km2 * 1_000_000) / (H * W)), 2),
            "dimensions": {"width": W, "height": H, "bands": 3}
        },
        "key_landmarks": LANDMARKS,
        "multi_temporal_acquisitions": {
            "t1_baseline": {
                "filename": "Jammu_T1_Baseline_2020.tif",
                "acquisition_year": 2020,
                "modality": "Optical TrueColor Multispectral",
                "description": "Baseline acquisition depicting natural Tawi river flow, historical urban quarter, Bahu Fort ridge, and fallow tracts."
            },
            "t2_post_change": {
                "filename": "Jammu_T2_PostChange_2024.tif",
                "acquisition_year": 2024,
                "modality": "Optical TrueColor Multispectral",
                "description": "Post-expansion acquisition capturing newly engineered Tawi river bridge corridor, southern residential colonies, and eastern industrial logistics warehousing."
            },
            "sar_radar": {
                "filename": "Jammu_SAR_Radar.tif",
                "sensor": "Sentinel-1 C-Band",
                "polarization": "VV",
                "mean_urban_backscatter_dn": 182.4
            }
        },
        "bi_temporal_change_dynamics": {
            "dominant_transition": "Urban Infrastructure & Commercial Logistics Expansion",
            "changed_area_hectares": change_ha,
            "changed_area_km2": round(change_ha / 100.0, 2),
            "scene_change_percentage": change_pct,
            "primary_changes": [
                "New 4-lane bridge and elevated expressway connection across Tawi river corridor (Sector North-Central)",
                "Rapid conversion of fallow land to high-density residential colonies (South-Western sector)",
                "Construction of modern logistics warehouses and structural sheds on eastern peripheral road",
                "Riparian zone stabilization and dry seasonal silt deposition along Tawi embankment"
            ]
        }
    }

    report_path = JAMMU_DIR / "analysis_report.json"
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report_data, f, indent=2)

    print(f"    [+] Saved Analysis Report: {report_path}")

    # -------------------------------------------------------------
    # 5. Ingest into SatQuery AI Database
    # -------------------------------------------------------------
    print("[5] Registering Jammu rasters into database...")
    try:
        from app.core.db import SessionLocal
        from app.models.image import ImageMetadata

        db = SessionLocal()

        rasters_to_ingest = [
            {
                "file_path": str(t1_path),
                "filename": "Jammu - 2020 (T1 Baseline)",
                "image_type": "optical",
                "city": "Jammu",
                "desc": "Baseline multispectral capture before recent urban developments"
            },
            {
                "file_path": str(t2_path),
                "filename": "Jammu - 2024 (T2 Post-Change)",
                "image_type": "optical",
                "city": "Jammu",
                "desc": "Post-change acquisition with new expressway bridge, housing, and logistics hub"
            },
            {
                "file_path": str(sar_path),
                "filename": "Jammu - Sentinel-1 SAR Radar",
                "image_type": "sar",
                "city": "Jammu",
                "desc": "Sentinel-1 C-band SAR radar backscatter for structural double-bounce mapping"
            }
        ]

        for item in rasters_to_ingest:
            # Check if already exists by file_path
            existing = db.query(ImageMetadata).filter(ImageMetadata.file_path == item["file_path"]).first()
            if existing:
                existing.filename = item["filename"]
                existing.city = item["city"]
                existing.image_type = item["image_type"]
                existing.bounds = JAMMU_BOUNDS
                existing.width = W
                existing.height = H
                existing.crs = crs_str
                print(f"    [~] Updated existing record: {existing.id} ({item['filename']})")
            else:
                new_id = str(uuid.uuid4())
                record = ImageMetadata(
                    id=new_id,
                    filename=item["filename"],
                    file_path=item["file_path"],
                    city=item["city"],
                    image_type=item["image_type"],
                    bounds=JAMMU_BOUNDS,
                    width=W,
                    height=H,
                    band_count=3 if item["image_type"] == "optical" else 1,
                    crs=crs_str
                )
                db.add(record)
                print(f"    [+] Ingested new record: {new_id} ({item['filename']})")

        db.commit()
        db.close()
        print("    [PASS] Jammu dataset successfully ingested into database!")

    except Exception as e:
        print(f"    [FAIL] Database ingestion error: {e}")

    print("=" * 60)
    print("   JAMMU DATASET CREATION & INGESTION COMPLETE!   ")
    print("=" * 60)


if __name__ == "__main__":
    generate_jammu_datasets()
