import os
import logging
from typing import Dict, Any, Tuple, Optional, List
import numpy as np
import rasterio
from rasterio.warp import reproject, Resampling, transform_geom
from rasterio.features import shapes
from shapely.geometry import shape, mapping
import torch
import cv2

from app.modules.change.model import get_change_model

logger = logging.getLogger("satquery.change.detector")

# In-memory lookup cache to avoid recomputing repeated bi-temporal queries
_CHANGE_CACHE: Dict[str, Dict[str, Any]] = {}

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def _normalize_band(arr: np.ndarray) -> np.ndarray:
    """Safely normalizes band values to 0.0 - 1.0 range."""
    arr = arr.astype(np.float32)
    p2, p98 = np.percentile(arr, 2), np.percentile(arr, 98)
    if p98 > p2:
        return np.clip((arr - p2) / (p98 - p2), 0.0, 1.0)
    max_val = np.max(arr)
    if max_val > 0:
        return arr / max_val
    return np.zeros_like(arr, dtype=np.float32)


def coregister_rasters(
    path_a: str,
    path_b: str
) -> Tuple[np.ndarray, np.ndarray, Dict[str, Any]]:
    """
    Sub-pixel co-registration of bi-temporal satellite rasters.
    Reprojects Image B onto the exact pixel grid, bounds, resolution, and CRS of Image A.
    Returns (img_a_rgb, img_b_rgb, spatial_meta).
    """
    with rasterio.open(path_a) as src_a:
        crs_a = src_a.crs
        transform_a = src_a.transform
        width_a = src_a.width
        height_a = src_a.height
        count_a = src_a.count

        # Read 3 channels from Image A
        if count_a >= 3:
            bands_a = [src_a.read(i) for i in [1, 2, 3]]
        elif count_a == 1:
            b1 = src_a.read(1)
            bands_a = [b1, b1, b1]
        else:
            bands_a = [src_a.read(1), src_a.read(2), src_a.read(1)]

    # Reproject Image B onto Image A's exact grid
    with rasterio.open(path_b) as src_b:
        crs_b = src_b.crs
        transform_b = src_b.transform
        count_b = src_b.count

        aligned_bands_b = []
        target_channels = min(count_b, 3)
        for i in range(1, target_channels + 1):
            src_band = src_b.read(i).astype(np.float32)
            dest_band = np.zeros((height_a, width_a), dtype=np.float32)
            reproject(
                source=src_band,
                destination=dest_band,
                src_transform=transform_b,
                src_crs=crs_b,
                dst_transform=transform_a,
                dst_crs=crs_a,
                resampling=Resampling.bilinear
            )
            aligned_bands_b.append(dest_band)

        if len(aligned_bands_b) == 1:
            aligned_bands_b = [aligned_bands_b[0], aligned_bands_b[0], aligned_bands_b[0]]
        elif len(aligned_bands_b) == 2:
            aligned_bands_b.append(aligned_bands_b[0])

    # Normalize both into 3-channel RGB arrays [H, W, 3] with values in [0.0, 1.0]
    norm_a = np.stack([_normalize_band(b) for b in bands_a], axis=-1)
    norm_b = np.stack([_normalize_band(b) for b in aligned_bands_b], axis=-1)

    # Calculate ground scale factor in meters
    is_geographic = crs_a.is_geographic if crs_a else True
    if is_geographic:
        center_lat = (src_a.bounds.bottom + src_a.bounds.top) / 2.0
        meters_per_deg_lat = 111139.0
        meters_per_deg_lon = 111139.0 * np.cos(np.radians(center_lat))
        pixel_area_sq_m = abs(float(transform_a.a)) * meters_per_deg_lon * abs(float(transform_a.e)) * meters_per_deg_lat
    else:
        pixel_area_sq_m = abs(float(transform_a.a)) * abs(float(transform_a.e))

    spatial_meta = {
        "crs": crs_a,
        "transform": transform_a,
        "width": width_a,
        "height": height_a,
        "bounds": [src_a.bounds.left, src_a.bounds.bottom, src_a.bounds.right, src_a.bounds.top],
        "pixel_area_sq_m": pixel_area_sq_m
    }

    return norm_a, norm_b, spatial_meta


def _predict_patch(
    model: torch.nn.Module,
    patch_a: np.ndarray,
    patch_b: np.ndarray,
    device: torch.device
) -> np.ndarray:
    """Runs inference on a single 256x256 patch with ImageNet normalization."""
    # Normalize with ImageNet mean and std
    norm_a = (patch_a.astype(np.float32) - IMAGENET_MEAN) / IMAGENET_STD
    norm_b = (patch_b.astype(np.float32) - IMAGENET_MEAN) / IMAGENET_STD

    t_a = torch.from_numpy(norm_a.transpose(2, 0, 1)).float().unsqueeze(0).to(device)
    t_b = torch.from_numpy(norm_b.transpose(2, 0, 1)).float().unsqueeze(0).to(device)

    with torch.no_grad():
        out = model(t_a, t_b)
        return out.squeeze().cpu().numpy()


def detect_changes(
    raster_path_a: str,
    raster_path_b: str,
    threshold: float = 0.4,
    min_area_pixels: int = 15,
    custom_weights_path: Optional[str] = None
) -> Dict[str, Any]:
    """
    Executes deep Siamese U-Net bi-temporal change detection across two acquisitions.
    
    1. Co-registers Image B onto Image A's exact pixel grid.
    2. Runs tiled / windowed inference with ImageNet normalization.
    3. Thresholds & applies morphological filtering.
    4. Vectorizes change clusters into WGS84 GeoJSON polygons with ground area metrics.
    5. Caches output keyed by pair hash.
    """
    cache_key = f"{raster_path_a}::{raster_path_b}::{threshold}::{min_area_pixels}"
    if cache_key in _CHANGE_CACHE:
        logger.info(f"Returning cached change detection result for {cache_key}")
        cached_res = dict(_CHANGE_CACHE[cache_key])
        cached_res["cached"] = True
        return cached_res

    # 1. Co-registration
    img_a, img_b, meta = coregister_rasters(raster_path_a, raster_path_b)
    h, w, _ = img_a.shape

    # 2. Setup model & device
    model = get_change_model(custom_weights_path)
    device = next(model.parameters()).device

    patch_size = 256
    prob_map = np.zeros((h, w), dtype=np.float32)
    weight_map = np.zeros((h, w), dtype=np.float32)

    # 3. Tiled / Windowed inference (handles arbitrary image sizes seamlessly)
    if h <= patch_size and w <= patch_size:
        # Resize to 256x256 if needed
        p_a = cv2.resize(img_a, (patch_size, patch_size), interpolation=cv2.INTER_LINEAR)
        p_b = cv2.resize(img_b, (patch_size, patch_size), interpolation=cv2.INTER_LINEAR)
        pred_patch = _predict_patch(model, p_a, p_b, device)
        prob_map = cv2.resize(pred_patch, (w, h), interpolation=cv2.INTER_LINEAR)
    else:
        # Sliding windows with step size
        stride = 256
        for y in range(0, h, stride):
            for x in range(0, w, stride):
                y_end = min(y + patch_size, h)
                x_end = min(x + patch_size, w)
                y_start = max(0, y_end - patch_size)
                x_start = max(0, x_end - patch_size)

                p_a = img_a[y_start:y_end, x_start:x_end]
                p_b = img_b[y_start:y_end, x_start:x_end]

                # In case edge patch is smaller than 256x256
                if p_a.shape[0] != patch_size or p_a.shape[1] != patch_size:
                    p_a = cv2.resize(p_a, (patch_size, patch_size), interpolation=cv2.INTER_LINEAR)
                    p_b = cv2.resize(p_b, (patch_size, patch_size), interpolation=cv2.INTER_LINEAR)
                    pred = _predict_patch(model, p_a, p_b, device)
                    pred = cv2.resize(pred, (x_end - x_start, y_end - y_start), interpolation=cv2.INTER_LINEAR)
                else:
                    pred = _predict_patch(model, p_a, p_b, device)

                prob_map[y_start:y_end, x_start:x_end] += pred
                weight_map[y_start:y_end, x_start:x_end] += 1.0

        weight_map[weight_map == 0] = 1.0
        prob_map /= weight_map

    # 4. Threshold & Morphological Cleanup
    threshold = float(np.clip(threshold, 0.05, 0.95))
    binary_mask = (prob_map >= threshold).astype(np.uint8)

    # Clean isolated noise
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    cleaned_mask = cv2.morphologyEx(binary_mask, cv2.MORPH_OPEN, kernel)
    cleaned_mask = cv2.morphologyEx(cleaned_mask, cv2.MORPH_CLOSE, kernel)

    # 5. Vectorize binary change mask into WGS84 GeoJSON
    transform_affine = meta["transform"]
    crs = meta["crs"]
    pixel_area_sq_m = meta["pixel_area_sq_m"]

    features: List[Dict[str, Any]] = []
    total_change_pixels = 0

    for geom, val in shapes(cleaned_mask, mask=(cleaned_mask == 1), transform=transform_affine):
        poly = shape(geom)
        if poly.is_empty or not poly.is_valid:
            poly = poly.buffer(0)
        if poly.is_empty:
            continue

        pixel_count = float(poly.area / (abs(transform_affine.a) * abs(transform_affine.e) + 1e-9))
        if pixel_count < min_area_pixels:
            continue

        total_change_pixels += int(pixel_count)
        area_sq_m = float(pixel_count * pixel_area_sq_m)
        area_hectares = float(area_sq_m / 10000.0)

        # Reproject geometry to WGS84 if needed
        if crs and crs.to_string() != "EPSG:4326":
            try:
                geom_wgs84 = transform_geom(crs.to_string(), "EPSG:4326", mapping(poly))
            except Exception:
                geom_wgs84 = mapping(poly)
        else:
            geom_wgs84 = mapping(poly)

        features.append({
            "type": "Feature",
            "geometry": geom_wgs84,
            "properties": {
                "feature_type": "change_detected",
                "area_sq_m": round(area_sq_m, 2),
                "area_hectares": round(area_hectares, 4),
                "pixel_count": int(pixel_count),
                "confidence": round(float(np.mean(prob_map[cleaned_mask == 1])) if np.any(cleaned_mask == 1) else threshold, 3),
                "color": "#ef4444"
            }
        })

    # Sort largest change clusters first
    features.sort(key=lambda x: x["properties"]["area_sq_m"], reverse=True)

    total_image_pixels = h * w
    total_changed_sq_m = float(total_change_pixels * pixel_area_sq_m)
    total_changed_hectares = float(total_changed_sq_m / 10000.0)
    change_percentage = float((total_change_pixels / total_image_pixels) * 100.0)

    result = {
        "status": "success",
        "change_detected": len(features) > 0,
        "total_features": len(features),
        "change_area_sq_m": round(total_changed_sq_m, 2),
        "change_area_hectares": round(total_changed_hectares, 4),
        "change_percentage": round(change_percentage, 2),
        "threshold_used": threshold,
        "min_area_pixels": min_area_pixels,
        "geojson": {
            "type": "FeatureCollection",
            "features": features
        },
        "spatial_metadata": {
            "width": w,
            "height": h,
            "crs": crs.to_string() if crs else "EPSG:4326",
            "bounds": meta["bounds"]
        },
        "cached": False
    }

    _CHANGE_CACHE[cache_key] = result
    return result
