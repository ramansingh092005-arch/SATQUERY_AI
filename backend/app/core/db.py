import logging
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.pool import NullPool
from app.core.config import settings

logger = logging.getLogger("satquery.db")

db_url = settings.database_url
connect_args = {}

# Check if PostgreSQL is specified but might not be available
if db_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
    engine = create_engine(db_url, connect_args=connect_args, poolclass=NullPool)
else:
    try:
        engine = create_engine(db_url, pool_pre_ping=True)
        # Test connection
        with engine.connect() as conn:
            pass
        logger.info(f"Connected to database: {db_url}")
    except Exception as e:
        sqlite_fallback = f"sqlite:///{settings.data_dir}/satquery.db"
        logger.warning(
            f"Could not connect to {db_url} ({e}). Falling back to local SQLite at {sqlite_fallback}"
        )
        engine = create_engine(sqlite_fallback, connect_args={"check_same_thread": False}, poolclass=NullPool)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
