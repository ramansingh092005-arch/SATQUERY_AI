"""
SatQuery AI — Remote Sensing Intent Taxonomy & Knowledge Bank.
Defines query intents, trigger examples, target classes, and vocabulary for Phase 4 NLP routing.
"""
from typing import Dict, List, Any

# Primary Intent Taxonomy
INTENTS: Dict[str, Dict[str, Any]] = {
    "detect": {
        "label": "Oriented Object Detection",
        "description": "Locate and detect discrete targets (planes, ships, vehicles, bridges, storage tanks, harbor structures) with oriented bounding boxes (YOLOv8-OBB).",
        "target_endpoint": "/vision/detect",
        "module": "vision",
        "classes": [
            "plane", "airplane", "aircraft", "ship", "storage tank", "baseball diamond", "tennis court",
            "basketball court", "ground track field", "harbor", "bridge",
            "large vehicle", "small vehicle", "helicopter", "roundabout",
            "soccer field", "swimming pool", "boat", "vessel", "car", "truck"
        ],
        "keywords": [
            "detect", "locate", "find", "spot", "identify", "count", "box", "bbox",
            "ship", "boat", "vessel", "plane", "aircraft", "airplane", "vehicle", "car",
            "truck", "tank", "storage tank", "bridge", "harbor", "port", "helicopter",
            "runway", "tarmac", "dock", "pier"
        ],
        "examples": [
            "detect ships in this harbor",
            "find all planes on the runway",
            "locate aircraft and helicopters",
            "identify vehicles and cars on the road",
            "detect oil storage tanks",
            "where are the boats docked?",
            "find all bridges in the scene",
            "spot soccer fields and tennis courts",
            "count the airplanes parked at the airport",
            "box all maritime vessels"
        ]
    },
    "classify": {
        "label": "Scene Classification",
        "description": "Classify the overall land-use / land-cover category of the scene (EuroSAT classes: Residential, Industrial, Highway, River, Forest, Crop).",
        "target_endpoint": "/vision/classify",
        "module": "vision",
        "classes": [
            "annual crop", "forest", "herbaceous vegetation", "highway",
            "industrial", "pasture", "permanent crop", "residential", "river", "sea lake"
        ],
        "keywords": [
            "classify", "classification", "category", "categorize", "land use", "land cover",
            "terrain", "scene type", "residential", "industrial", "farmland", "crop",
            "forest", "urban", "rural", "neighborhood", "city", "commercial"
        ],
        "examples": [
            "what kind of land use is this area?",
            "classify the satellite scene",
            "is this area residential or industrial?",
            "categorize the landscape",
            "what is the land cover type?",
            "identify the terrain classification",
            "is this farmland, forest, or urban development?",
            "determine if this scene is urban or rural",
            "classify land cover category"
        ]
    },
    "segment": {
        "label": "Semantic Surface Segmentation",
        "description": "Delineate environmental and spectral surface coverage such as water bodies (NDWI) and vegetation canopy (NDVI) into GeoJSON polygons.",
        "target_endpoint": "/vision/segment",
        "module": "vision",
        "classes": ["water", "vegetation", "lake", "river", "reservoir", "canopy", "forest", "greenery"],
        "keywords": [
            "segment", "segmentation", "delineate", "delineation", "water", "water body",
            "lake", "river", "ocean", "sea", "reservoir", "vegetation", "canopy", "greenery",
            "forest cover", "ndwi", "ndvi", "spectral", "mask", "contour", "water area"
        ],
        "examples": [
            "segment water bodies and lakes",
            "extract green vegetation cover",
            "calculate water coverage using NDWI",
            "delineate rivers and reservoirs in this region",
            "show vegetation canopy with NDVI",
            "measure green space and canopy",
            "isolate the water polygons",
            "segment land and water boundaries",
            "map the water surfaces"
        ]
    },
    "change": {
        "label": "Bi-temporal Change Detection",
        "description": "Detect structural, construction, and environmental changes between two acquisitions of the same location using deep Siamese U-Net.",
        "target_endpoint": "/change-detection",
        "module": "change",
        "classes": ["building", "construction", "expansion", "alteration", "deforestation"],
        "keywords": [
            "change", "changes", "changed", "new building", "new construction",
            "demolition", "before and after", "compare", "comparison", "bi-temporal",
            "bitemporal", "difference", "modified", "expansion", "since", "across dates"
        ],
        "examples": [
            "detect changes between these two images",
            "find new buildings constructed since last year",
            "what changed between 2023 and 2024?",
            "detect urban expansion and new structures",
            "compare before and after satellite images",
            "run bi-temporal change detection",
            "highlight modified areas and construction",
            "show newly developed structures",
            "spot deforestation or building changes"
        ]
    },
    "vqa_caption": {
        "label": "VLM Grounded Reasoning & Captioning",
        "description": "Natural language scene captioning, descriptive summarization, and Visual Question Answering (Phase 5 handoff).",
        "target_endpoint": "/vlm/respond",
        "module": "vlm",
        "classes": ["scene", "general"],
        "keywords": [
            "describe", "description", "caption", "summarize", "summary", "complete summary",
            "explain", "overview", "what is this", "what is in this", "tell me about",
            "narrate", "reasoning", "vqa", "what", "where", "why", "how", "is there",
            "are there", "can you see", "question", "inquiry", "analyze scene"
        ],
        "examples": [
            "summarize this image",
            "give me complete summary of image",
            "what is in this image?",
            "describe what is visible in this satellite view",
            "what type of terrain is shown in this satellite image?",
            "what is visible in this satellite scene?",
            "is there water here?",
            "are there industrial structures or storage tanks visible?",
            "what is located near the river?",
            "give me a caption for this scene",
            "summarize the geographical features",
            "explain what this image shows",
            "what does this area look like?",
            "tell me about this place",
            "generate a natural language description of this terrain"
        ]
    },
    "gis_measure": {
        "label": "Deterministic Geospatial Measurement",
        "description": "Exact geodesic area, perimeter, and distance calculations via UTM projected coordinate systems (Phase 6 handoff).",
        "target_endpoint": "/gis/area",
        "module": "gis",
        "classes": ["area", "distance", "perimeter"],
        "keywords": [
            "measure", "area", "distance", "perimeter", "hectare", "hectares",
            "square meters", "sq meters", "sq m", "dimension", "how big", "how large",
            "calculate area", "length", "meters", "kilometers"
        ],
        "examples": [
            "calculate the total surface area in hectares",
            "measure distance between the two points",
            "what is the area of the polygon?",
            "compute perimeter and ground dimensions in square meters",
            "measure how large this region is in hectares"
        ]
    }
}
