"""
SatQuery AI — Phase 4: Natural Language Query & Task Dispatch Router.
Exposes endpoints for natural language intent parsing, entity extraction, and automatic execution.
"""
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.query.parser import get_query_parser
from app.modules.query.dispatcher import get_task_dispatcher
from app.modules.query.intents import INTENTS

router = APIRouter(prefix="/query", tags=["query"])


class QueryParseRequest(BaseModel):
    text: Optional[str] = Field(None, description="Natural language remote-sensing query (e.g., 'Detect ships in this harbor')")
    query: Optional[str] = Field(None, description="Alias for query text")
    image_id: Optional[str] = Field(None, description="Optional target primary GeoTIFF image ID")
    image_id_2: Optional[str] = Field(None, description="Optional comparison GeoTIFF image ID for change detection")

    def get_text(self) -> str:
        return (self.text or self.query or "").strip()


class QueryExecuteRequest(BaseModel):
    text: Optional[str] = Field(None, description="Natural language remote-sensing query to parse and immediately execute")
    query: Optional[str] = Field(None, description="Alias for query text")
    image_id: Optional[str] = Field(None, description="Target primary GeoTIFF image ID")
    image_id_2: Optional[str] = Field(None, description="Comparison GeoTIFF image ID for change detection")
    roi_geojson: Optional[Dict[str, Any]] = Field(None, description="Optional user-drawn Region of Interest (ROI) polygon GeoJSON")

    def get_text(self) -> str:
        return (self.text or self.query or "").strip()


@router.post("/parse")
async def parse_query(req: QueryParseRequest) -> Dict[str, Any]:
    """
    Phase 4: Parses a natural language query into an intent, extracted entities,
    and a structured task execution plan.
    """
    raw_text = req.get_text()
    if not raw_text:
        raise HTTPException(status_code=400, detail="Query text cannot be empty.")

    parser = get_query_parser()
    result = parser.parse(
        text=raw_text,
        image_id=req.image_id,
        image_id_2=req.image_id_2
    )
    return result


@router.post("/execute")
async def execute_query(req: QueryExecuteRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """
    Phase 4: Parses a natural language query and immediately dispatches it
    to the designated computer vision, change detection, or GIS pipeline.
    Returns the parsed plan and the real-time execution results (GeoJSON polygons, detections).
    """
    raw_text = req.get_text()
    if not raw_text:
        raise HTTPException(status_code=400, detail="Query text cannot be empty.")

    parser = get_query_parser()
    parse_result = parser.parse(
        text=raw_text,
        image_id=req.image_id,
        image_id_2=req.image_id_2
    )

    dispatcher = get_task_dispatcher()
    exec_result = dispatcher.execute_plan(
        parse_result=parse_result,
        db=db,
        image_id=req.image_id,
        image_id_2=req.image_id_2,
        roi_geojson=req.roi_geojson
    )
    return exec_result


@router.get("/intents")
async def get_intents() -> Dict[str, Any]:
    """Returns the full Phase 4 intent taxonomy and metadata."""
    return {"intents": INTENTS}


@router.get("/suggestions")
async def get_suggestions() -> Dict[str, Any]:
    """
    Returns suggested natural language prompts categorized by remote sensing task.
    """
    return {
        "suggestions": [
            {
                "intent": "detect",
                "label": "Object Detection",
                "icon": "Crosshair",
                "prompts": [
                    "Detect ships and vessels in this harbor",
                    "Locate all aircraft and planes parked on the tarmac",
                    "Find oil storage tanks and industrial facilities",
                    "Identify bridges crossing the waterways"
                ]
            },
            {
                "intent": "classify",
                "label": "Land Cover Classification",
                "icon": "Layers",
                "prompts": [
                    "Classify the dominant land use of this scene",
                    "Is this area residential, industrial, or agricultural?",
                    "Identify if this satellite terrain is forest or pasture",
                    "Determine land cover category with top 3 probabilities"
                ]
            },
            {
                "intent": "segment",
                "label": "Surface Delineation",
                "icon": "Shapes",
                "prompts": [
                    "Segment water bodies, lakes, and reservoirs using NDWI",
                    "Extract green vegetation canopy coverage using NDVI",
                    "Calculate total surface water area in hectares",
                    "Isolate all vegetation polygons across the scene"
                ]
            },
            {
                "intent": "change",
                "label": "Bi-temporal Change Detection",
                "icon": "GitCompare",
                "prompts": [
                    "Detect new buildings and construction between acquisitions",
                    "Find structural changes and urban expansion since last year",
                    "Highlight all modified areas across both dates",
                    "Calculate change footprint in hectares and square meters"
                ]
            },
            {
                "intent": "vqa_caption",
                "label": "Descriptive Caption & Reasoning",
                "icon": "Sparkles",
                "prompts": [
                    "Describe what is visible in this satellite view",
                    "Provide an analytical summary of the geographic features",
                    "What notable infrastructure is present in this acquisition?"
                ]
            },
            {
                "intent": "gis_measure",
                "label": "Geospatial Measurement & Telemetry",
                "icon": "Ruler",
                "prompts": [
                    "Calculate the total surface area in hectares and square meters",
                    "What are the ground dimensions and GSD resolution?",
                    "Measure the physical footprint and diagonal extent in km²",
                    "Compute spatial extent and ground resolution"
                ]
            }
        ]
    }


@router.get("/geocode")
async def geocode_location(q: str, limit: int = 6) -> List[Dict[str, Any]]:
    """
    Worldwide Geocoding Proxy: Searches places, cities, landmarks, airports,
    and regions globally using Photon / OpenStreetMap with automated fallback.
    """
    import urllib.request
    import urllib.parse
    import json
    import logging

    query_str = (q or "").strip()
    if not query_str or len(query_str) < 2:
        return []

    results: List[Dict[str, Any]] = []

    # Check if query is explicit coordinate pair "lat, lng"
    parts = [p.strip() for p in query_str.split(",")]
    if len(parts) == 2:
        try:
            lat = float(parts[0])
            lng = float(parts[1])
            if -90 <= lat <= 90 and -180 <= lng <= 180:
                return [{
                    "id": f"coord_{lat}_{lng}",
                    "name": f"{lat:.4f}, {lng:.4f}",
                    "display_name": f"Geographic Coordinates ({lat:.5f}°, {lng:.5f}°)",
                    "lat": lat,
                    "lng": lng,
                    "type": "coordinate",
                    "country": "",
                    "state": "",
                    "bbox": None,
                    "zoom": 14
                }]
        except ValueError:
            pass

    # 1. Primary: Photon (OSM-based, high performance, structured typeahead)
    try:
        encoded_q = urllib.parse.quote(query_str)
        photon_url = f"https://photon.komoot.io/api/?q={encoded_q}&limit={min(limit, 10)}&lang=en"
        req = urllib.request.Request(
            photon_url,
            headers={"User-Agent": "SatQueryAI/1.0", "Accept": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=4.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            for feat in data.get("features", []):
                geom = feat.get("geometry", {})
                coords = geom.get("coordinates", [])
                if len(coords) >= 2:
                    lng, lat = coords[0], coords[1]
                    props = feat.get("properties", {})
                    name = props.get("name") or props.get("city") or query_str
                    country = props.get("country", "")
                    state = props.get("state", "")
                    city = props.get("city", "")
                    osm_type = props.get("type") or props.get("osm_value") or "place"

                    # Build descriptive subtitle
                    parts_sub = []
                    if city and city != name:
                        parts_sub.append(city)
                    if state and state != name:
                        parts_sub.append(state)
                    if country:
                        parts_sub.append(country)
                    display_name = f"{name}, {', '.join(parts_sub)}" if parts_sub else name

                    # Zoom heuristic based on place type
                    zoom = 13
                    if osm_type in ("country", "state"):
                        zoom = 7
                    elif osm_type in ("county", "region"):
                        zoom = 9
                    elif osm_type in ("city", "municipality"):
                        zoom = 12
                    elif osm_type in ("aeroway", "airport", "port", "harbour", "bay"):
                        zoom = 14
                    elif osm_type in ("tourism", "attraction", "monument", "historic"):
                        zoom = 16

                    results.append({
                        "id": f"photon_{props.get('osm_id', f'{lat}_{lng}')}",
                        "name": name,
                        "display_name": display_name,
                        "lat": round(lat, 6),
                        "lng": round(lng, 6),
                        "type": osm_type,
                        "country": country,
                        "state": state,
                        "extent": props.get("extent"),
                        "zoom": zoom
                    })
    except Exception as e:
        logging.getLogger("satquery").warning(f"Photon geocoding error: {e}")

    # 2. Fallback: OpenStreetMap Nominatim
    if not results:
        try:
            encoded_q = urllib.parse.quote(query_str)
            nom_url = f"https://nominatim.openstreetmap.org/search?format=json&q={encoded_q}&limit={min(limit, 8)}&addressdetails=1"
            req = urllib.request.Request(
                nom_url,
                headers={"User-Agent": "SatQueryAI/1.0 (remote-sensing-geoportal)"}
            )
            with urllib.request.urlopen(req, timeout=4.0) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                for item in data:
                    lat = float(item["lat"])
                    lng = float(item["lon"])
                    display_name = item.get("display_name", "")
                    name = display_name.split(",")[0].strip() if display_name else query_str
                    addr = item.get("address", {})
                    country = addr.get("country", "")
                    state = addr.get("state", "")
                    osm_type = item.get("type", "place")

                    results.append({
                        "id": f"nom_{item.get('place_id', f'{lat}_{lng}')}",
                        "name": name,
                        "display_name": display_name,
                        "lat": round(lat, 6),
                        "lng": round(lng, 6),
                        "type": osm_type,
                        "country": country,
                        "state": state,
                        "extent": item.get("boundingbox"),
                        "zoom": 13
                    })
        except Exception as e:
            logging.getLogger("satquery").warning(f"Nominatim geocoding error: {e}")

    return results


