# SatQuery AI — Data Storage Directory

This directory stores satellite raster assets, geospatial metadata databases, and processed intermediate files for the SatQuery AI system.

## Directory Overview

* **Ingested Rasters (`*.tif`, `*.tiff`)**: Raw multi-band georeferenced satellite imagery uploaded via the Phase 1 `/images/upload` API.
  * **Optical Imagery**: Sentinel-2 (L2A RGB/NIR), Landsat, Cartosat, etc.
  * **SAR Imagery**: Sentinel-1 (GRD VV/VH dual-polarization), RISAT, NISAR.
* **Database (`satquery.db`)**: Local SQLite database storing image records, CRS projections, spatial bounds, and resolution parameters (used for lightweight local execution when PostgreSQL is not running).
* **Cache & Previews**: Generated thumbnail previews and Slippy Map tiles rendered dynamically by `rio-tiler`.

> **Note**: Raw imagery (`*.tif`, `*.tiff`) and database binaries (`*.db`) are excluded from git version control to prevent repository bloat.
