import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, DateTime, Text, JSON
from app.core.db import Base


class ImageMetadata(Base):
    __tablename__ = "images"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    filename = Column(String(255), nullable=False)
    file_path = Column(String(1024), nullable=False)
    filesize = Column(Integer, default=0)
    crs = Column(String(100), nullable=True)
    bounds = Column(JSON, nullable=True)  # [minx, miny, maxx, maxy]
    width = Column(Integer, default=0)
    height = Column(Integer, default=0)
    resolution_x = Column(Float, nullable=True)
    resolution_y = Column(Float, nullable=True)
    band_count = Column(Integer, default=1)
    dtypes = Column(JSON, nullable=True)
    city = Column(String(100), nullable=True)
    image_type = Column(String(50), nullable=True)  # 'optical' | 'sar' | 'ndvi' | 'fusion'
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    def _infer_city(self):
        f = (self.filename or "").lower()
        p = (self.file_path or "").lower()
        for c, name in [
            ("tokyo", "Tokyo"),
            ("dubai", "Dubai"),
            ("new_york", "New York"),
            ("newyork", "New York"),
            ("paris", "Paris"),
            ("cairo", "Cairo"),
            ("sydney", "Sydney"),
            ("mumbai", "Mumbai"),
            ("delhi", "Delhi"),
            ("nagpur", "Nagpur"),
            ("nasik", "Nashik"),
            ("nashik", "Nashik")
        ]:
            if c in f or c in p:
                return name
        if self.bounds and len(self.bounds) == 4:
            west, south, east, north = self.bounds
            cx = (west + east) / 2
            cy = (south + north) / 2
            if 139.0 <= cx <= 140.5 and 35.0 <= cy <= 36.5: return "Tokyo"
            if 54.5 <= cx <= 56.0 and 24.5 <= cy <= 26.0: return "Dubai"
            if -74.5 <= cx <= -73.5 and 40.2 <= cy <= 41.2: return "New York"
            if 2.0 <= cx <= 2.8 and 48.4 <= cy <= 49.2: return "Paris"
            if 30.5 <= cx <= 32.0 and 29.5 <= cy <= 30.5: return "Cairo"
            if 150.5 <= cx <= 152.0 and -34.5 <= cy <= -33.2: return "Sydney"
            if 72.5 <= cx <= 73.5 and 18.5 <= cy <= 19.5: return "Mumbai"
            if 76.5 <= cx <= 77.8 and 28.0 <= cy <= 29.0: return "Delhi"
            if 78.5 <= cx <= 79.5 and 20.8 <= cy <= 21.6: return "Nagpur"
        return "Global"

    def _infer_image_type(self):
        f = (self.filename or "").lower()
        if "ndvi" in f:
            return "ndvi"
        if "sar" in f or "sentinel1" in f or "radar" in f:
            return "sar"
        if "fused" in f or "fusion" in f:
            return "fusion"
        if self.band_count == 1:
            return "sar"
        return "optical"

    def to_dict(self):
        return {
            "id": self.id,
            "filename": self.filename,
            "filesize": self.filesize,
            "crs": self.crs,
            "bounds": self.bounds,
            "width": self.width,
            "height": self.height,
            "resolution": [self.resolution_x, self.resolution_y] if self.resolution_x else None,
            "band_count": self.band_count,
            "dtypes": self.dtypes,
            "city": self.city or self._infer_city(),
            "image_type": self.image_type or self._infer_image_type(),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "tile_url": f"/images/{self.id}/tiles/{{z}}/{{x}}/{{y}}.png",
            "thumbnail_url": f"/images/{self.id}/thumbnail"
        }
