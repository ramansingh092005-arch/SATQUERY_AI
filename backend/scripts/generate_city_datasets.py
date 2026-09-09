"""
SatQuery AI - Global Multi-City Satellite Dataset Generator
Generates realistic georeferenced GeoTIFFs (Optical TrueColor, Sentinel-1 SAR, NDVI Analysis)
and quantitative analysis reports for major world cities:
- Tokyo (Japan)
- Dubai (UAE)
- New York (USA)
- Paris (France)
- Cairo (Egypt)
- Sydney (Australia)
- Mumbai (India)
- Delhi (India)
"""

import os
import json
import math
import numpy as np
import rasterio
from rasterio.transform import from_bounds
from pyproj import Transformer
from shapely.geometry import box
from shapely.ops import transform
from pathlib import Path

# Base data directory
DATA_DIR = Path(__file__).resolve().parents[2] / "data"

CITIES_CONFIG = {
    "Tokyo": {
        "country": "Japan",
        "bounds": [139.6500, 35.6200, 139.8500, 35.7600],
        "utm_epsg": 32654,
        "landmarks": [
            {"name": "Tokyo Bay / Odaiba Port", "lat": 35.6300, "lng": 139.7800},
            {"name": "Sumida River Corridor", "lat": 35.7100, "lng": 139.8000},
            {"name": "Shinjuku Skyscraper District", "lat": 35.6900, "lng": 139.7000},
            {"name": "Imperial Palace Gardens", "lat": 35.6850, "lng": 139.7520}
        ],
        "water_pattern": "tokyo_bay",
        "desert": False,
        "urban_density": 0.68,
        "vegetation_ratio": 0.14
    },
    "Dubai": {
        "country": "United Arab Emirates",
        "bounds": [55.1500, 25.0500, 55.3500, 25.2500],
        "utm_epsg": 32640,
        "landmarks": [
            {"name": "Palm Jumeirah", "lat": 25.1120, "lng": 55.1390},
            {"name": "Burj Khalifa / Downtown Dubai", "lat": 25.1972, "lng": 55.2744},
            {"name": "Dubai Creek Historic Port", "lat": 25.2600, "lng": 55.3100},
            {"name": "Jebel Ali Industrial Zone", "lat": 25.0000, "lng": 55.1000}
        ],
        "water_pattern": "dubai_coast",
        "desert": True,
        "urban_density": 0.42,
        "vegetation_ratio": 0.05
    },
    "New_York": {
        "country": "United States",
        "bounds": [-74.0500, 40.6800, -73.9000, 40.8200],
        "utm_epsg": 32618,
        "landmarks": [
            {"name": "Manhattan Peninsula", "lat": 40.7500, "lng": -73.9800},
            {"name": "Central Park", "lat": 40.7829, "lng": -73.9654},
            {"name": "Hudson River Shipping Channel", "lat": 40.7400, "lng": -74.0200},
            {"name": "Brooklyn Waterfront & Bridge", "lat": 40.7061, "lng": -73.9969}
        ],
        "water_pattern": "manhattan",
        "desert": False,
        "urban_density": 0.62,
        "vegetation_ratio": 0.12
    },
    "Paris": {
        "country": "France",
        "bounds": [2.2500, 48.8000, 2.4500, 48.9200],
        "utm_epsg": 32631,
        "landmarks": [
            {"name": "Seine River Meander", "lat": 48.8566, "lng": 2.3300},
            {"name": "Eiffel Tower / Champ de Mars", "lat": 48.8584, "lng": 2.2945},
            {"name": "Bois de Boulogne Forest", "lat": 48.8624, "lng": 2.2492},
            {"name": "La Défense Business Highrises", "lat": 48.8920, "lng": 2.2380}
        ],
        "water_pattern": "seine_river",
        "desert": False,
        "urban_density": 0.58,
        "vegetation_ratio": 0.22
    },
    "Cairo": {
        "country": "Egypt",
        "bounds": [31.1800, 29.9500, 31.3500, 30.1200],
        "utm_epsg": 32636,
        "landmarks": [
            {"name": "River Nile Delta Axis", "lat": 30.0444, "lng": 31.2357},
            {"name": "Giza Plateau & Monuments", "lat": 29.9792, "lng": 31.1342},
            {"name": "New Cairo Urban Expansion", "lat": 30.0300, "lng": 31.4700},
            {"name": "Old Cairo Historic District", "lat": 30.0060, "lng": 31.2300}
        ],
        "water_pattern": "nile_river",
        "desert": True,
        "urban_density": 0.45,
        "vegetation_ratio": 0.18
    },
    "Sydney": {
        "country": "Australia",
        "bounds": [151.1500, -33.9200, 151.2800, -33.8200],
        "utm_epsg": 32756,
        "landmarks": [
            {"name": "Sydney Harbour & Opera House", "lat": -33.8568, "lng": 151.2153},
            {"name": "Sydney Harbour Bridge", "lat": -33.8523, "lng": 151.2108},
            {"name": "Royal Botanic Garden", "lat": -33.8642, "lng": 151.2166},
            {"name": "Port Jackson Estuary", "lat": -33.8400, "lng": 151.2400}
        ],
        "water_pattern": "sydney_harbour",
        "desert": False,
        "urban_density": 0.48,
        "vegetation_ratio": 0.24
    },
    "Mumbai": {
        "country": "India",
        "bounds": [72.8000, 18.9000, 72.9800, 19.1500],
        "utm_epsg": 32643,
        "landmarks": [
            {"name": "Marine Drive & Nariman Point", "lat": 18.9300, "lng": 72.8200},
            {"name": "Gateway of India & Mumbai Port", "lat": 18.9220, "lng": 72.8347},
            {"name": "Bandra-Worli Sea Link", "lat": 19.0300, "lng": 72.8150},
            {"name": "Sanjay Gandhi National Park Margin", "lat": 19.2200, "lng": 72.9100}
        ],
        "water_pattern": "mumbai_coast",
        "desert": False,
        "urban_density": 0.64,
        "vegetation_ratio": 0.15
    },
    "Delhi": {
        "country": "India",
        "bounds": [77.1000, 28.5200, 77.3200, 28.7200],
        "utm_epsg": 32643,
        "landmarks": [
            {"name": "Yamuna River Corridor", "lat": 28.6500, "lng": 77.2600},
            {"name": "India Gate & Central Vista", "lat": 28.6129, "lng": 77.2295},
            {"name": "Connaught Place Commercial Ring", "lat": 28.6328, "lng": 77.2197},
            {"name": "Central Ridge Reserve Forest", "lat": 28.6000, "lng": 77.1700}
        ],
        "water_pattern": "yamuna_river",
        "desert": False,
        "urban_density": 0.66,
        "vegetation_ratio": 0.20
    }
}


def compute_utm_area(bounds, utm_epsg):
    """Compute precise metric area in km² using equal-area UTM projection."""
    west, south, east, north = bounds
    wgs84_box = box(west, south, east, north)
    transformer = Transformer.from_crs("EPSG:4326", f"EPSG:{utm_epsg}", always_xy=True)
    utm_box = transform(transformer.transform, wgs84_box)
    area_sq_km = utm_box.area / 1_000_000.0
    return round(area_sq_km, 2)


def generate_water_mask(pattern, h, w):
    """Generate realistic 2D binary water mask based on city layout."""
    y, x = np.mgrid[0:h, 0:w]
    ny = y / h
    nx = x / w
    mask = np.zeros((h, w), dtype=bool)

    if pattern == "tokyo_bay":
        # Bay in south-east corner, river winding to top
        bay = (ny > 0.45) & (nx > (0.4 + 0.3 * (1 - ny)))
        river = np.abs(nx - (0.55 + 0.12 * np.sin(ny * 7))) < 0.03
        mask = bay | river

    elif pattern == "dubai_coast":
        # Persian Gulf along NW diagonal, creek inlet
        gulf = nx < (0.35 + 0.15 * ny)
        creek = (ny > 0.25) & (ny < 0.35) & (nx < 0.65)
        # Palm Jumeirah shape off coast
        palm_center = (ny > 0.55) & (ny < 0.75) & (nx > 0.25) & (nx < 0.48)
        mask = gulf | creek
        mask[palm_center] = False  # Land reclaimed

    elif pattern == "manhattan":
        # Hudson river on west, East river on east, joining at south
        hudson = (nx > 0.18) & (nx < 0.32)
        east_river = (nx > 0.62) & (nx < 0.75) & (ny > 0.15)
        upper_bay = (ny > 0.82) & (nx > 0.25) & (nx < 0.75)
        mask = hudson | east_river | upper_bay

    elif pattern == "seine_river":
        # Winding river through center
        river_center = 0.5 + 0.25 * np.sin(nx * 4.5 + 0.5)
        mask = np.abs(ny - river_center) < 0.04

    elif pattern == "nile_river":
        # Nile running north-south with slight meandering
        nile_center = 0.48 + 0.08 * np.sin(ny * 5.0)
        mask = np.abs(nx - nile_center) < 0.035

    elif pattern == "sydney_harbour":
        # Branching harbour from east inwards
        harbour = (nx > 0.35) & (np.abs(ny - (0.45 + 0.15 * np.sin(nx * 8))) < 0.07)
        ocean = nx > 0.88
        mask = harbour | ocean

    elif pattern == "mumbai_coast":
        # Arabian sea west, harbour east, peninsula in center
        arabian_sea = nx < 0.38
        harbour = (nx > 0.68) & (ny > 0.45)
        mask = arabian_sea | harbour

    elif pattern == "yamuna_river":
        # Yamuna flowing north to south in eastern sector
        yamuna_center = 0.70 + 0.06 * np.sin(ny * 4.2)
        mask = np.abs(nx - yamuna_center) < 0.03

    return mask


def generate_city_rasters(city_name, cfg):
    """Generate Optical, SAR, NDVI GeoTIFFs and JSON report for a city."""
    city_dir = DATA_DIR / city_name
    os.makedirs(city_dir, exist_ok=True)

    h, w = 512, 512
    bounds = cfg["bounds"]
    west, south, east, north = bounds
    transform_matrix = from_bounds(west, south, east, north, w, h)
    crs_str = "EPSG:4326"

    # Base masks
    water_mask = generate_water_mask(cfg["water_pattern"], h, w)
    
    # Vegetation mask
    y, x = np.mgrid[0:h, 0:w]
    ny = y / h
    nx = x / w
    np.random.seed(abs(hash(city_name)) % (2**31))
    noise = np.random.normal(0, 1, (h, w))
    
    veg_ratio = cfg["vegetation_ratio"]
    # Clustered vegetation
    veg_density = (np.sin(nx * 6) * np.cos(ny * 6) + 1.0) / 2.0 + 0.3 * noise
    veg_mask = (veg_density > (1.0 - veg_ratio * 1.5)) & (~water_mask)

    # Desert / Bare soil mask
    if cfg["desert"]:
        desert_mask = (~water_mask) & (~veg_mask)
        # 40% of land is active urban, remainder is desert
        urban_mask = desert_mask & (noise > 0.2)
        desert_mask = desert_mask & (~urban_mask)
    else:
        desert_mask = np.zeros((h, w), dtype=bool)
        urban_mask = (~water_mask) & (~veg_mask)

    # Calculate actual percentages
    total_pixels = h * w
    water_pct = round(float(np.sum(water_mask) / total_pixels * 100), 1)
    veg_pct = round(float(np.sum(veg_mask) / total_pixels * 100), 1)
    urban_pct = round(float(np.sum(urban_mask) / total_pixels * 100), 1)
    bare_pct = round(float(np.sum(desert_mask) / total_pixels * 100), 1)

    # 1. OPTICAL TRUECOLOR (4 bands: R, G, B, NIR)
    r = np.zeros((h, w), dtype=np.uint8)
    g = np.zeros((h, w), dtype=np.uint8)
    b = np.zeros((h, w), dtype=np.uint8)
    nir = np.zeros((h, w), dtype=np.uint8)

    # Urban fill
    r[urban_mask] = np.clip(135 + noise[urban_mask] * 20, 90, 185).astype(np.uint8)
    g[urban_mask] = np.clip(140 + noise[urban_mask] * 20, 95, 190).astype(np.uint8)
    b[urban_mask] = np.clip(150 + noise[urban_mask] * 20, 100, 200).astype(np.uint8)
    nir[urban_mask] = np.clip(155 + noise[urban_mask] * 15, 110, 210).astype(np.uint8)

    # Vegetation fill
    r[veg_mask] = np.clip(45 + noise[veg_mask] * 12, 20, 75).astype(np.uint8)
    g[veg_mask] = np.clip(135 + noise[veg_mask] * 18, 90, 180).astype(np.uint8)
    b[veg_mask] = np.clip(40 + noise[veg_mask] * 10, 15, 70).astype(np.uint8)
    nir[veg_mask] = np.clip(220 + noise[veg_mask] * 20, 180, 255).astype(np.uint8)

    # Water fill
    r[water_mask] = np.clip(18 + noise[water_mask] * 5, 10, 35).astype(np.uint8)
    g[water_mask] = np.clip(55 + noise[water_mask] * 8, 35, 80).astype(np.uint8)
    b[water_mask] = np.clip(85 + noise[water_mask] * 12, 60, 120).astype(np.uint8)
    nir[water_mask] = np.clip(15 + noise[water_mask] * 5, 8, 30).astype(np.uint8)

    # Desert fill
    if cfg["desert"]:
        r[desert_mask] = np.clip(215 + noise[desert_mask] * 15, 180, 245).astype(np.uint8)
        g[desert_mask] = np.clip(180 + noise[desert_mask] * 15, 150, 215).astype(np.uint8)
        b[desert_mask] = np.clip(135 + noise[desert_mask] * 12, 110, 165).astype(np.uint8)
        nir[desert_mask] = np.clip(140 + noise[desert_mask] * 15, 115, 175).astype(np.uint8)

    optical_path = city_dir / f"{city_name.lower()}_optical_truecolor.tif"
    with rasterio.open(
        optical_path,
        "w",
        driver="GTiff",
        height=h,
        width=w,
        count=4,
        dtype=np.uint8,
        crs=crs_str,
        transform=transform_matrix,
        compress="lzw"
    ) as dst:
        dst.write(r, 1)
        dst.write(g, 2)
        dst.write(b, 3)
        dst.write(nir, 4)

    # 2. SENTINEL-1 SAR (1 band: uint8 normalized backscatter)
    sar = np.zeros((h, w), dtype=np.uint8)
    # Water: Specular forward scattering = dark
    sar[water_mask] = np.clip(24 + noise[water_mask] * 6, 10, 45).astype(np.uint8)
    # Vegetation: Volume scattering = medium
    sar[veg_mask] = np.clip(75 + noise[veg_mask] * 15, 45, 110).astype(np.uint8)
    # Desert: Low roughness = low-medium
    if cfg["desert"]:
        sar[desert_mask] = np.clip(55 + noise[desert_mask] * 12, 35, 80).astype(np.uint8)
    # Urban: Double bounce on buildings = bright
    sar_urban = 150 + noise[urban_mask] * 35
    # High-rise clusters double bounce peak
    skyscraper_spikes = (noise[urban_mask] > 1.2)
    sar_urban[skyscraper_spikes] = np.clip(sar_urban[skyscraper_spikes] + 60, 210, 255)
    sar[urban_mask] = np.clip(sar_urban, 100, 255).astype(np.uint8)

    sar_path = city_dir / f"{city_name.lower()}_sentinel1_sar.tif"
    with rasterio.open(
        sar_path,
        "w",
        driver="GTiff",
        height=h,
        width=w,
        count=1,
        dtype=np.uint8,
        crs=crs_str,
        transform=transform_matrix,
        compress="lzw"
    ) as dst:
        dst.write(sar, 1)

    # 3. NDVI VEGETATION ANALYSIS (1 band: uint8 normalized 0-255)
    nir_f = nir.astype(np.float32)
    red_f = r.astype(np.float32)
    denom = nir_f + red_f
    denom[denom == 0] = 1.0
    ndvi_raw = (nir_f - red_f) / denom  # -1.0 to 1.0
    # Map -0.2..0.8 to 0..255 for standard 8-bit visualization
    ndvi_uint8 = np.clip(((ndvi_raw + 0.2) / 1.0) * 255, 0, 255).astype(np.uint8)

    ndvi_path = city_dir / f"{city_name.lower()}_ndvi_analysis.tif"
    with rasterio.open(
        ndvi_path,
        "w",
        driver="GTiff",
        height=h,
        width=w,
        count=1,
        dtype=np.uint8,
        crs=crs_str,
        transform=transform_matrix,
        compress="lzw"
    ) as dst:
        dst.write(ndvi_uint8, 1)

    # 4. QUANTITATIVE ANALYSIS REPORT
    area_sq_km = compute_utm_area(bounds, cfg["utm_epsg"])
    mean_sar_urban = round(float(np.mean(sar[urban_mask])), 1)
    mean_sar_water = round(float(np.mean(sar[water_mask])), 1)
    mean_ndvi_veg = round(float(np.mean(ndvi_raw[veg_mask])), 3)

    report = {
        "city": city_name.replace("_", " "),
        "country": cfg["country"],
        "bounds_wgs84": bounds,
        "utm_projection": f"EPSG:{cfg['utm_epsg']}",
        "spatial_resolution": f"~{round((east - west) * 111320 / w, 1)} meters/pixel",
        "scene_area_km2": area_sq_km,
        "landcover_breakdown": {
            "urban_buildup_percent": urban_pct,
            "water_bodies_percent": water_pct,
            "vegetation_canopy_percent": veg_pct,
            "bare_soil_desert_percent": bare_pct
        },
        "radar_telemetry": {
            "sensor": "Sentinel-1 C-band SAR (VV Polarized)",
            "mean_urban_intensity_dn": mean_sar_urban,
            "mean_water_intensity_dn": mean_sar_water,
            "double_bounce_contrast_ratio": round(mean_sar_urban / max(mean_sar_water, 1.0), 2),
            "structural_density_rating": "Very High" if urban_pct > 55 else ("High" if urban_pct > 35 else "Moderate")
        },
        "vegetation_telemetry": {
            "mean_canopy_ndvi": mean_ndvi_veg,
            "canopy_vitality_index": "Robust photosynthetic health" if mean_ndvi_veg > 0.55 else "Moderate"
        },
        "key_landmarks": cfg["landmarks"],
        "ai_analytical_summary": (
            f"Geospatial analysis of {city_name.replace('_', ' ')} reveals a total surveyed area of {area_sq_km} km². "
            f"Urban build-up represents {urban_pct}% of the landscape with strong SAR double-bounce backscatter (mean DN: {mean_sar_urban}). "
            f"Water bodies cover {water_pct}%, while green vegetation canopy accounts for {veg_pct}% with healthy mean NDVI of {mean_ndvi_veg}. "
            f"{'Arid desert conditions surround the urban core.' if cfg['desert'] else 'High-density transportation and river infrastructure prominent.'}"
        )
    }

    report_path = city_dir / "analysis_report.json"
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print(f"[OK] Generated {city_name}:")
    print(f"     - Optical: {optical_path.name} (4 bands, {w}x{h})")
    print(f"     - SAR:     {sar_path.name} (1 band, {w}x{h})")
    print(f"     - NDVI:    {ndvi_path.name} (1 band, {w}x{h})")
    print(f"     - Report:  {report_path.name} ({area_sq_km} km², {urban_pct}% urban, {water_pct}% water)")


def main():
    print(f"Generating multi-modal satellite datasets in {DATA_DIR} ...")
    for city_name, cfg in CITIES_CONFIG.items():
        generate_city_rasters(city_name, cfg)
    print("\nAll 8 city datasets generated successfully!")


if __name__ == "__main__":
    main()
