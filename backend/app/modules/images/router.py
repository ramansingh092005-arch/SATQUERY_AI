import io
import os
import uuid
import logging
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, Response
from sqlalchemy.orm import Session
import rasterio
from rasterio.warp import transform_bounds
from PIL import Image as PILImage

from app.core.config import settings
from app.core.db import get_db
from app.models.image import ImageMetadata

logger = logging.getLogger("satquery.images")

router = APIRouter(prefix="/images", tags=["images"])

# 1x1 transparent PNG for empty tiles
TRANSPARENT_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc`\x00\x00\x00"
    b"\x02\x00\x01H\xaf\xa4q\x00\x00\x00\x00IEND\xaeB`\x82"
)


@router.post("/upload")
async def upload_image(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """
    Phase 1: Ingests a georeferenced raster file (GeoTIFF / TIFF).
    Extracts spatial metadata (CRS, bounds in WGS84, resolution, band count) via rasterio,
    stores the raw file in DATA_DIR, and persists metadata record to the database.
    """
    ext = Path(file.filename or "").suffix.lower()
    if ext not in [".tif", ".tiff", ".geotiff", ".png", ".jpg", ".jpeg"]:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext}'. Please upload a GeoTIFF (.tif, .tiff)."
        )

    image_id = str(uuid.uuid4())
    filename = file.filename or f"image_{image_id}.tif"
    safe_filename = f"{image_id}_{Path(filename).name}"
    save_path = Path(settings.data_dir) / safe_filename

    # Save uploaded file
    file_bytes = await file.read()
    filesize = len(file_bytes)
    with open(save_path, "wb") as f:
        f.write(file_bytes)

    # Inspect raster metadata using rasterio
    crs_str = "EPSG:4326"
    bounds_wgs84 = None
    width = 0
    height = 0
    res_x, res_y = None, None
    band_count = 1
    dtypes = []

    try:
        with rasterio.open(save_path) as src:
            width = src.width
            height = src.height
            band_count = src.count
            dtypes = [str(d) for d in src.dtypes]
            res_x, res_y = float(src.res[0]), float(src.res[1])

            if src.crs:
                crs_str = src.crs.to_string()
                try:
                    # Reproject bounds to WGS84 (EPSG:4326) for standardized web map display
                    b = src.bounds
                    wgs_bounds = transform_bounds(src.crs, "EPSG:4326", b.left, b.bottom, b.right, b.top)
                    bounds_wgs84 = [wgs_bounds[0], wgs_bounds[1], wgs_bounds[2], wgs_bounds[3]]
                except Exception as e:
                    logger.warning(f"Failed to reproject bounds to WGS84: {e}")
                    bounds_wgs84 = [src.bounds.left, src.bounds.bottom, src.bounds.right, src.bounds.top]
            else:
                bounds_wgs84 = [src.bounds.left, src.bounds.bottom, src.bounds.right, src.bounds.top]

    except Exception as e:
        logger.warning(f"Rasterio read warning for {filename}: {e}. Treating as standard raster.")
        try:
            with PILImage.open(save_path) as pil_img:
                width, height = pil_img.size
                band_count = len(pil_img.getbands())
                dtypes = [str(pil_img.mode)]
        except Exception:
            pass

    # Save metadata record to DB
    image_record = ImageMetadata(
        id=image_id,
        filename=filename,
        file_path=str(save_path),
        filesize=filesize,
        crs=crs_str,
        bounds=bounds_wgs84,
        width=width,
        height=height,
        resolution_x=res_x,
        resolution_y=res_y,
        band_count=band_count,
        dtypes=dtypes
    )
    db.add(image_record)
    db.commit()
    db.refresh(image_record)

    return image_record.to_dict()


@router.get("/")
async def list_images(db: Session = Depends(get_db)):
    """List all ingested satellite images with metadata."""
    records = db.query(ImageMetadata).order_by(ImageMetadata.created_at.desc()).all()
    return [r.to_dict() for r in records]


@router.get("/{image_id}/metadata")
async def get_metadata(image_id: str, db: Session = Depends(get_db)):
    """Retrieve full geospatial metadata and bounding GeoJSON for a given image."""
    image = db.query(ImageMetadata).filter(ImageMetadata.id == image_id).first()
    if not image:
        raise HTTPException(status_code=404, detail="Image not found")

    result = image.to_dict()
    # Add GeoJSON polygon representation of the bounding box
    if image.bounds and len(image.bounds) == 4:
        minx, miny, maxx, maxy = image.bounds
        result["geojson"] = {
            "type": "Feature",
            "geometry": {
                "type": "Polygon",
                "coordinates": [[
                    [minx, miny],
                    [maxx, miny],
                    [maxx, maxy],
                    [minx, maxy],
                    [minx, miny]
                ]]
            },
            "properties": {
                "id": image.id,
                "filename": image.filename,
                "crs": image.crs,
                "resolution": [image.resolution_x, image.resolution_y]
            }
        }
    return result


@router.get("/{image_id}/tiles/{z}/{x}/{y}.png")
async def get_tile(image_id: str, z: int, x: int, y: int, db: Session = Depends(get_db)):
    """
    Phase 1 dynamic Slippy Map XYZ tile server.
    Uses rio-tiler to dynamically read, reproject, and render the raster tile at (z, x, y).
    """
    image = db.query(ImageMetadata).filter(ImageMetadata.id == image_id).first()
    if not image or not os.path.exists(image.file_path):
        return Response(content=TRANSPARENT_PNG, media_type="image/png")

    try:
        from rio_tiler.io import Reader
        with Reader(image.file_path) as src:
            img = src.tile(x, y, z)
            tile_bytes = img.render(img_format="PNG")
            return Response(
                content=tile_bytes,
                media_type="image/png",
                headers={"Cache-Control": "public, max-age=3600"}
            )
    except Exception as e:
        # Tile out of bounds or empty tile
        return Response(
            content=TRANSPARENT_PNG,
            media_type="image/png",
            headers={"Cache-Control": "public, max-age=300"}
        )


@router.get("/{image_id}/thumbnail")
async def get_thumbnail(image_id: str, max_size: int = 256, db: Session = Depends(get_db)):
    """Generate and return a thumbnail preview of the satellite image."""
    image = db.query(ImageMetadata).filter(ImageMetadata.id == image_id).first()
    if not image or not os.path.exists(image.file_path):
        raise HTTPException(status_code=404, detail="Image not found")

    try:
        from rio_tiler.io import Reader
        with Reader(image.file_path) as src:
            preview = src.preview(max_size=max_size)
            png_bytes = preview.render(img_format="PNG")
            return Response(content=png_bytes, media_type="image/png")
    except Exception:
        # Fallback using PIL
        try:
            with PILImage.open(image.file_path) as pil_img:
                pil_img.thumbnail((max_size, max_size))
                buf = io.BytesIO()
                pil_img.convert("RGB").save(buf, format="PNG")
                return Response(content=buf.getvalue(), media_type="image/png")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Could not generate thumbnail: {e}")


@router.delete("/{image_id}")
async def delete_image(image_id: str, db: Session = Depends(get_db)):
    """Delete an image and its metadata."""
    image = db.query(ImageMetadata).filter(ImageMetadata.id == image_id).first()
    if not image:
        raise HTTPException(status_code=404, detail="Image not found")

    if os.path.exists(image.file_path):
        try:
            os.remove(image.file_path)
        except OSError:
            pass

    db.delete(image)
    db.commit()
    return {"status": "deleted", "id": image_id}
