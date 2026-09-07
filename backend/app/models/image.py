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
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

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
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "tile_url": f"/images/{self.id}/tiles/{{z}}/{{x}}/{{y}}.png",
            "thumbnail_url": f"/images/{self.id}/thumbnail"
        }
