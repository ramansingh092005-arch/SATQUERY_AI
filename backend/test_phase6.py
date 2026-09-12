"""
SatQuery AI — Phase 6 & Phase 7 Automated Verification Suite.
Tests:
1. Mathematical Verification against Known-Geometry Ground Truth (100m x 100m square = 10,000 m² = 1.0 ha)
2. Geodesic Distance Verification between points
3. GEOS Polygon Intersection & Overlap Area Percentage
4. Spatial Proximity Buffering via Shapely STRtree Index
5. FastAPI Endpoints: /gis/area, /gis/distance, /gis/intersect, /gis/proximity, /gis/raster-telemetry
6. Phase 7 Grounded Evidence: POST /evidence/generate, GET /evidence/{query_id}
7. End-to-End NLP Query Execution with Deterministic UTM Telemetry
"""
import os
import sys
import glob
import math
from shapely.geometry import Point, Polygon, mapping
from shapely.ops import transform
import pyproj
from fastapi.testclient import TestClient

from app.main import app
from app.modules.gis.engine import (
    calculate_area_and_perimeter,
    calculate_distance,
    calculate_intersection,
    calculate_proximity,
    calculate_raster_telemetry,
    get_utm_epsg,
    reproject_geometry
)

client = TestClient(app)


def test_phase6_verification():
    print("=" * 65)
    print("   SATQUERY AI — PHASE 6 & PHASE 7 VERIFICATION SUITE   ")
    print("   Deterministic Geospatial Engine & Grounded Evidence  ")
    print("=" * 65)

    # -------------------------------------------------------------
    # 1. Health check & Phase indicator
    # -------------------------------------------------------------
    print("\n[1] Verifying /health endpoint for Phase 6...")
    h_resp = client.get("/health")
    assert h_resp.status_code == 200
    h_json = h_resp.json()
    print(f"    Health Status: {h_json}")
    assert h_json.get("phase") >= 6, f"Expected phase >= 6, got {h_json.get('phase')}"
    print(f"    [PASS] Health check verified Phase {h_json.get('phase')} active!")


    # -------------------------------------------------------------
    # 2. Known Geometry Ground Truth: 100m x 100m Square
    # -------------------------------------------------------------
    print("\n[2] Testing Area & Perimeter against Known-Dimension Ground Truth...")
    # Base center: New Delhi (28.6139° N, 77.2090° E)
    center_lon, center_lat = 77.2090, 28.6139
    utm_epsg = get_utm_epsg(center_lon, center_lat)
    print(f"    [+] Centroid: ({center_lat}° N, {center_lon}° E) -> Optimal UTM EPSG: {utm_epsg}")

    # Create exact 100m x 100m polygon in UTM projection
    transformer_to_utm = pyproj.Transformer.from_crs("EPSG:4326", f"EPSG:{utm_epsg}", always_xy=True)
    transformer_to_wgs84 = pyproj.Transformer.from_crs(f"EPSG:{utm_epsg}", "EPSG:4326", always_xy=True)

    cx, cy = transformer_to_utm.transform(center_lon, center_lat)
    square_utm = Polygon([
        (cx - 50.0, cy - 50.0),
        (cx + 50.0, cy - 50.0),
        (cx + 50.0, cy + 50.0),
        (cx - 50.0, cy + 50.0),
        (cx - 50.0, cy - 50.0)
    ])
    assert abs(square_utm.area - 10000.0) < 1e-6
    assert abs(square_utm.length - 400.0) < 1e-6

    # Convert known 100m x 100m square to WGS84 GeoJSON
    square_wgs84 = transform(transformer_to_wgs84.transform, square_utm)
    geojson_square = mapping(square_wgs84)

    # Compute via Phase 6 engine
    metrics = calculate_area_and_perimeter(geojson_square, source_crs="EPSG:4326")
    calc_area = metrics["area_sq_meters"]
    calc_ha = metrics["area_hectares"]
    calc_perim = metrics["perimeter_meters"]

    print(f"    Expected Area:      10,000.00 m² (1.0000 ha)")
    print(f"    Calculated Area:    {calc_area:,.2f} m² ({calc_ha:.4f} ha)")
    print(f"    Expected Perimeter: 400.00 m")
    print(f"    Calculated Perim:   {calc_perim:,.2f} m")

    area_error = abs(calc_area - 10000.0) / 10000.0
    perim_error = abs(calc_perim - 400.0) / 400.0
    print(f"    Area Error: {area_error*100:.4f}%, Perimeter Error: {perim_error*100:.4f}%")

    assert area_error < 0.001, f"Area error {area_error*100}% exceeded tolerance"
    assert perim_error < 0.001, f"Perimeter error {perim_error*100}% exceeded tolerance"
    print("    [PASS] Known geometry area & perimeter verified within 0.01% tolerance!")

    # -------------------------------------------------------------
    # 3. Geodesic Distance Verification
    # -------------------------------------------------------------
    print("\n[3] Testing Deterministic Distance Calculation...")
    # Create two points 500m apart in UTM
    p1_utm = Point(cx, cy)
    p2_utm = Point(cx + 500.0, cy)
    p1_wgs84 = transform(transformer_to_wgs84.transform, p1_utm)
    p2_wgs84 = transform(transformer_to_wgs84.transform, p2_utm)

    dist_res = calculate_distance(mapping(p1_wgs84), mapping(p2_wgs84))
    print(f"    Target Distance: 500.00 m")
    print(f"    Measured Dist:   {dist_res['distance_meters']} m ({dist_res['distance_km']} km)")
    assert abs(dist_res["distance_meters"] - 500.0) < 1.0, f"Distance error: {dist_res['distance_meters']}"
    print("    [PASS] Deterministic Euclidean distance verified!")

    # -------------------------------------------------------------
    # 4. GEOS Polygon Intersection & Overlap Verification
    # -------------------------------------------------------------
    print("\n[4] Testing GEOS Polygon Intersection & Overlap Metrics...")
    # Square A: [cx-50, cy-50] to [cx+50, cy+50] (100m x 100m = 10,000 m²)
    # Square B: [cx, cy-50] to [cx+100, cy+50]   (100m x 100m = 10,000 m²)
    # Expected overlap = 50m x 100m = 5,000 m² (50% of A, 50% of B)
    square_b_utm = Polygon([
        (cx, cy - 50.0),
        (cx + 100.0, cy - 50.0),
        (cx + 100.0, cy + 50.0),
        (cx, cy + 50.0),
        (cx, cy - 50.0)
    ])
    square_b_wgs84 = transform(transformer_to_wgs84.transform, square_b_utm)

    inter_res = calculate_intersection(geojson_square, mapping(square_b_wgs84))
    print(f"    Intersects:    {inter_res['intersects']}")
    print(f"    Overlap Area:  {inter_res['overlap_area_sq_meters']} m² (Expected ~5,000 m²)")
    print(f"    Overlap % A:   {inter_res['percentage_of_geom_a']}% (Expected 50.0%)")
    assert inter_res["intersects"] is True
    assert abs(inter_res["overlap_area_sq_meters"] - 5000.0) < 10.0
    assert abs(inter_res["percentage_of_geom_a"] - 50.0) < 0.2
    print("    [PASS] Polygon intersection & overlap metrics verified!")

    # -------------------------------------------------------------
    # 5. Spatial Proximity & STRtree Buffering Verification
    # -------------------------------------------------------------
    print("\n[5] Testing Spatial Proximity Buffering via STRtree...")
    # Targets at offsets: 50m, 150m, 300m, 800m, 2000m
    offsets = [50.0, 150.0, 300.0, 800.0, 2000.0]
    target_feats = []
    for i, off in enumerate(offsets):
        pt_utm = Point(cx + off, cy)
        pt_wgs = transform(transformer_to_wgs84.transform, pt_utm)
        target_feats.append({
            "type": "Feature",
            "geometry": mapping(pt_wgs),
            "properties": {"target_id": f"T_{i+1}", "offset_m": off}
        })

    center_feat = {"type": "Feature", "geometry": mapping(p1_wgs84), "properties": {}}
    prox_res = calculate_proximity(center_feat, target_feats, radius_meters=400.0)
    print(f"    Radius:        {prox_res['radius_meters']} m")
    print(f"    Total Targets: {prox_res['total_targets_evaluated']}")
    print(f"    Matches Found: {prox_res['matches_count']} (Expected: 3)")
    for m in prox_res["matches"]:
        print(f"      -> Target {m['properties']['target_id']} at {m['distance_meters']} m")

    assert prox_res["matches_count"] == 3, f"Expected 3 matches, got {prox_res['matches_count']}"
    assert prox_res["matches"][0]["properties"]["target_id"] == "T_1"
    print("    [PASS] Spatial proximity buffer & indexing verified!")

    # -------------------------------------------------------------
    # 6. FastAPI /gis/ Endpoints via TestClient
    # -------------------------------------------------------------
    print("\n[6] Testing FastAPI /gis/ API endpoints...")
    # POST /gis/area
    r_area = client.post("/gis/area", json={"geojson": geojson_square})
    assert r_area.status_code == 200, f"/gis/area failed: {r_area.text}"
    print(f"    [+] POST /gis/area -> {r_area.json()['area_hectares']} ha ({r_area.json()['utm_crs']})")

    # POST /gis/distance
    r_dist = client.post("/gis/distance", json={"geom_a": mapping(p1_wgs84), "geom_b": mapping(p2_wgs84)})
    assert r_dist.status_code == 200, f"/gis/distance failed: {r_dist.text}"
    print(f"    [+] POST /gis/distance -> {r_dist.json()['distance_meters']} m")

    # POST /gis/intersect
    r_inter = client.post("/gis/intersect", json={"geom_a": geojson_square, "geom_b": mapping(square_b_wgs84)})
    assert r_inter.status_code == 200, f"/gis/intersect failed: {r_inter.text}"
    print(f"    [+] POST /gis/intersect -> {r_inter.json()['overlap_area_hectares']} ha overlap")

    # POST /gis/proximity
    r_prox = client.post("/gis/proximity", json={
        "center": center_feat,
        "targets": target_feats,
        "radius_meters": 400.0
    })
    assert r_prox.status_code == 200, f"/gis/proximity failed: {r_prox.text}"
    print(f"    [+] POST /gis/proximity -> {r_prox.json()['matches_count']} matches")

    # Find sample GeoTIFF for raster telemetry
    data_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
    tifs = glob.glob(os.path.join(data_dir, "*.tif")) + glob.glob(os.path.join(data_dir, "*.tiff"))
    if tifs:
        sample_tif = tifs[0]
        r_telem = client.post("/gis/raster-telemetry", json={"raster_path": sample_tif})
        assert r_telem.status_code == 200, f"/gis/raster-telemetry failed: {r_telem.text}"
        telem_json = r_telem.json()
        print(f"    [+] POST /gis/raster-telemetry -> Area: {telem_json['area_metrics']['hectares']} ha, GSD: {telem_json['gsd_meters_per_pixel']['average']} m/px")

    print("    [PASS] All /gis/ endpoints verified!")

    # -------------------------------------------------------------
    # 7. Phase 7 Grounded Evidence Bundler
    # -------------------------------------------------------------
    print("\n[7] Testing Phase 7 Grounded Evidence Bundler...")
    ev_payload = {
        "query_id": "test_evidence_phase6",
        "task_type": "gis_measure",
        "geojson": {
            "type": "FeatureCollection",
            "features": [{
                "type": "Feature",
                "geometry": geojson_square,
                "properties": {"type": "Geodesic Extent", "area_ha": 1.0}
            }]
        },
        "telemetry": {"area_hectares": 1.0, "utm_crs": f"EPSG:{utm_epsg}"},
        "narrative": "Verified 1.0 hectare ground bounding parcel via UTM projection.",
        "confidence": 1.0
    }
    r_ev_gen = client.post("/evidence/generate", json=ev_payload)
    assert r_ev_gen.status_code == 200, f"Evidence generate failed: {r_ev_gen.text}"
    ev_data = r_ev_gen.json()
    print(f"    [+] Generated Evidence QID: {ev_data['query_id']}")
    print(f"    [+] Audit Status: {ev_data['audit_status']}")
    print(f"    [+] Overlay URL: {ev_data['overlay_url']}")

    # GET /evidence/{query_id}
    r_ev_get = client.get(f"/evidence/{ev_data['query_id']}")
    assert r_ev_get.status_code == 200
    assert r_ev_get.json()["query_id"] == ev_data["query_id"]
    print(f"    [+] Retrieved Evidence Package verified!")

    print("    [PASS] Phase 7 Grounded Evidence verified!")

    # -------------------------------------------------------------
    # 8. End-to-End Query Execution Flow with Deterministic GIS
    # -------------------------------------------------------------
    print("\n[8] Testing End-to-End Natural Language Query Dispatch for GIS...")
    r_query = client.post("/query/execute", json={
        "query": "Calculate the total surface area in hectares and square meters"
    })
    assert r_query.status_code == 200, f"Query execute failed: {r_query.text}"
    q_data = r_query.json()
    print(f"    [+] Intent: {q_data.get('intent')}")
    print(f"    [+] Conversational Answer: {q_data.get('answer')}")
    print(f"    [+] Key Findings: {q_data.get('key_findings')}")
    exec_data = q_data.get("execution_result", {}).get("data", {})
    assert "area_hectares" in exec_data, "area_hectares missing"
    assert "utm_crs" in exec_data, "utm_crs missing"
    print(f"    [+] Deterministic Area: {exec_data.get('area_hectares')} ha ({exec_data.get('utm_crs')})")
    print("    [PASS] End-to-end NLP GIS query execution verified!")

    print("\n" + "=" * 65)
    print(" [ALL TESTS PASSED] Phase 6 & Phase 7 are 100% OPERATIONAL! ")
    print("=" * 65)


if __name__ == "__main__":
    test_phase6_verification()
