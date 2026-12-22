"""
SatQuery AI — Phase 6: Deterministic Geospatial Reasoning Engine.
Performs exact, audit-grade geodesic calculations (area, perimeter, distance, intersection, proximity)
by dynamically reprojecting WGS84 geometries into optimal local equal-area / UTM coordinate reference systems.
Avoids all LLM hallucinations and degree-based Euclidean errors.
"""
import math
import logging
from typing import Dict, Any, List, Optional, Tuple, Union
import shapely
from shapely.geometry import shape, mapping, Point, Polygon, MultiPolygon, LineString
from shapely.ops import transform as shapely_transform
from shapely.strtree import STRtree
import pyproj
import rasterio

logger = logging.getLogger("satquery.gis.engine")

# Transformer cache to avoid re-instantiating pyproj.Transformer
_TRANSFORMER_CACHE: Dict[Tuple[str, str], pyproj.Transformer] = {}


def get_utm_epsg(lon: float, lat: float) -> int:
    """
    Determines the optimal WGS84 UTM EPSG code for a given longitude and latitude.
    EPSG 32601-32660 for Northern Hemisphere, EPSG 32701-32760 for Southern Hemisphere.
    """
    zone = int((lon + 180) / 6) + 1
    zone = max(1, min(60, zone))
    if lat >= 0:
        return 32600 + zone
    else:
        return 32700 + zone


def get_transformer(from_crs: str, to_crs: str) -> pyproj.Transformer:
    """Retrieves or creates a cached pyproj Transformer with always_xy=True."""
    key = (from_crs.upper(), to_crs.upper())
    if key not in _TRANSFORMER_CACHE:
        _TRANSFORMER_CACHE[key] = pyproj.Transformer.from_crs(
            from_crs, to_crs, always_xy=True
        )
    return _TRANSFORMER_CACHE[key]


def reproject_geometry(geom: shapely.geometry.base.BaseGeometry, from_crs: str, to_crs: str) -> shapely.geometry.base.BaseGeometry:
    """Reprojects a Shapely geometry from one CRS to another."""
    if from_crs.upper() == to_crs.upper():
        return geom
    transformer = get_transformer(from_crs, to_crs)
    return shapely_transform(transformer.transform, geom)


def calculate_area_and_perimeter(
    geojson_data: Dict[str, Any],
    source_crs: str = "EPSG:4326"
) -> Dict[str, Any]:
    """
    Computes exact, deterministic area, perimeter, and bounding dimensions of a GeoJSON geometry.
    Dynamically projects to the local UTM zone before computing.
    """
    # Extract geometry object if Feature or FeatureCollection passed
    if geojson_data.get("type") == "FeatureCollection":
        features = geojson_data.get("features", [])
        if not features:
            raise ValueError("FeatureCollection has no features.")
        geom_dict = features[0].get("geometry", {})
    elif geojson_data.get("type") == "Feature":
        geom_dict = geojson_data.get("geometry", {})
    else:
        geom_dict = geojson_data

    geom = shape(geom_dict)
    if geom.is_empty:
        raise ValueError("Geometry is empty.")

    # Calculate centroid in WGS84 for UTM resolution
    centroid_wgs84 = geom.centroid
    target_epsg = get_utm_epsg(centroid_wgs84.x, centroid_wgs84.y)
    utm_crs = f"EPSG:{target_epsg}"

    # Project to local UTM
    geom_utm = reproject_geometry(geom, source_crs, utm_crs)

    # Compute deterministic metrics in meters
    area_sq_m = float(geom_utm.area)
    perimeter_m = float(geom_utm.length)
    area_ha = area_sq_m / 10000.0
    area_sq_km = area_sq_m / 1e6
    perimeter_km = perimeter_m / 1000.0

    # Bounds in projected meters
    minx, miny, maxx, maxy = geom_utm.bounds
    width_m = maxx - minx
    height_m = maxy - miny
    diag_m = math.hypot(width_m, height_m)

    # Centroid in projected and geographic
    centroid_utm = geom_utm.centroid

    return {
        "status": "success",
        "method": "deterministic_utm_equal_area",
        "utm_crs": utm_crs,
        "utm_zone": target_epsg % 100,
        "area_sq_meters": round(area_sq_m, 2),
        "area_hectares": round(area_ha, 4),
        "area_sq_km": round(area_sq_km, 6),
        "perimeter_meters": round(perimeter_m, 2),
        "perimeter_km": round(perimeter_km, 4),
        "dimensions_meters": {
            "width_m": round(width_m, 2),
            "height_m": round(height_m, 2),
            "diagonal_m": round(diag_m, 2)
        },
        "centroid_wgs84": [round(centroid_wgs84.x, 6), round(centroid_wgs84.y, 6)],
        "centroid_utm": [round(centroid_utm.x, 2), round(centroid_utm.y, 2)]
    }


def calculate_distance(
    geom_a_data: Dict[str, Any],
    geom_b_data: Dict[str, Any],
    source_crs: str = "EPSG:4326"
) -> Dict[str, Any]:
    """
    Computes exact minimum geodesic Euclidean distance between two geometries in meters.
    Projects both geometries to a unified local UTM coordinate system.
    """
    geom_a_dict = geom_a_data.get("geometry", geom_a_data) if "geometry" in geom_a_data else geom_a_data
    geom_b_dict = geom_b_data.get("geometry", geom_b_data) if "geometry" in geom_b_data else geom_b_data

    ga = shape(geom_a_dict)
    gb = shape(geom_b_dict)

    if ga.is_empty or gb.is_empty:
        raise ValueError("One or both geometries are empty.")

    # Choose central UTM zone from the average centroid
    mid_lon = (ga.centroid.x + gb.centroid.x) / 2.0
    mid_lat = (ga.centroid.y + gb.centroid.y) / 2.0
    target_epsg = get_utm_epsg(mid_lon, mid_lat)
    utm_crs = f"EPSG:{target_epsg}"

    # Reproject both to unified UTM
    ga_utm = reproject_geometry(ga, source_crs, utm_crs)
    gb_utm = reproject_geometry(gb, source_crs, utm_crs)

    distance_m = float(ga_utm.distance(gb_utm))
    distance_km = distance_m / 1000.0

    # Nearest points calculation
    nearest_pts = shapely.ops.nearest_points(ga_utm, gb_utm)
    # Convert nearest points back to WGS84
    p1_wgs84 = reproject_geometry(nearest_pts[0], utm_crs, source_crs)
    p2_wgs84 = reproject_geometry(nearest_pts[1], utm_crs, source_crs)

    return {
        "status": "success",
        "method": "deterministic_utm_euclidean",
        "utm_crs": utm_crs,
        "distance_meters": round(distance_m, 2),
        "distance_km": round(distance_km, 4),
        "nearest_points_wgs84": [
            [round(p1_wgs84.x, 6), round(p1_wgs84.y, 6)],
            [round(p2_wgs84.x, 6), round(p2_wgs84.y, 6)]
        ]
    }


def calculate_intersection(
    geom_a_data: Dict[str, Any],
    geom_b_data: Dict[str, Any],
    source_crs: str = "EPSG:4326"
) -> Dict[str, Any]:
    """
    Computes geometric intersection between two geometries in local UTM space,
    returning the intersection geometry in WGS84 and exact overlap area metrics.
    """
    geom_a_dict = geom_a_data.get("geometry", geom_a_data) if "geometry" in geom_a_data else geom_a_data
    geom_b_dict = geom_b_data.get("geometry", geom_b_data) if "geometry" in geom_b_data else geom_b_data

    ga = shape(geom_a_dict)
    gb = shape(geom_b_dict)

    if ga.is_empty or gb.is_empty:
        raise ValueError("One or both geometries are empty.")

    mid_lon = (ga.centroid.x + gb.centroid.x) / 2.0
    mid_lat = (ga.centroid.y + gb.centroid.y) / 2.0
    target_epsg = get_utm_epsg(mid_lon, mid_lat)
    utm_crs = f"EPSG:{target_epsg}"

    ga_utm = reproject_geometry(ga, source_crs, utm_crs)
    gb_utm = reproject_geometry(gb, source_crs, utm_crs)

    intersects = bool(ga_utm.intersects(gb_utm))
    intersection_utm = ga_utm.intersection(gb_utm) if intersects else shapely.geometry.Polygon()

    overlap_area_sq_m = float(intersection_utm.area) if not intersection_utm.is_empty else 0.0
    overlap_area_ha = overlap_area_sq_m / 10000.0

    area_a = float(ga_utm.area) if ga_utm.area > 0 else 1.0
    area_b = float(gb_utm.area) if gb_utm.area > 0 else 1.0

    pct_of_a = (overlap_area_sq_m / area_a) * 100.0
    pct_of_b = (overlap_area_sq_m / area_b) * 100.0

    # Convert intersection back to WGS84 GeoJSON
    intersection_wgs84 = reproject_geometry(intersection_utm, utm_crs, source_crs) if not intersection_utm.is_empty else None

    return {
        "status": "success",
        "method": "deterministic_geos_intersection",
        "utm_crs": utm_crs,
        "intersects": intersects,
        "overlap_area_sq_meters": round(overlap_area_sq_m, 2),
        "overlap_area_hectares": round(overlap_area_ha, 4),
        "percentage_of_geom_a": round(pct_of_a, 2),
        "percentage_of_geom_b": round(pct_of_b, 2),
        "intersection_geojson": mapping(intersection_wgs84) if intersection_wgs84 else None
    }


def calculate_proximity(
    center_geom_data: Dict[str, Any],
    target_features: List[Dict[str, Any]],
    radius_meters: float,
    source_crs: str = "EPSG:4326"
) -> Dict[str, Any]:
    """
    Computes spatial proximity: buffers center geometry by radius_meters in UTM space
    and uses Shapely STRtree spatial index to find all intersecting target features.
    """
    center_dict = center_geom_data.get("geometry", center_geom_data) if "geometry" in center_geom_data else center_geom_data
    center_geom = shape(center_dict)

    if center_geom.is_empty:
        raise ValueError("Center geometry is empty.")

    target_epsg = get_utm_epsg(center_geom.centroid.x, center_geom.centroid.y)
    utm_crs = f"EPSG:{target_epsg}"

    center_utm = reproject_geometry(center_geom, source_crs, utm_crs)
    buffered_utm = center_utm.buffer(radius_meters)

    # Prepare target shapes in UTM
    parsed_targets = []
    target_shapes_utm = []
    for idx, feat in enumerate(target_features):
        geom_dict = feat.get("geometry", feat) if isinstance(feat, dict) else feat
        g = shape(geom_dict)
        if not g.is_empty:
            g_utm = reproject_geometry(g, source_crs, utm_crs)
            parsed_targets.append((idx, feat, g_utm))
            target_shapes_utm.append(g_utm)

    matches = []
    if target_shapes_utm:
        tree = STRtree(target_shapes_utm)
        query_indices = tree.query(buffered_utm)

        for idx in query_indices:
            orig_idx, orig_feat, target_utm = parsed_targets[idx]
            dist_m = float(center_utm.distance(target_utm))
            if dist_m <= radius_meters:
                matches.append({
                    "target_index": orig_idx,
                    "distance_meters": round(dist_m, 2),
                    "properties": orig_feat.get("properties", {}) if isinstance(orig_feat, dict) else {}
                })

    # Sort matches by distance
    matches.sort(key=lambda x: x["distance_meters"])

    # Reproject buffer back to WGS84
    buffered_wgs84 = reproject_geometry(buffered_utm, utm_crs, source_crs)

    return {
        "status": "success",
        "method": "deterministic_strtree_proximity",
        "utm_crs": utm_crs,
        "radius_meters": radius_meters,
        "total_targets_evaluated": len(target_features),
        "matches_count": len(matches),
        "matches": matches,
        "buffer_polygon_geojson": mapping(buffered_wgs84)
    }


def calculate_raster_telemetry(raster_path: str) -> Dict[str, Any]:
    """
    Extracts deterministic physical ground telemetry from a GeoTIFF.

    GeoTIFF bounds and affine transforms are expressed in the raster's native
    CRS. Reproject the native footprint to WGS84 only to select the local UTM
    zone, then measure the original footprint in that UTM CRS. Never interpret
    projected coordinates (for example, UTM eastings/northings) as longitude
    and latitude.
    """
    with rasterio.open(raster_path) as src:
        if src.width <= 0 or src.height <= 0:
            raise ValueError("Raster has invalid pixel dimensions.")

        bounds = tuple(float(v) for v in src.bounds)
        if not all(math.isfinite(v) for v in bounds):
            raise ValueError("Raster bounds contain non-finite coordinates.")

        width_px = src.width
        height_px = src.height
        src_crs = src.crs.to_string() if src.crs else "EPSG:4326"
        if src.crs is None:
            logger.warning("Raster has no CRS; assuming EPSG:4326 for telemetry.")

        footprint_native = Polygon([
            (bounds[0], bounds[1]),
            (bounds[2], bounds[1]),
            (bounds[2], bounds[3]),
            (bounds[0], bounds[3]),
            (bounds[0], bounds[1])
        ])
        if footprint_native.is_empty or not footprint_native.is_valid or footprint_native.area <= 0:
            raise ValueError("Raster footprint is empty or invalid.")

        # Transform the footprint to WGS84 for a valid geographic centroid.
        footprint_wgs84 = reproject_geometry(footprint_native, src_crs, "EPSG:4326")
        centroid_wgs84 = footprint_wgs84.centroid
        center_lon = float(centroid_wgs84.x)
        center_lat = float(centroid_wgs84.y)
        if not (-180.0 <= center_lon <= 180.0 and -90.0 <= center_lat <= 90.0):
            raise ValueError("Raster footprint could not be transformed to valid WGS84 coordinates.")

        # Select UTM from the geographic centroid, but project the native
        # geometry directly from its actual CRS (not from assumed EPSG:4326).
        utm_epsg = get_utm_epsg(center_lon, center_lat)
        utm_crs = f"EPSG:{utm_epsg}"
        footprint_utm = reproject_geometry(footprint_native, src_crs, utm_crs)

        area_sq_m = float(footprint_utm.area)
        if not math.isfinite(area_sq_m) or area_sq_m <= 0:
            raise ValueError("Raster footprint produced an invalid ground area.")

        area_ha = area_sq_m / 10000.0
        area_sq_km = area_sq_m / 1e6

        minx, miny, maxx, maxy = footprint_utm.bounds
        width_m = maxx - minx
        height_m = maxy - miny
        diag_km = math.hypot(width_m, height_m) / 1000.0

        gsd_x_m = width_m / max(1, width_px)
        gsd_y_m = height_m / max(1, height_px)
        gsd_avg_m = (gsd_x_m + gsd_y_m) / 2.0

        return {
            "status": "success",
            "file": raster_path,
            "crs": src_crs,
            "utm_crs": utm_crs,
            "dimensions_pixels": {"width": width_px, "height": height_px},
            "dimensions_meters": {"width_m": round(width_m, 2), "height_m": round(height_m, 2)},
            "diagonal_km": round(diag_km, 3),
            "gsd_meters_per_pixel": {
                "x": round(gsd_x_m, 3),
                "y": round(gsd_y_m, 3),
                "average": round(gsd_avg_m, 3)
            },
            "area_metrics": {
                "square_meters": round(area_sq_m, 2),
                "hectares": round(area_ha, 2),
                "square_km": round(area_sq_km, 4)
            },
            "bounds_wgs84": [round(float(v), 6) for v in footprint_wgs84.bounds],
            "center_wgs84": [round(center_lon, 6), round(center_lat, 6)],
            "geojson_footprint": mapping(footprint_wgs84)
        }
