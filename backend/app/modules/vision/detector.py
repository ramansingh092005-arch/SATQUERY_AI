import os
import math
import logging
from typing import List, Dict, Any, Optional
import numpy as np
import rasterio
from rasterio.warp import transform as warp_transform
from ultralytics import YOLO
import cv2

logger = logging.getLogger("satquery.vision.detector")

# Global detector instance cached in memory
_OBB_MODEL: Optional[YOLO] = None

# Real-world metric size constraints (in meters) for DOTA aerial detection classes
PHYSICAL_BOUNDS_METERS: Dict[str, Dict[str, float]] = {
    "plane": {"min_len": 5.0, "max_len": 90.0, "max_width": 95.0},         # A380/An-225 max length ~85m, wingspan ~90m
    "ship": {"min_len": 8.0, "max_len": 450.0, "max_width": 65.0},        # Max ship in history 458m, max beam 65m
    "storage tank": {"min_len": 5.0, "max_len": 120.0, "max_width": 120.0},
    "baseball diamond": {"min_len": 20.0, "max_len": 150.0, "max_width": 150.0},
    "tennis court": {"min_len": 18.0, "max_len": 40.0, "max_width": 25.0},
    "basketball court": {"min_len": 18.0, "max_len": 45.0, "max_width": 30.0},
    "ground track field": {"min_len": 80.0, "max_len": 400.0, "max_width": 250.0},
    "harbor": {"min_len": 30.0, "max_len": 2500.0, "max_width": 1500.0},
    "bridge": {"min_len": 15.0, "max_len": 5000.0, "max_width": 100.0},
    "large vehicle": {"min_len": 4.0, "max_len": 35.0, "max_width": 5.0}, # Busses, articulated semi-trailers
    "small vehicle": {"min_len": 1.5, "max_len": 8.0, "max_width": 3.0},   # Passenger cars, vans
    "helicopter": {"min_len": 4.0, "max_len": 40.0, "max_width": 35.0},
    "roundabout": {"min_len": 15.0, "max_len": 250.0, "max_width": 250.0},
    "soccer ball field": {"min_len": 80.0, "max_len": 140.0, "max_width": 100.0},
    "swimming pool": {"min_len": 8.0, "max_len": 120.0, "max_width": 60.0},
}


def get_obb_model(model_name: str = "yolov8n-obb.pt") -> YOLO:
    """Load or retrieve cached YOLOv8-OBB model, searching local directories first."""
    global _OBB_MODEL
    if _OBB_MODEL is None:
        this_dir = os.path.dirname(os.path.abspath(__file__))
        candidates = [
            model_name,
            os.path.join(this_dir, "..", "..", "..", model_name),
            os.path.join(this_dir, "..", "..", "..", "model", "weights", model_name),
            os.path.join(this_dir, "..", "..", "..", "..", "backend", model_name),
            os.path.join(this_dir, "..", "..", "..", "..", "model", "weights", model_name),
        ]
        resolved = model_name
        for c in candidates:
            if os.path.exists(c):
                resolved = os.path.abspath(c)
                break
        logger.info(f"Loading YOLOv8-OBB model from: {resolved}...")
        _OBB_MODEL = YOLO(resolved)
    return _OBB_MODEL


def _calculate_gsd_meters(src) -> tuple[float, float]:
    """Calculates ground sample distance (meters per pixel) for x and y axes."""
    res_x = abs(src.transform[0])
    res_y = abs(src.transform[4])
    crs = src.crs

    # If projected with meter units (UTM, Web Mercator EPSG:3857, etc.)
    if crs and (crs.is_projected or "metre" in str(crs.linear_units).lower() or "meter" in str(crs.linear_units).lower()):
        return res_x, res_y

    # If geographic degrees (EPSG:4326)
    center_lat = (src.bounds.top + src.bounds.bottom) / 2.0
    lat_rad = math.radians(center_lat)
    m_per_deg_lat = 111320.0
    m_per_deg_lon = 111320.0 * max(0.01, math.cos(lat_rad))
    return res_x * m_per_deg_lon, res_y * m_per_deg_lat


def _check_water_environment(
    r_arr: np.ndarray,
    g_arr: np.ndarray,
    b_arr: np.ndarray,
    nir_arr: Optional[np.ndarray],
    xs: List[float],
    ys: List[float]
) -> bool:
    """Verifies whether the neighborhood of a detection exhibits water spectral characteristics."""
    h, w = r_arr.shape
    min_x, max_x = max(0, int(math.floor(min(xs)))), min(w, int(math.ceil(max(xs))))
    min_y, max_y = max(0, int(math.floor(min(ys)))), min(h, int(math.ceil(max(ys))))
    if max_x <= min_x or max_y <= min_y:
        return False

    # Expand bounding box slightly by 25% to sample surrounding surface water
    pad_x = max(2, int((max_x - min_x) * 0.25))
    pad_y = max(2, int((max_y - min_y) * 0.25))
    s_min_x = max(0, min_x - pad_x)
    s_max_x = min(w, max_x + pad_x)
    s_min_y = max(0, min_y - pad_y)
    s_max_y = min(h, max_y + pad_y)

    if nir_arr is not None:
        g_patch = g_arr[s_min_y:s_max_y, s_min_x:s_max_x].astype(np.float32)
        nir_patch = nir_arr[s_min_y:s_max_y, s_min_x:s_max_x].astype(np.float32)
        ndwi = (g_patch - nir_patch) / (g_patch + nir_patch + 1e-6)
        return float(np.mean(ndwi > 0.0)) >= 0.15
    else:
        # RGB optical approximation
        r_patch = r_arr[s_min_y:s_max_y, s_min_x:s_max_x].astype(np.float32)
        g_patch = g_arr[s_min_y:s_max_y, s_min_x:s_max_x].astype(np.float32)
        b_patch = b_arr[s_min_y:s_max_y, s_min_x:s_max_x].astype(np.float32)

        mean_r = float(np.mean(r_patch))
        mean_g = float(np.mean(g_patch))
        mean_b = float(np.mean(b_patch))

        # Nodata or image collar border padding (very dark / near zero)
        if mean_r < 25.0 and mean_g < 25.0 and mean_b < 25.0:
            return False
        # Dry land, soil, concrete, asphalt, or building rooftops (red dominant or high brightness)
        if mean_r > 75.0 and (mean_r >= mean_b or mean_r >= mean_g):
            return False
        # Grayscale / panchromatic single-band replication has no true water color contrast
        if abs(mean_r - mean_g) < 2.0 and abs(mean_g - mean_b) < 2.0:
            return False
        return True


def detect_oriented_objects(
    raster_path: str,
    conf_threshold: float = 0.25,
    iou_threshold: float = 0.45,
    imgsz: int = 1024,
    filter_physical_size: bool = True,
    filter_water_context: bool = True,
    target_classes: Optional[List[str]] = None
) -> Dict[str, Any]:
    """
    Runs YOLOv8-OBB oriented object detection on a remote sensing GeoTIFF.
    
    Transforms detection pixel coordinates (4 corners per oriented box)
    into real-world WGS84 GeoJSON polygons using the raster's affine transform.
    
    Includes:
    - Real-world metric size validation (Length & Width in meters)
    - Environmental land-water context verification for maritime targets
    - Ground Sample Distance (GSD) sensor feasibility filtering
    - Target class filtering
    """
    with rasterio.open(raster_path) as src:
        crs = src.crs
        src_transform = src.transform
        width = src.width
        height = src.height
        count = src.count

        # Read channels for detection & environmental validation
        if count >= 4:
            r = src.read(1)
            g = src.read(2)
            b = src.read(3)
            nir = src.read(4)
        elif count >= 3:
            r = src.read(1)
            g = src.read(2)
            b = src.read(3)
            nir = None
        else:
            r = g = b = src.read(1)
            nir = None

        gsd_x, gsd_y = _calculate_gsd_meters(src)
        gsd_avg = (gsd_x + gsd_y) / 2.0

    # Normalize image to uint8 BGR for YOLO inference
    def to_uint8(arr):
        arr = arr.astype(np.float32)
        p2, p98 = np.percentile(arr, 2), np.percentile(arr, 98)
        if p98 > p2:
            arr = np.clip((arr - p2) / (p98 - p2), 0, 1) * 255.0
        return arr.astype(np.uint8)

    r_img = to_uint8(r)
    g_img = to_uint8(g)
    b_img = to_uint8(b)
    bgr_img = cv2.merge([b_img, g_img, r_img])

    model = get_obb_model()
    results = model.predict(
        source=bgr_img,
        conf=conf_threshold,
        iou=iou_threshold,
        imgsz=imgsz,
        verbose=False
    )

    detected_features = []
    summary_counts: Dict[str, int] = {}
    suppressed_counts: Dict[str, int] = {}

    if results and len(results) > 0:
        res = results[0]
        obb = getattr(res, "obb", None)

        if obb is not None and len(obb) > 0:
            corners_list = obb.xyxyxyxy.cpu().numpy()
            confs = obb.conf.cpu().numpy()
            classes = obb.cls.cpu().numpy().astype(int)
            names = res.names

            for idx, (corners, conf, cls_id) in enumerate(zip(corners_list, confs, classes)):
                cls_name = names.get(cls_id, f"class_{cls_id}")

                # 1. Target Class Filter
                if target_classes:
                    target_lower = [tc.lower().strip() for tc in target_classes]
                    if not any(tc in cls_name.lower() or cls_name.lower() in tc for tc in target_lower):
                        continue

                # 2. Compute Physical Dimensions in Real-World Meters
                p0, p1, p2, p3 = corners[0], corners[1], corners[2], corners[3]
                edge1_m = math.hypot((p1[0] - p0[0]) * gsd_x, (p1[1] - p0[1]) * gsd_y)
                edge2_m = math.hypot((p2[0] - p1[0]) * gsd_x, (p2[1] - p1[1]) * gsd_y)
                length_m = max(edge1_m, edge2_m)
                width_m = min(edge1_m, edge2_m)

                # 3. Physical Size Constraints Guard
                if filter_physical_size and cls_name in PHYSICAL_BOUNDS_METERS:
                    bounds = PHYSICAL_BOUNDS_METERS[cls_name]
                    # Exceeds maximum physical length
                    if length_m > bounds["max_len"]:
                        logger.info(f"Filtered {cls_name}: Length {length_m:.1f}m exceeds physical max {bounds['max_len']}m")
                        suppressed_counts[cls_name] = suppressed_counts.get(cls_name, 0) + 1
                        continue
                    # Exceeds maximum physical width (e.g. ship beam cannot be 200m)
                    if width_m > bounds["max_width"]:
                        logger.info(f"Filtered {cls_name}: Width {width_m:.1f}m exceeds physical max {bounds['max_width']}m")
                        suppressed_counts[cls_name] = suppressed_counts.get(cls_name, 0) + 1
                        continue
                    # Sensor resolution feasibility: Cannot detect cars/small vehicles when pixel size > 5m
                    if gsd_avg > 5.0 and cls_name in ["small vehicle", "large vehicle"]:
                        logger.info(f"Filtered {cls_name}: Sensor GSD ({gsd_avg:.1f}m) too coarse to resolve ground vehicles")
                        suppressed_counts[cls_name] = suppressed_counts.get(cls_name, 0) + 1
                        continue
                    # Below minimum physical size (only if sensor GSD is fine enough to resolve it)
                    if gsd_avg * 2.0 <= bounds["min_len"] and length_m < bounds["min_len"]:
                        logger.info(f"Filtered {cls_name}: Length {length_m:.1f}m smaller than physical minimum {bounds['min_len']}m")
                        suppressed_counts[cls_name] = suppressed_counts.get(cls_name, 0) + 1
                        continue

                # 4. Environmental Land-Water Context Check
                pixel_xs = [float(p[0]) for p in corners]
                pixel_ys = [float(p[1]) for p in corners]

                if filter_water_context and cls_name in ["ship", "harbor"]:
                    is_water = _check_water_environment(r, g, b, nir, pixel_xs, pixel_ys)
                    if not is_water:
                        logger.info(f"Filtered maritime '{cls_name}' at landlocked position")
                        suppressed_counts[cls_name] = suppressed_counts.get(cls_name, 0) + 1
                        continue

                # Valid detection accepted
                summary_counts[cls_name] = summary_counts.get(cls_name, 0) + 1

                # Affine transform: pixel -> spatial coordinates in native CRS
                map_xs, map_ys = rasterio.transform.xy(src_transform, pixel_ys, pixel_xs)

                # Reproject native CRS -> WGS84 (EPSG:4326) [Longitude, Latitude]
                if crs and crs.to_string() != "EPSG:4326":
                    try:
                        wgs_lons, wgs_lats = warp_transform(crs, "EPSG:4326", map_xs, map_ys)
                    except Exception as e:
                        logger.warning(f"Error reprojecting coordinates: {e}")
                        wgs_lons, wgs_lats = map_xs, map_ys
                else:
                    wgs_lons, wgs_lats = map_xs, map_ys

                # Form closed polygon coordinates for GeoJSON: [[lon, lat], ...]
                geo_coords = [[float(lon), float(lat)] for lon, lat in zip(wgs_lons, wgs_lats)]
                geo_coords.append(geo_coords[0])

                center_lon = float(np.mean(wgs_lons))
                center_lat = float(np.mean(wgs_lats))

                feature = {
                    "type": "Feature",
                    "id": len(detected_features) + 1,
                    "properties": {
                        "class_id": int(cls_id),
                        "class_name": cls_name,
                        "confidence": round(float(conf), 4),
                        "center": [center_lon, center_lat],
                        "pixel_corners": corners.tolist(),
                        "length_m": round(length_m, 1),
                        "width_m": round(width_m, 1),
                        "gsd_m": round(gsd_avg, 2)
                    },
                    "geometry": {
                        "type": "Polygon",
                        "coordinates": [geo_coords]
                    }
                }
                detected_features.append(feature)

    geojson_result = {
        "type": "FeatureCollection",
        "features": detected_features
    }

    return {
        "total_detections": len(detected_features),
        "class_summary": summary_counts,
        "suppressed_summary": suppressed_counts,
        "sensor_gsd_m": round(gsd_avg, 2),
        "geojson": geojson_result
    }
