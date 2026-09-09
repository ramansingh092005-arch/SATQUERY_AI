import os
import logging
from typing import Dict, Any, List
import numpy as np
import rasterio
from rasterio.features import shapes
from rasterio.warp import transform_geom
from shapely.geometry import shape, mapping
from shapely.ops import transform
import cv2

logger = logging.getLogger("satquery.vision.segmenter")


def segment_land_cover(
    raster_path: str,
    target_class: str = "all",  # "water", "vegetation", "all"
    min_polygon_area_pixels: int = 50
) -> Dict[str, Any]:
    """
    Performs semantic segmentation & feature delineation across remote sensing imagery.
    
    Computes spectral index masks (NDWI for water bodies, NDVI for vegetation),
    vectorizes mask contours directly via rasterio.features.shapes into
    WGS84 (EPSG:4326) GeoJSON polygons, and calculates ground surface areas.
    """
    with rasterio.open(raster_path) as src:
        crs = src.crs
        transform_affine = src.transform
        width = src.width
        height = src.height
        count = src.count
        res_x = abs(float(transform_affine.a))
        res_y = abs(float(transform_affine.e))
        
        # Calculate ground scale factor in meters
        is_geographic = crs.is_geographic if crs else True
        if is_geographic:
            # Bounds center latitude for cosine correction
            center_lat = (src.bounds.bottom + src.bounds.top) / 2.0
            meters_per_deg_lat = 111139.0
            meters_per_deg_lon = 111139.0 * np.cos(np.radians(center_lat))
            area_scale = meters_per_deg_lat * meters_per_deg_lon
        else:
            area_scale = 1.0  # Already in projected units (meters)

        bands = [src.read(i).astype(np.float32) for i in range(1, min(count + 1, 5))]

    def norm(b):
        p2, p98 = np.percentile(b, 2), np.percentile(b, 98)
        if p98 > p2:
            return np.clip((b - p2) / (p98 - p2), 0.0, 1.0)
        return np.zeros_like(b)

    norm_bands = [norm(b) for b in bands]

    # Water & Vegetation extraction
    # If 4 bands (RGB + NIR) present:
    # Band 1 = Blue/Red, Band 2 = Green, Band 3 = Red/NIR, Band 4 = NIR
    water_mask = np.zeros((height, width), dtype=np.uint8)
    veg_mask = np.zeros((height, width), dtype=np.uint8)

    if count >= 4:
        # Sentinel-2 style (B, G, R, NIR)
        b_green = norm_bands[1]
        b_red = norm_bands[2]
        b_nir = norm_bands[3]
        
        # NDWI = (Green - NIR) / (Green + NIR)
        denom_ndwi = b_green + b_nir + 1e-6
        ndwi = (b_green - b_nir) / denom_ndwi
        water_mask = (ndwi > 0.1).astype(np.uint8)

        # NDVI = (NIR - Red) / (NIR + Red)
        denom_ndvi = b_nir + b_red + 1e-6
        ndvi = (b_nir - b_red) / denom_ndvi
        veg_mask = (ndvi > 0.35).astype(np.uint8)
    elif count >= 3:
        # Standard RGB: Blue=0, Green=1, Red=2
        b_blue = norm_bands[0]
        b_green = norm_bands[1]
        b_red = norm_bands[2]

        # Normalized Difference Water Contrast: (Blue - Red) / (Blue + Red)
        water_score = (b_blue - b_red) / (b_blue + b_red + 1e-6)
        water_mask = ((water_score > 0.15) & (b_green < 0.6)).astype(np.uint8)

        # Visible Atmospherically Resistant Index (VARI) = (Green - Red) / (Green + Red - Blue)
        vari_denom = b_green + b_red - b_blue + 1e-6
        vari = (b_green - b_red) / vari_denom
        veg_mask = (vari > 0.2).astype(np.uint8)
    else:
        # Single band: threshold dark (water) vs light
        b0 = norm_bands[0]
        water_mask = (b0 < 0.15).astype(np.uint8)
        veg_mask = ((b0 >= 0.15) & (b0 < 0.45)).astype(np.uint8)

    # Morphological clean up
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    water_mask = cv2.morphologyEx(water_mask, cv2.MORPH_OPEN, kernel)
    veg_mask = cv2.morphologyEx(veg_mask, cv2.MORPH_OPEN, kernel)

    features = []
    classes_to_process = []
    if target_class in ["water", "all"]:
        classes_to_process.append(("water", water_mask, "#06b6d4"))
    if target_class in ["vegetation", "all"]:
        classes_to_process.append(("vegetation", veg_mask, "#10b981"))

    feat_id = 1
    total_water_area_m2 = 0.0
    total_veg_area_m2 = 0.0

    for label_name, mask_arr, color in classes_to_process:
        if not np.any(mask_arr):
            continue

        # Extract vector polygons using rasterio.features.shapes
        for geom_dict, val in shapes(mask_arr, mask=mask_arr.astype(bool), transform=transform_affine):
            if val != 1:
                continue

            poly_shape = shape(geom_dict)
            # Filter tiny noisy artifacts
            pixel_area = poly_shape.area / (res_x * res_y if res_x and res_y else 1.0)
            if pixel_area < min_polygon_area_pixels:
                continue

            # Reproject geometry to WGS84 (EPSG:4326)
            if crs and crs.to_string() != "EPSG:4326":
                try:
                    wgs_geom = transform_geom(crs.to_string(), "EPSG:4326", geom_dict)
                except Exception:
                    wgs_geom = geom_dict
            else:
                wgs_geom = geom_dict

            area_sq_m = round(float(poly_shape.area * area_scale), 2)
            area_ha = round(area_sq_m / 10000.0, 4)

            if label_name == "water":
                total_water_area_m2 += area_sq_m
            else:
                total_veg_area_m2 += area_sq_m

            features.append({
                "type": "Feature",
                "id": feat_id,
                "properties": {
                    "class_name": label_name,
                    "color": color,
                    "area_sq_m": area_sq_m,
                    "area_hectares": area_ha
                },
                "geometry": wgs_geom
            })
            feat_id += 1

    return {
        "total_polygons": len(features),
        "metrics": {
            "water_area_sq_m": round(total_water_area_m2, 2),
            "water_area_hectares": round(total_water_area_m2 / 10000.0, 4),
            "vegetation_area_sq_m": round(total_veg_area_m2, 2),
            "vegetation_area_hectares": round(total_veg_area_m2 / 10000.0, 4)
        },
        "geojson": {
            "type": "FeatureCollection",
            "features": features
        }
    }
