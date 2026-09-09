"""
SatQuery AI - City Datasets Ingestion Script
Scans data/{City}/ directories, extracts raster metadata, cleans legacy corrupt records,
and populates satquery.db with properly tagged city and modality metadata.
"""

import os
import uuid
from pathlib import Path
from datetime import datetime, timezone
import rasterio
from sqlalchemy.orm import Session

# Setup backend app path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import settings
from app.core.db import SessionLocal, engine, Base
from app.models.image import ImageMetadata

# Ensure table schema has newest columns
try:
    with engine.connect() as conn:
        from sqlalchemy import text
        # Add city and image_type columns if not present
        try:
            conn.execute(text("ALTER TABLE images ADD COLUMN city VARCHAR(100)"))
            conn.commit()
        except Exception:
            pass
        try:
            conn.execute(text("ALTER TABLE images ADD COLUMN image_type VARCHAR(50)"))
            conn.commit()
        except Exception:
            pass
except Exception as e:
    print(f"Table migration notice: {e}")


def ingest_city_datasets():
    db: Session = SessionLocal()
    data_dir = Path(settings.data_dir)
    print(f"Scanning city datasets in {data_dir}...")

    # 1. Clean up legacy 0-byte corrupt records
    corrupt_records = db.query(ImageMetadata).filter(
        (ImageMetadata.filesize == 0) | (ImageMetadata.width == 0)
    ).all()
    if corrupt_records:
        for cr in corrupt_records:
            print(f"  [CLEANUP] Removing corrupt/0-byte record: {cr.filename} ({cr.id})")
            db.delete(cr)
        db.commit()

    city_folders = [
        "Tokyo", "Dubai", "New_York", "Paris", "Cairo", "Sydney", "Mumbai", "Delhi"
    ]

    total_ingested = 0
    for city in city_folders:
        folder = data_dir / city
        if not folder.exists():
            continue

        for tif_file in folder.glob("*.tif"):
            # Check if file is non-empty
            if tif_file.stat().st_size == 0:
                continue

            fname = tif_file.name
            # Format clean user-facing title
            city_display = city.replace("_", " ")
            if "optical" in fname:
                display_name = f"{city_display} - Sentinel-2 Optical (RGB+NIR)"
                img_type = "optical"
            elif "sar" in fname:
                display_name = f"{city_display} - Sentinel-1 SAR Radar (VV)"
                img_type = "sar"
            elif "ndvi" in fname:
                display_name = f"{city_display} - NDVI Vegetation Analysis"
                img_type = "ndvi"
            else:
                display_name = f"{city_display} - {fname}"
                img_type = "optical"

            # Check if already registered
            existing = db.query(ImageMetadata).filter(
                ImageMetadata.file_path == str(tif_file.resolve())
            ).first()

            # Read spatial parameters via rasterio
            try:
                with rasterio.open(str(tif_file)) as src:
                    w, h = src.width, src.height
                    b_count = src.count
                    dtypes = [str(d) for d in src.dtypes]
                    bounds_wgs84 = [src.bounds.left, src.bounds.bottom, src.bounds.right, src.bounds.top]
                    crs_str = "EPSG:4326"
                    res_x = float(src.res[0])
                    res_y = float(src.res[1])
            except Exception as e:
                print(f"  [SKIP] Could not read {tif_file}: {e}")
                continue

            if existing:
                existing.filename = display_name
                existing.city = city_display
                existing.image_type = img_type
                existing.bounds = bounds_wgs84
                existing.crs = crs_str
                existing.width = w
                existing.height = h
                existing.band_count = b_count
                existing.dtypes = dtypes
                existing.filesize = tif_file.stat().st_size
                print(f"  [UPDATED] {display_name}")
            else:
                new_img = ImageMetadata(
                    id=str(uuid.uuid4()),
                    filename=display_name,
                    file_path=str(tif_file.resolve()),
                    filesize=tif_file.stat().st_size,
                    crs=crs_str,
                    bounds=bounds_wgs84,
                    width=w,
                    height=h,
                    resolution_x=res_x,
                    resolution_y=res_y,
                    band_count=b_count,
                    dtypes=dtypes,
                    city=city_display,
                    image_type=img_type,
                    created_at=datetime.now(timezone.utc)
                )
                db.add(new_img)
                print(f"  [INGESTED] {display_name} -> ID: {new_img.id[:8]}... (City: {city_display}, Type: {img_type})")
                total_ingested += 1

    db.commit()
    db.close()
    print(f"\nIngestion completed! Added {total_ingested} city satellite products to SatQuery database.")


if __name__ == "__main__":
    ingest_city_datasets()
