# SatQuery AI — SIH26167

> **Interactive Vision-Language Assistant for Multimodal Remote Sensing Image Analysis through Text Queries**  
> *Developed for the Smart India Hackathon (SIH 2026) — Problem Statement SIH26167 (ISRO)*

---

## Repository Structure

The repository is organized into four core directories:

```
SatQuery-AI/
├── backend/            # FastAPI geospatial engine & modular AI inference services
│   ├── app/
│   │   ├── core/       # Database engine, settings & lifespan managers
│   │   ├── models/     # SQLAlchemy database schemas
│   │   └── modules/    # images (P1), vision (P2), change (P3), query (P4), vlm (P5), gis (P6), evidence (P7)
│   ├── requirements-base.txt
│   ├── requirements-ml.txt
│   └── test_phase1.py  # Phase 1 automated test suite
│
├── frontend/           # Modern React 19 + Vite + Leaflet web mapping platform
│   ├── src/
│   │   ├── components/ # MapViewer, EarthControls, EarthTelemetry, EarthSearchBar
│   │   ├── App.jsx     # Workspace layout, raster catalog & metadata inspector
│   │   └── index.css   # Glassmorphism dark HUD styling
│   └── package.json
│
├── data/               # Ingested satellite rasters, spatial metadata & SQLite database
│   ├── README.md       # Ingestion specifications and data formats
│   └── .gitkeep
│
├── docs/               # System documentation & technical specifications
│   └── TECH_STACK.md   # Comprehensive technology stack & architecture matrix
│
└── model/              # Deep learning model registry, weights & checkpoints
    ├── weights/        # Trained weights (*.pt, *.onnx) for Fusion, YOLOv8, and U-Net
    ├── README.md       # Model architecture documentation & training details
    └── .gitkeep
```

---

## Phase Progress & Status

| Phase | Module / Capability | Status | Details |
| :---: | :--- | :---: | :--- |
| **1** | **Remote-Sensing Image Pipeline** | **Complete (100%)** | GeoTIFF ingestion, `rasterio` spatial metadata extraction, WGS84 bounding polygons, dynamic Slippy Map XYZ tiling via `rio-tiler`, and React Leaflet GIS viewer. |
| **2** | **Baseline Vision & Optical–SAR Fusion** | **Complete (100%)** | Algorithmic ~50ms IHS & PCA Optical-SAR fusion, YOLOv8-OBB oriented object detection (with WGS84 GeoJSON reprojection), NDWI/NDVI semantic water/vegetation delineation, and EuroSAT land cover classification. |
| **3** | **Change Detection** | **Complete (100%)** | Bi-temporal Siamese U-Net (LEVIR-CD trained weights), automated sub-pixel `rasterio.warp` co-registration, tiled inference with ImageNet normalization, WGS84 GeoJSON polygonization, geodesic ground area metrics ($m^2$ and hectares), and pair-hash caching. |
| **4** | **Natural Language Query Layer** | **Complete (100%)** | Sentence-Transformers (`all-MiniLM-L6-v2`) + TF-IDF hybrid intent router, regex/pattern entity extraction (target classes, thresholds, dates, units), task dispatcher (`POST /query/parse`, `POST /query/execute`), and interactive HUD assistant bar. |
| **5** | **VLM Grounded Reasoning** | **Complete (100%)** | SatQueryVQA (BLIP-VRSBench) multimodal visual question answering and scene captioning conditioned on upstream CV/GIS telemetry. Verified via `test_phase5.py`. |
| **6** | **Deterministic Geospatial Engine** | **Complete (100%)** | Mathematical, audit-grade geodesic calculations via automated local UTM equal-area reprojection (`pyproj`) and Shapely 2.0. Exact area, perimeter, Euclidean distance, GEOS intersection, and STRtree spatial proximity buffering. Verified via `test_phase6.py`. |
| **7** | **Grounded Evidence Bundler** | **Complete (100%)** | Cybernetic visual overlays (PNG), vectorized GeoJSON contours, provenance metadata, and permanent audit manifest packaging (`/evidence/generate`, `/evidence/{id}`). |
| **8** | **Reliability & Factuality Layer** | **Complete (100%)** | Directional Natural Language Inference (NLI) verification, numerical fact-checking, automated hallucination suppression, persistent database audit logs (`/reliability/verify`, `/reliability/logs`, `/reliability/stats`), and UI certified shields. Verified via `test_phase8.py`. |

---


## Quick Start Guide

### 1. Automated Launcher (Windows)

Simply run:
```cmd
run_local.bat
```
This boots both the FastAPI backend (`http://localhost:8000`) and the Vite React frontend (`http://localhost:5173`).

### 2. Manual Development Setup

#### Backend (FastAPI)
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements-base.txt
uvicorn app.main:app --reload --port 8000
```

Verify backend health:
```bash
curl http://localhost:8000/health
# {"status": "ok", "app": "SatQuery AI", "phase": 3}
```

Run Phase 1 verification tests:
```bash
python test_phase1.py
```

Run Phase 2 vision & fusion verification tests:
```bash
python test_phase2.py
```

Run Phase 3 change detection verification tests:
```bash
python test_phase3.py
```

Run Phase 4 natural language query verification tests:
```bash
python test_phase4.py
```

Run Phase 5 multimodal VLM (BLIP-VQA) verification tests:
```bash
python test_phase5.py
```

Run Phase 6 deterministic GIS & Phase 7 evidence verification tests:
```bash
python test_phase6.py
```

Run Phase 8 reliability & factuality layer verification tests:
```bash
python test_phase8.py
```

#### Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

---

## Verification & API Documentation

* **Interactive OpenAPI Docs**: `http://localhost:8000/docs`
* **Alternative ReDoc**: `http://localhost:8000/redoc`
* **Frontend Web Map**: `http://localhost:5173`
