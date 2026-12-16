"""SQLite database engine, session factory, and Base model setup."""

import os
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("BORROWLOOP_DB_PATH", str(BASE_DIR / "borrowloop.db"))).resolve()
SQLALCHEMY_DATABASE_URL = (
    os.getenv("DATABASE_URL", "").strip() or f"sqlite:///{DB_PATH.as_posix()}"
)

is_sqlite = SQLALCHEMY_DATABASE_URL.startswith("sqlite")
_is_sqlite = is_sqlite
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False} if is_sqlite else {},
)


def _set_sqlite_pragma(dbapi_connection, connection_record):
    """Configure SQLite foreign keys, WAL journaling, sync mode, and busy timeout."""
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA synchronous=NORMAL")
    cursor.execute("PRAGMA busy_timeout=5000")
    cursor.close()


if is_sqlite:
    event.listens_for(engine, "connect")(_set_sqlite_pragma)


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Base declarative class for BorrowLoop ORM models."""


def get_db():
    """FastAPI dependency yielding a scoped SQLAlchemy database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
