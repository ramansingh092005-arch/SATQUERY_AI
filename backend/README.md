# SatQuery AI — Backend Service

FastAPI-powered geospatial backend engine for satellite imagery ingestion, dynamic tiling, and deep learning inference.

## Architecture

* **`app/main.py`**: Application entrypoint, CORS configuration, database table initialization, and module routing.
* **`app/core/`**: Configuration (`config.py`) and database connection pooling (`db.py`) supporting PostgreSQL + PostGIS and SQLite fallback.
* **`app/models/`**: SQLAlchemy data models for spatial image records and query logs.
* **`app/modules/`**: Modular domain services:
  * `images/`: Phase 1 ingestion, rasterio metadata extraction, and `rio-tiler` Slippy Map XYZ dynamic tile server.
  * `vision/`: Phase 2 Optical-SAR fusion, YOLOv8-OBB detection, and U-Net segmentation.
  * `change/`: Phase 3 bi-temporal Siamese change detection.
  * `query/`: Phase 4 natural language query parsing and intent dispatch.
  * `gis/`: Phase 6 deterministic geospatial operations (area, distance, intersection).
  * `vlm/`: Phase 5 Vision-Language Model grounded chat reasoning.
  * `evidence/`: Phase 7 audit trails and vector evidence bundling.

## Local Setup

```bash
# 1. Activate virtual environment
.venv\Scripts\activate      # Windows
# source .venv/bin/activate # Linux/macOS

# 2. Install dependencies
pip install -r requirements-base.txt
# pip install -r requirements-ml.txt # For Phase 2 CV / Fusion models

# 3. Run FastAPI server
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Running Verification Tests

```bash
python test_phase1.py
```
