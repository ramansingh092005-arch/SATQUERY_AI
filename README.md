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
| **2** | **Baseline Vision & Optical–SAR Fusion** | *In Progress* | Multi-sensor radar (Sentinel-1 VV/VH) + optical (Sentinel-2 RGB/NIR) fusion, YOLOv8-OBB oriented object detection, and U-Net semantic segmentation. |
| **3** | **Change Detection** | *Upcoming* | Bi-temporal Siamese U-Net / BIT for spatiotemporal analysis across multi-date acquisitions. |
| **4** | **Natural Language Query Layer** | *Upcoming* | DistilBERT intent classification + regex/spaCy entity extraction mapping questions to task pipelines. |
| **5** | **VLM Grounded Reasoning** | *Upcoming* | Conversational reasoning conditioned on GIS and computer vision tool outputs. |
| **6** | **Deterministic Geospatial Engine** | *Upcoming* | Precise geodesic area, distance, proximity, and polygon intersection calculations (UTM reprojection + Shapely). |
| **7** | **Grounded Evidence Bundler** | *Upcoming* | Vectorized contours, bounding box overlays, and auditable confidence metrics. |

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
# {"status": "ok", "app": "SatQuery AI", "phase": 1}
```

Run Phase 1 verification tests:
```bash
python test_phase1.py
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
