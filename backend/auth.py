"""JWT authentication and password hashing helpers."""

import os
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt.exceptions import InvalidTokenError
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from database import get_db
from models import User

APP_ENV = (os.getenv("APP_ENV", "development") or "development").strip().lower()
DEFAULT_DEV_SECRET_KEY = "borrowloop-local-dev-jwt-secret-key-2026"
PLACEHOLDER_SECRET_KEY = "replace-with-a-strong-random-jwt-secret"
MIN_PRODUCTION_SECRET_LENGTH = 32
SECRET_KEY = (os.getenv("BORROWLOOP_SECRET_KEY", "") or "").strip() or DEFAULT_DEV_SECRET_KEY
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7


def validate_auth_config() -> None:
    """Fail fast in production when the JWT secret is missing, placeholder, default, or too short."""
    env = (os.getenv("APP_ENV", APP_ENV) or "development").strip().lower()
    secret = (os.getenv("BORROWLOOP_SECRET_KEY", SECRET_KEY) or "").strip()
    if env == "production" and (
        not secret
        or secret in {DEFAULT_DEV_SECRET_KEY, PLACEHOLDER_SECRET_KEY}
        or len(secret) < MIN_PRODUCTION_SECRET_LENGTH
    ):
        raise RuntimeError(
            "BORROWLOOP_SECRET_KEY must be set to a strong non-default secret "
            f"(at least {MIN_PRODUCTION_SECRET_LENGTH} characters) when APP_ENV=production"
        )


validate_auth_config()

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    return pwd_context.verify(plain_password, password_hash)


def create_access_token(
    data: dict,
    expires_delta: Optional[timedelta] = None,
) -> str:
    """Create a signed JWT token with an expiration timestamp."""
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Validate Bearer JWT token and return the authenticated User."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or missing authentication credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise credentials_exception

    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM],
        )
        subject = payload.get("sub")
        if subject is None:
            raise credentials_exception
        user_id = int(subject)
    except (InvalidTokenError, ValueError):
        raise credentials_exception

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise credentials_exception
    return user
