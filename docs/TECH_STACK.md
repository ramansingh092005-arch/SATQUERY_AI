# SatQuery AI — Technical Stack & System Architecture Specification

> **Project:** SatQuery AI — Multi-Modal Geospatial Intelligence & Natural Language Copilot  
> **Problem Statement:** ISRO SIH26167 (Development of AI/ML-driven Natural Language and Multi-Modal Satellite Remote Sensing Geoportal)  
> **Document Version:** 1.0.0  
> **Status:** Production Prototype  

---

## 1. System Architecture Overview

SatQuery AI is an end-to-end multi-modal geospatial intelligence platform integrating high-performance raster streaming, computer vision, vision-language reasoning, deterministic GIS mathematics, and natural language query routing.

```mermaid
graph TD
    subgraph UI ["Frontend (React 19 + Vite 8 + Leaflet)"]
        UI_Map["Interactive Map HUD (Leaflet)"]
        UI_NL["Natural Language Query Bar"]
        UI_Split["Side-by-Side Split Viewer"]
        UI_ROI["Map ROI Annotation Toolbar"]
        UI_STAC["STAC Ingestion Modal"]
    end

    subgraph API ["FastAPI Application Server (Python 3.11)"]
        Router_Images["/images (XYZ Tile Server & Catalog)"]
        Router_Vision["/vision (YOLOv8-OBB, EuroSAT, NDWI/NDVI, Fusion)"]
        Router_Change["/change (Siamese Change Detection)"]
        Router_Query["/query (NL Semantic Intent Router & Geocoding)"]
        Router_VLM["/vlm (BLIP-VQA Grounded Reasoning)"]
        Router_GIS["/gis (Deterministic UTM Equal-Area Engine)"]
        Router_Evidence["/evidence (Cryptographic Evidence Bundler & PDF)"]
        Router_Reliability["/reliability (NLI Verifier & Audit Logs)"]
        Router_STAC["/stac (AWS Element84 Client)"]
    end

    subgraph Engines ["Core Processing & AI Engines"]
        Engine_Tile["rio-tiler 6.7 + rasterio 1.3 + GDAL"]
        Engine_GIS["pyproj 3.6 + shapely 2.0 (GEOS C-Engine)"]
        Engine_CV["PyTorch + Ultralytics YOLOv8-OBB + ResNet50"]
        Engine_VLM["Hugging Face Transformers (BLIP-VQA)"]
        Engine_NLP["Sentence-Transformers (all-MiniLM-L6-v2)"]
    end

    subgraph Storage ["Persistence & Data Lake"]
        DB_SQL["SQLite (satquery.db) / PostgreSQL 16 + PostGIS 3.4"]
        Data_Lake["Local GeoTIFF Catalog (data/)"]
        Cache["Disk Thumbnail Cache & Evidence Store"]
    end

    UI -->|HTTP / REST / Slippy XYZ Tiles| API
    API --> Engines
    API --> Storage
```

---

## 2. Layer-by-Layer Technology Breakdown

### 2.1. Frontend Architecture

| Component / Concern | Technology | Version | Purpose & Implementation Details |
| :--- | :--- | :--- | :--- |
| **Core Framework** | [React](https://react.dev/) | `^19.2.8` | Component-based UI with hooks, concurrent rendering, and reactive state management. |
| **DOM Renderer** | [React-DOM](https://react.dev/) | `^19.2.8` | DOM integration for React 19. |
| **Build Tool / Bundler** | [Vite](https://vitejs.dev/) | `^8.2.2` | Ultra-fast ESM-based dev server and optimized Rollup production builds. |
| **Interactive GIS & Mapping** | [Leaflet](https://leafletjs.com/) | `^1.9.4` | Slippy map canvas rendering base layers (CartoDB, Google Hybrid), dynamic XYZ raster tiles, vector GeoJSON polygons, and animated fly-to camera transitions. |
| **Dual Map Comparison** | Custom Component | — | `SideBySideMapViewer.jsx` provides split-screen slider comparisons for bi-temporal change detection and Optical–SAR fusion analysis. |
| **Region-Of-Interest (ROI)** | Custom Component | — | `MapRoiToolbar.jsx` enables user-drawn bounding boxes and polygons for targeted CV/VLM inference. |
| **Icons & Visual Language** | [Lucide React](https://lucide.dev/) | `^1.41.0` | Comprehensive, consistent icon set for geospatial and cybernetic HUD elements. |
| **Styling & Design System** | Vanilla CSS | Modern CSS3 | Custom Glassmorphism HUD (`index.css`), dark mode aesthetic, micro-animations, glowing target beacons, and responsive layouts. |
| **Linter & Code Quality** | [Oxlint](https://oxc.rs/) | `^1.79.0` | High-performance Rust-based JavaScript/JSX linter. |

---

### 2.2. Backend Application & API

| Component / Concern | Technology | Version | Purpose & Implementation Details |
| :--- | :--- | :--- | :--- |
| **Language & Runtime** | Python | `3.11+` | Primary programming language across API, GIS, and ML pipelines. |
| **API Framework** | [FastAPI](https://fastapi.tiangolo.com/) | `0.115.0` | Asynchronous, OpenAPI-compliant high-performance web framework. |
| **ASGI Web Server** | [Uvicorn](https://www.uvicorn.org/) | `0.30.6` | Production-grade ASGI server with standard event loop (`uvloop`, `httptools`). |
| **Data Validation** | [Pydantic v2](https://docs.pydantic.dev/) | `2.9.2` | Strict schema validation, serialization, and typing across all request/response models. |
| **Configuration** | `pydantic-settings` | `2.5.2` | Environment variable parsing and type-safe settings management via `.env`. |
| **HTTP Client** | `httpx` | `0.27+` | Asynchronous HTTP client for querying external STAC APIs and geocoding services. |
| **Report Generation** | [ReportLab](https://www.reportlab.com/) | `>=5.0.0` | Automated generation of audit-grade, cryptographic PDF intelligence dossiers. |

---

### 2.3. Geospatial & Remote Sensing Stack

| Component / Concern | Technology | Version | Purpose & Implementation Details |
| :--- | :--- | :--- | :--- |
| **Dynamic XYZ Tile Server** | [rio-tiler](https://cogeotiff.github.io/rio-tiler/) | `6.7.0` | Dynamically extracts and renders $256 \times 256$ Web Mercator (`EPSG:3857`) PNG tiles directly from local GeoTIFFs on disk without pre-computed pyramids. |
| **Raster Data I/O** | [rasterio](https://rasterio.readthedocs.io/) | `1.3.11` | Reads multi-spectral and SAR rasters, spatial metadata, affine transforms, and sub-pixel warp co-registrations. |
| **C-Level Geospatial Driver** | [GDAL](https://gdal.org/) | System Lib | Low-level C/C++ raster and vector format translation and coordinate reprojection engine. |
| **Vector Geometry Engine** | [Shapely](https://shapely.readthedocs.io/) | `2.0.6` | C-GEOS computational geometry library for polygon intersections, unions, buffering, and `STRtree` spatial proximity indexing. |
| **Spatial Dataframes** | [GeoPandas](https://geopandas.org/) | `1.0.1` | Vector spatial data structures with built-in GeoJSON serialization and coordinate transformations. |
| **Cartographic Projections** | [PyProj](https://pyproj4.github.io/pyproj/) | `3.6.1` | Python interface to PROJ; performs dynamic local UTM zone selection (equal-area projection) to eliminate distance and area distortion. |
| **STAC Catalog Integration** | Custom STAC Client | — | Ingests Sentinel-2 L2A and Landsat imagery metadata via AWS Element84 Earth Search STAC API. |

---

### 2.4. Machine Learning, Computer Vision & NLP

| Capability | Model / Library | Version | Architecture / Technical Details |
| :--- | :--- | :--- | :--- |
| **Deep Learning Framework** | [PyTorch](https://pytorch.org/) & [Torchvision](https://pytorch.org/vision/) | `torch>=2.14.0`, `torchvision>=0.29.0` | GPU/CPU tensor computations, autograd, and neural network inference runtime. |
| **Oriented Object Detection (OBB)** | [Ultralytics YOLOv8-OBB](https://docs.ultralytics.com/) | `>=8.4.0` (`yolov8n-obb.pt`) | Convolutional Feature Pyramid with rotated bounding box heads $[x, y, w, h, \theta]$ detecting ships, aircraft, storage tanks, harbors, and vehicles. |
| **Land Cover Classification** | ResNet-50 (EuroSAT) | — | 10-class Land-Use/Land-Cover (LULC) classifier fine-tuned on ESA EuroSAT Sentinel-2 multi-spectral imagery. |
| **Bi-Temporal Change Detection** | Siamese Difference U-Net | — | Dual-branch Siamese network trained on LEVIR-CD with radiometric normalization and deterministic ground area calculation. |
| **Optical–SAR Multi-Sensor Fusion** | IHS & PCA Fusion Engine | — | Algorithmic pixel-level fusion injecting high-contrast structural radar backscatter (Sentinel-1) into multi-spectral optical bands (Sentinel-2) in $\approx 45\text{ ms}$. |
| **Spectral Index Segmentation** | NDWI & NDVI Analyzer | — | Normalized difference spectral calculation with Otsu automatic thresholding and OpenCV contour vectorization into GeoJSON. |
| **Natural Language Intent Router** | [Sentence-Transformers](https://www.sbert.net/) | `3.1.1` (`all-MiniLM-L6-v2`) | 384-dimensional dense semantic text embeddings for zero-shot user intent classification against canonical centroids. |
| **Vision-Language Model (VLM)** | Salesforce BLIP-VQA | Hugging Face `transformers==4.45.1` | Multimodal visual question answering (`BlipForQuestionAnswering`) and automated satellite scene captioning grounded in raster coordinates. |
| **Model Acceleration & Quantization** | `accelerate`, `bitsandbytes`, `peft` | `accelerate==0.34.2`, `bitsandbytes==0.44.1`, `peft==0.13.0` | Quantization and parameter-efficient model execution for memory-constrained environments. |
| **Reliability & Hallucination Guard** | Directional NLI & Numerical Verifier | Custom Module | Evaluates candidate VLM statements against deterministic GIS measurements and detector findings using Natural Language Inference. |

---

### 2.5. Storage, Database & Persistence

| Concern | Technology | Configuration / Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Object-Relational Mapping (ORM)** | [SQLAlchemy](https://www.sqlalchemy.org/) | `2.0.35` | Type-safe declarative database models and query construction. |
| **Spatial Database Extension** | [GeoAlchemy2](https://geoalchemy-2.readthedocs.io/) | `0.15.2` | Spatial database dialect support for PostGIS geometry and geography columns. |
| **Local Development Database** | [SQLite 3](https://www.sqlite.org/) | `satquery.db` (WAL Mode) | Zero-configuration local database for raster catalog metadata, user queries, and reliability audit logs. |
| **Production Spatial Database** | [PostgreSQL 16](https://www.postgresql.org/) + [PostGIS 3.4](https://postgis.net/) | Docker container (`postgis/postgis:16-3.4`) | High-concurrency spatial database with native spatial indexing (R-Tree / GiST). |
| **File Storage & Data Lake** | Local File System | `data/` directory | Stores ingested GeoTIFF rasters, cached PNG thumbnails, and SHA-256 evidence packages. |

---

### 2.6. DevOps, Infrastructure & Containerization

| Tool / File | Purpose |
| :--- | :--- |
| **[docker-compose.yml](file:///c:/Users/Nikhi/Downloads/SatQuery%20AI/docker-compose.yml)** | Multi-container orchestration provisioning `satquery-db` (PostgreSQL 16 + PostGIS 3.4) and `satquery-api` (FastAPI). |
| **[backend/Dockerfile](file:///c:/Users/Nikhi/Downloads/SatQuery%20AI/backend/Dockerfile)** | Multi-stage Linux container definition based on `python:3.11-slim` with GDAL binaries and dependencies. |
| **[run_local.bat](file:///c:/Users/Nikhi/Downloads/SatQuery%20AI/run_local.bat)** | Windows batch automation script for booting both the FastAPI backend (`:8000`) and Vite frontend (`:5173`) in one command. |
| **Python Virtual Environment** | Isolated dependencies managed via `.venv` and separated into `requirements-base.txt` and `requirements-ml.txt`. |

---

## 3. Hardware & Execution Profiles

| Profile | Hardware Requirements | Model Execution Mode | Typical Latency |
| :--- | :--- | :--- | :--- |
| **CPU Only (Baseline)** | 4+ Cores CPU, 8 GB RAM | PyTorch CPU, Quantized embeddings, Algorithmic Fusion (IHS/PCA) | Tile: $<15\text{ ms}$<br>Detection: $\approx 250\text{ ms}$<br>VLM Q&A: $\approx 1.8\text{ s}$ |
| **GPU Accelerated (CUDA)** | NVIDIA GPU (>= 6 GB VRAM), CUDA 12+ | PyTorch CUDA, FP16 YOLOv8-OBB, BLIP-VQA | Tile: $<10\text{ ms}$<br>Detection: $\approx 35\text{ ms}$<br>VLM Q&A: $\approx 280\text{ ms}$ |

---

## 4. Key Endpoints & Architecture Map

| Service Route | Handled Capability | Primary Technology |
| :--- | :--- | :--- |
| `GET /images/{id}/tiles/{z}/{x}/{y}.png` | Dynamic Slippy XYZ Web Mercator Tile | `rio-tiler`, `rasterio` |
| `POST /vision/detect` | Oriented Bounding Box Target Detection | `ultralytics` YOLOv8-OBB |
| `POST /vision/classify` | 10-Class Land Cover Categorization | ResNet-50 EuroSAT |
| `POST /vision/fuse` | Sub-50ms Optical-SAR Image Fusion | IHS & PCA, `numpy`, `opencv` |
| `POST /change/detect` | Bi-Temporal Siamese Change Delineation | Siamese U-Net, `rasterio.warp`, `shapely` |
| `POST /query/parse` | Natural Language Intent & Entity Extraction | `sentence-transformers` (`all-MiniLM-L6-v2`) |
| `POST /vlm/ask` | Grounded Spatial Visual Question Answering | Salesforce BLIP-VQA, Hugging Face |
| `POST /gis/measure` | Mathematically Verified UTM Equal-Area Metrics | `pyproj` (UTM), `shapely 2.0` (GEOS) |
| `POST /evidence/generate` | Cryptographic SHA-256 Evidence Packaging & PDF | `reportlab`, `hashlib`, GeoJSON |
| `POST /reliability/verify` | NLI Fact-Checking & Hallucination Guard | Directional NLI, Audit Table (`audit_logs`) |
| `POST /stac/search` & `/stac/ingest` | Multi-Source Satellite Imagery Ingestion | STAC API Client, `httpx`, `rasterio` |
