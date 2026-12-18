import os
from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = os.getenv("DATABASE_URL", "postgresql://satquery:satquery@localhost:5432/satquery")
    data_dir: str = os.getenv("DATA_DIR", str(Path(__file__).resolve().parents[3] / "data"))
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000", "*"]

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()

# Render/Heroku provide "postgres://", which SQLAlchemy 2.x no longer accepts.
if settings.database_url.startswith("postgres://"):
    settings.database_url = settings.database_url.replace("postgres://", "postgresql://", 1)

# Ensure local data directory exists
os.makedirs(settings.data_dir, exist_ok=True)
