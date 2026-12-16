"""FastAPI application entrypoint and REST endpoints for BorrowLoop."""

import io
import logging
import mimetypes
import os
import re
import secrets
import sys
import uuid
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Optional

BACKEND_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = Path(
    os.getenv("BORROWLOOP_UPLOADS_DIR", str(BACKEND_DIR / "uploads"))
).resolve()
SEED_UPLOADS_DIR = UPLOADS_DIR / "seed"
MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024
APP_ENV = (os.getenv("APP_ENV", "development") or "development").strip().lower()
_DEFAULT_CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
CORS_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", _DEFAULT_CORS_ORIGINS).split(",")
    if origin.strip() and origin.strip() != "*"
] or ["http://localhost:5173", "http://127.0.0.1:5173"]

logger = logging.getLogger("borrowloop")

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

mimetypes.add_type("image/webp", ".webp")

from fastapi import (
    Body,
    Depends,
    FastAPI,
    File,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
# pyrefly: ignore[missing-import]
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import and_, func, or_, text
from sqlalchemy.orm import Session, joinedload

from auth import (
    create_access_token,
    get_current_user,
    hash_password,
    validate_auth_config,
    verify_password,
)
from database import Base, SessionLocal, engine, get_db, is_sqlite
from models import BorrowRequest, Complaint, Item, KarmaLog, User
from schemas import (
    AuthResponse,
    BorrowRequestCreate,
    BorrowRequestOut,
    ComplaintCreate,
    ComplaintOut,
    ComplaintsListOut,
    DashboardOut,
    DisputeCreate,
    HandoverConfirm,
    ImageUploadOut,
    ItemCreate,
    ItemOut,
    KarmaLogOut,
    OwnerPublic,
    PublicUserProfile,
    ReturnConfirm,
    UserLogin,
    UserOut,
    UserProfileUpdate,
    UserRegister,
)
from seed import (
    backfill_seed_user_profiles,
    default_image_for_category,
    ensure_seed_images,
    infer_image_for_item,
    seed_database,
)


def _generate_unique_username(
    db: Session,
    base_source: str,
    exclude_user_id: Optional[int] = None,
) -> str:
    """Generate a unique lowercase alphanumeric/underscore username (3-24 chars)."""
    sanitized = re.sub(r"[^a-z0-9_]+", "_", (base_source or "").strip().lower())
    sanitized = re.sub(r"_+", "_", sanitized).strip("_")
    if len(sanitized) < 3:
        sanitized = f"{sanitized or 'user'}_loop"
    base = sanitized[:24].rstrip("_")
    if len(base) < 3:
        base = f"{base or 'usr'}_bl"[:24]

    candidate = base
    suffix = 1
    while True:
        query = db.query(User.id).filter(func.lower(User.username) == candidate)
        if exclude_user_id is not None:
            query = query.filter(User.id != exclude_user_id)
        if query.first() is None:
            return candidate
        suffix_str = str(suffix)
        prefix_limit = max(1, 24 - len(suffix_str))
        candidate = f"{base[:prefix_limit]}{suffix_str}"
        suffix += 1


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Validate config, initialize directories, SQLite tables, migrations, and seed data."""
    validate_auth_config()
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    SEED_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    current_env = (os.getenv("APP_ENV", APP_ENV) or "development").strip().lower()
    migrated_profile_cols = False
    if is_sqlite:
        with engine.begin() as conn:
            user_cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()
            }
            migrated_profile_cols = not {
                "phone",
                "college",
                "address",
                "bio",
            }.issubset(user_cols)
            if "username" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN username VARCHAR"))
            if "avatar_url" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN avatar_url VARCHAR"))
            if "phone" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN phone VARCHAR"))
            if "show_phone" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN show_phone BOOLEAN NOT NULL DEFAULT 0")
                )
            if "address" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN address VARCHAR"))
            if "college" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN college VARCHAR"))
            if "bio" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN bio VARCHAR"))
            if "show_karma" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN show_karma BOOLEAN NOT NULL DEFAULT 1")
                )
            conn.execute(
                text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)")
            )

            item_cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(items)")).fetchall()
            }
            if "image_url" not in item_cols:
                conn.execute(text("ALTER TABLE items ADD COLUMN image_url VARCHAR"))

            cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(borrow_requests)")).fetchall()
            }
            if "return_condition" not in cols:
                conn.execute(text("ALTER TABLE borrow_requests ADD COLUMN return_condition VARCHAR"))
            if "damage_note" not in cols:
                conn.execute(text("ALTER TABLE borrow_requests ADD COLUMN damage_note VARCHAR"))
            if "is_disputed" not in cols:
                conn.execute(
                    text(
                        "ALTER TABLE borrow_requests ADD COLUMN is_disputed BOOLEAN NOT NULL DEFAULT 0"
                    )
                )
            if "dispute_reason" not in cols:
                conn.execute(text("ALTER TABLE borrow_requests ADD COLUMN dispute_reason VARCHAR"))

    ensure_seed_images()
    db = SessionLocal()
    try:
        if is_sqlite:
            users_missing_username = (
                db.query(User)
                .filter(or_(User.username.is_(None), func.trim(User.username) == ""))
                .order_by(User.id.asc())
                .all()
            )
            if users_missing_username:
                for existing_user in users_missing_username:
                    source = (
                        existing_user.email.split("@")[0]
                        if existing_user.email and "@" in existing_user.email
                        else existing_user.name
                    )
                    existing_user.username = _generate_unique_username(
                        db,
                        source,
                        exclude_user_id=existing_user.id,
                    )
                    db.flush()
                db.commit()

            if migrated_profile_cols:
                backfill_seed_user_profiles(db)

        if current_env != "production":
            seed_database(db)
        missing_image_items = (
            db.query(Item)
            .filter(or_(Item.image_url.is_(None), func.trim(Item.image_url) == ""))
            .all()
        )
        if missing_image_items:
            for existing_item in missing_image_items:
                existing_item.image_url = infer_image_for_item(
                    existing_item.title,
                    existing_item.category,
                )
            db.commit()
    finally:
        db.close()
    yield


app = FastAPI(title="BorrowLoop API", version="1.0.0", lifespan=lifespan)

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
SEED_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Attach baseline defensive HTTP security headers to every response."""
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Prevent raw Python tracebacks from leaking on unexpected server errors."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error"},
    )


def _is_demo_login_enabled() -> bool:
    """Resolve ENABLE_DEMO_LOGIN flag (true in dev by default, false in production)."""
    raw = os.getenv("ENABLE_DEMO_LOGIN")
    if raw is not None and raw.strip() != "":
        return raw.strip().lower() in {"1", "true", "yes", "on"}
    env = (os.getenv("APP_ENV", APP_ENV) or "development").strip().lower()
    return env != "production"


@app.get("/api/health")
def health_check(db: Session = Depends(get_db)):
    """Verify database connectivity and report runtime environment."""
    current_env = (os.getenv("APP_ENV", APP_ENV) or "development").strip().lower()
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ok", "env": current_env, "db": "connected"}
    except Exception:
        logger.exception("Health check database ping failed")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "error", "env": current_env, "db": "unavailable"},
        )


def _serialize_owner(user: User) -> OwnerPublic:
    """Serialize an owner while enforcing show_karma and the <40 Karma guardrail."""
    is_restricted = user.karma_score < 40
    return OwnerPublic(
        id=user.id,
        name=user.name,
        username=user.username,
        avatar_url=user.avatar_url,
        hostel_block=user.hostel_block,
        show_karma=bool(user.show_karma),
        karma_score=user.karma_score if (user.show_karma or is_restricted) else None,
        is_restricted=is_restricted,
    )


def _serialize_item(
    item: Item,
    *,
    karma_awarded: Optional[int] = None,
) -> ItemOut:
    """Serialize an Item using privacy-aware owner serialization."""
    return ItemOut(
        id=item.id,
        owner_id=item.owner_id,
        title=item.title,
        description=item.description,
        category=item.category,
        condition=item.condition,
        status=item.status,
        image_url=item.image_url,
        owner=_serialize_owner(item.owner),
        created_at=item.created_at,
        karma_awarded=karma_awarded,
    )


def _serialize_user_safe(user: User) -> UserOut:
    """Serialize UserOut while masking private phone when show_phone is False."""
    user_out = UserOut.model_validate(user)
    if not user.show_phone:
        user_out = user_out.model_copy(update={"phone": None})
    return user_out


def _serialize_request(
    req: BorrowRequest,
    *,
    include_otp: bool,
) -> BorrowRequestOut:
    """Build BorrowRequestOut without mutating the SQLAlchemy model instance."""
    item_out = _serialize_item(req.item) if req.item is not None else None
    borrower_out = (
        _serialize_user_safe(req.borrower) if req.borrower is not None else None
    )

    return BorrowRequestOut(
        id=req.id,
        item_id=req.item_id,
        borrower_id=req.borrower_id,
        start_date=req.start_date,
        end_date=req.end_date,
        purpose=req.purpose,
        status=req.status,
        handover_otp=req.handover_otp if include_otp else None,
        returned_at=req.returned_at,
        return_condition=req.return_condition,
        damage_note=req.damage_note,
        is_disputed=bool(req.is_disputed),
        dispute_reason=req.dispute_reason,
        created_at=req.created_at,
        item=item_out,
        borrower=borrower_out,
    )


def _load_request_or_404(db: Session, req_id: int) -> BorrowRequest:
    """Fetch a BorrowRequest with nested item, owner, and borrower, or raise 404."""
    req = (
        db.query(BorrowRequest)
        .options(
            joinedload(BorrowRequest.item).joinedload(Item.owner),
            joinedload(BorrowRequest.borrower),
        )
        .filter(BorrowRequest.id == req_id)
        .first()
    )
    if req is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Borrow request not found",
        )
    return req


@app.post("/api/auth/register", response_model=AuthResponse)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    existing = (
        db.query(User)
        .filter(func.lower(User.email) == normalized_email)
        .first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists",
        )

    generated_username = _generate_unique_username(
        db,
        normalized_email.split("@")[0],
    )
    user = User(
        name=payload.name.strip(),
        username=generated_username,
        email=normalized_email,
        password_hash=hash_password(payload.password),
        hostel_block=payload.hostel_block.strip(),
        karma_score=100,
    )
    db.add(user)
    db.flush()

    db.add(
        KarmaLog(
            user_id=user.id,
            delta=100,
            reason="Welcome bonus",
        )
    )
    db.commit()
    db.refresh(user)

    token = create_access_token({"sub": str(user.id)})
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@app.post("/api/auth/login", response_model=AuthResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = (
        db.query(User)
        .filter(func.lower(User.email) == normalized_email)
        .first()
    )
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    token = create_access_token({"sub": str(user.id)})
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@app.post("/api/auth/demo-login/{user_id}", response_model=AuthResponse)
def demo_login(user_id: int, db: Session = Depends(get_db)):
    if not _is_demo_login_enabled():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo login is disabled in production",
        )
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Demo user not found",
        )

    token = create_access_token({"sub": str(user.id)})
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@app.get("/api/users", response_model=list[OwnerPublic])
def list_users(db: Session = Depends(get_db)):
    users = db.query(User).order_by(User.id.asc()).all()
    return [_serialize_owner(u) for u in users]


@app.get("/api/profile/me", response_model=UserOut)
def get_my_profile(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@app.patch("/api/profile/me", response_model=UserOut)
def update_my_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.username is not None:
        existing_username = (
            db.query(User.id)
            .filter(
                func.lower(User.username) == payload.username,
                User.id != current_user.id,
            )
            .first()
        )
        if existing_username is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username is already taken",
            )

    if payload.email is not None:
        normalized_email = payload.email.strip().lower()
        existing_email = (
            db.query(User.id)
            .filter(
                func.lower(User.email) == normalized_email,
                User.id != current_user.id,
            )
            .first()
        )
        if existing_email is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email is already in use",
            )

    if payload.show_karma is False and current_user.karma_score < 40:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Restricted accounts (<40 Karma) cannot hide their Karma score",
        )

    fields_set = payload.model_fields_set
    if "name" in fields_set and payload.name is not None:
        current_user.name = payload.name
    if "username" in fields_set and payload.username is not None:
        current_user.username = payload.username
    if "email" in fields_set and payload.email is not None:
        current_user.email = payload.email.strip().lower()
    if "hostel_block" in fields_set and payload.hostel_block is not None:
        current_user.hostel_block = payload.hostel_block
    if "show_phone" in fields_set and payload.show_phone is not None:
        current_user.show_phone = payload.show_phone
    if "show_karma" in fields_set and payload.show_karma is not None:
        current_user.show_karma = payload.show_karma

    for optional_field in ("phone", "address", "college", "bio", "avatar_url"):
        if optional_field in fields_set:
            setattr(current_user, optional_field, getattr(payload, optional_field))

    db.commit()
    db.refresh(current_user)
    return UserOut.model_validate(current_user)


@app.get("/api/users/public/{user_id}", response_model=PublicUserProfile)
def get_public_user_profile(user_id: int, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    items_count = (
        db.query(func.count(Item.id))
        .filter(Item.owner_id == user.id)
        .scalar()
        or 0
    )
    complaints_count, raw_avg = (
        db.query(
            func.count(Complaint.id),
            func.avg(Complaint.rating),
        )
        .filter(Complaint.reported_user_id == user.id)
        .one()
    )
    complaints_count = int(complaints_count or 0)
    avg_rating = (
        round(float(raw_avg), 1)
        if complaints_count > 0 and raw_avg is not None
        else None
    )

    is_restricted = user.karma_score < 40
    return PublicUserProfile(
        id=user.id,
        name=user.name,
        username=user.username,
        avatar_url=user.avatar_url,
        hostel_block=user.hostel_block,
        college=user.college,
        address=user.address,
        bio=user.bio,
        show_phone=bool(user.show_phone),
        phone=user.phone if user.show_phone else None,
        show_karma=bool(user.show_karma),
        karma_score=user.karma_score if (user.show_karma or is_restricted) else None,
        is_restricted=is_restricted,
        items_count=int(items_count),
        avg_rating=avg_rating,
        complaints_count=complaints_count,
    )


@app.get("/api/items", response_model=list[ItemOut])
def list_items(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
):
    query = db.query(Item).options(joinedload(Item.owner))

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Item.title.ilike(pattern),
                Item.description.ilike(pattern),
            )
        )

    if category and category.strip() and category.strip().lower() != "all":
        query = query.filter(func.lower(Item.category) == category.strip().lower())

    if status_filter and status_filter.strip() and status_filter.strip().lower() != "all":
        query = query.filter(func.upper(Item.status) == status_filter.strip().upper())

    items = query.order_by(Item.created_at.desc(), Item.id.desc()).all()
    return [_serialize_item(item) for item in items]


@app.post("/api/uploads/image", response_model=ImageUploadOut)
async def upload_item_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    raw = await file.read(MAX_UPLOAD_IMAGE_BYTES + 1)
    if not raw or len(raw) > MAX_UPLOAD_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be between 1 byte and 5 MB",
        )

    try:
        with Image.open(io.BytesIO(raw)) as probe:
            probe.verify()
        with Image.open(io.BytesIO(raw)) as decoded:
            decoded.load()
            transposed = ImageOps.exif_transpose(decoded)
            img = (
                decoded.copy()
                if (transposed is None or transposed is decoded)
                else transposed
            )
    except (
        UnidentifiedImageError,
        OSError,
        Image.DecompressionBombError,
        ValueError,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported or corrupted image file",
        )

    has_alpha = img.mode in ("RGBA", "LA", "PA") or (
        img.mode == "P" and "transparency" in img.info
    )
    if has_alpha:
        rgba = img.convert("RGBA")
        canvas = Image.new("RGB", rgba.size, (248, 250, 252))
        canvas.paste(rgba, mask=rgba.getchannel("A"))
        img = canvas
    elif img.mode != "RGB":
        img = img.convert("RGB")

    img.thumbnail((800, 600), Image.Resampling.LANCZOS)

    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.webp"
    target_path = UPLOADS_DIR / filename
    img.save(target_path, format="WEBP", quality=80, method=6)

    return ImageUploadOut(image_url=f"/uploads/{filename}", format="webp")


@app.post("/api/items", response_model=ItemOut)
def create_item(
    payload: ItemCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    listing_bonus_count = (
        db.query(KarmaLog)
        .filter(
            KarmaLog.user_id == current_user.id,
            KarmaLog.reason.like("Listed item:%"),
        )
        .count()
    )

    resolved_image_url = payload.image_url or default_image_for_category(payload.category)

    item = Item(
        owner_id=current_user.id,
        title=payload.title,
        description=payload.description,
        category=payload.category,
        condition=payload.condition,
        status="AVAILABLE",
        image_url=resolved_image_url,
    )
    db.add(item)

    if listing_bonus_count < 3:
        karma_awarded = 5
        current_user.karma_score += 5
        db.add(
            KarmaLog(
                user_id=current_user.id,
                delta=5,
                reason=f"Listed item: {item.title}",
            )
        )
    else:
        karma_awarded = 0

    db.commit()
    db.refresh(item)
    loaded_item = (
        db.query(Item)
        .options(joinedload(Item.owner))
        .filter(Item.id == item.id)
        .first()
    )
    return _serialize_item(loaded_item or item, karma_awarded=karma_awarded)


@app.delete("/api/items/{item_id}")
def delete_item(
    item_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.query(Item).filter(Item.id == item_id).first()
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Item not found",
        )
    if item.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the item owner can delete this item",
        )
    if item.status not in ("AVAILABLE", "MAINTENANCE"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete an item while it is RESERVED or BORROWED",
        )

    db.delete(item)
    db.commit()
    return {"message": "Item deleted successfully", "id": item_id}


@app.patch("/api/items/{item_id}/mark-available", response_model=ItemOut)
def mark_item_available(
    item_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = (
        db.query(Item)
        .options(joinedload(Item.owner))
        .filter(Item.id == item_id)
        .first()
    )
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Item not found",
        )
    if item.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the item owner can mark this item available",
        )
    if item.status != "MAINTENANCE":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only items in MAINTENANCE status can be marked available",
        )

    item.status = "AVAILABLE"
    db.commit()
    db.refresh(item)
    return _serialize_item(item)


@app.post("/api/items/{item_id}/request", response_model=BorrowRequestOut)
def create_borrow_request(
    item_id: int,
    payload: BorrowRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = (
        db.query(Item)
        .options(joinedload(Item.owner))
        .filter(Item.id == item_id)
        .first()
    )
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Item not found",
        )

    if item.owner_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot request to borrow your own item",
        )

    if current_user.karma_score < 40:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Minimum 40 Karma required to borrow items",
        )

    if item.status != "AVAILABLE":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Item is currently {item.status} and cannot be requested",
        )

    today = date.today()
    if payload.start_date < today:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Start date cannot be in the past",
        )
    if payload.end_date < payload.start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End date cannot be earlier than start date",
        )

    existing_request = (
        db.query(BorrowRequest)
        .filter(
            BorrowRequest.item_id == item.id,
            BorrowRequest.borrower_id == current_user.id,
            BorrowRequest.status.in_(["PENDING", "APPROVED", "ACTIVE"]),
        )
        .first()
    )
    if existing_request is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You already have an active or pending request for this item",
        )

    borrow_request = BorrowRequest(
        item_id=item.id,
        borrower_id=current_user.id,
        start_date=payload.start_date,
        end_date=payload.end_date,
        purpose=payload.purpose,
        status="PENDING",
    )
    db.add(borrow_request)
    db.commit()

    loaded = _load_request_or_404(db, borrow_request.id)
    return _serialize_request(loaded, include_otp=False)


@app.patch("/api/requests/{req_id}/approve", response_model=BorrowRequestOut)
def approve_request(
    req_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = _load_request_or_404(db, req_id)

    if req.item.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the item owner can approve this request",
        )
    if req.status != "PENDING":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PENDING requests can be approved",
        )

    updated_items = (
        db.query(Item)
        .filter(Item.id == req.item_id, Item.status == "AVAILABLE")
        .update({Item.status: "RESERVED"}, synchronize_session=False)
    )
    if updated_items != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Item was just reserved by another request",
        )

    otp = str(1000 + secrets.randbelow(9000))
    updated_reqs = (
        db.query(BorrowRequest)
        .filter(BorrowRequest.id == req.id, BorrowRequest.status == "PENDING")
        .update(
            {BorrowRequest.status: "APPROVED", BorrowRequest.handover_otp: otp},
            synchronize_session=False,
        )
    )
    if updated_reqs != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Request is no longer pending",
        )

    # Atomic single-winner lock: reject all competing PENDING requests on the same item
    (
        db.query(BorrowRequest)
        .filter(
            BorrowRequest.item_id == req.item_id,
            BorrowRequest.id != req.id,
            BorrowRequest.status == "PENDING",
        )
        .update({BorrowRequest.status: "REJECTED"}, synchronize_session=False)
    )

    db.commit()
    db.expire_all()
    loaded = _load_request_or_404(db, req.id)
    return _serialize_request(loaded, include_otp=False)


@app.patch("/api/requests/{req_id}/reject", response_model=BorrowRequestOut)
def reject_request(
    req_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = _load_request_or_404(db, req_id)

    if req.item.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the item owner can reject this request",
        )
    if req.status != "PENDING":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PENDING requests can be rejected",
        )

    req.status = "REJECTED"
    db.commit()
    loaded = _load_request_or_404(db, req.id)
    return _serialize_request(loaded, include_otp=False)


@app.post("/api/requests/{req_id}/cancel", response_model=BorrowRequestOut)
def cancel_request(
    req_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = _load_request_or_404(db, req_id)
    is_borrower = req.borrower_id == current_user.id
    is_owner = req.item.owner_id == current_user.id

    if not (is_borrower or is_owner):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the borrower or item owner can cancel this request",
        )

    if req.status == "PENDING":
        if not is_borrower:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the borrower can cancel a PENDING request (owners can reject instead)",
            )
        updated = (
            db.query(BorrowRequest)
            .filter(BorrowRequest.id == req.id, BorrowRequest.status == "PENDING")
            .update({BorrowRequest.status: "CANCELLED"}, synchronize_session=False)
        )
        if updated != 1:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Request status changed concurrently",
            )
    elif req.status == "APPROVED":
        updated = (
            db.query(BorrowRequest)
            .filter(BorrowRequest.id == req.id, BorrowRequest.status == "APPROVED")
            .update(
                {BorrowRequest.status: "CANCELLED", BorrowRequest.handover_otp: None},
                synchronize_session=False,
            )
        )
        if updated != 1:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Request status changed concurrently",
            )

        (
            db.query(Item)
            .filter(Item.id == req.item_id)
            .update({Item.status: "AVAILABLE"}, synchronize_session=False)
        )
        (
            db.query(User)
            .filter(User.id == current_user.id)
            .update(
                {User.karma_score: User.karma_score - 20},
                synchronize_session=False,
            )
        )
        role_label = "Owner" if is_owner else "Borrower"
        db.add(
            KarmaLog(
                user_id=current_user.id,
                delta=-20,
                reason=f"Post-approval cancellation ({role_label}): {req.item.title}",
            )
        )
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel a request with status {req.status}",
        )

    db.commit()
    db.expire_all()
    loaded = _load_request_or_404(db, req.id)
    return _serialize_request(loaded, include_otp=False)


@app.post("/api/requests/{req_id}/confirm-handover", response_model=BorrowRequestOut)
def confirm_handover(
    req_id: int,
    payload: HandoverConfirm,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = _load_request_or_404(db, req_id)

    if req.item.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the item owner can confirm handover",
        )
    if req.status != "APPROVED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Handover can only be confirmed for APPROVED requests",
        )
    if not req.handover_otp or payload.otp.strip() != req.handover_otp:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid 4-digit handover OTP",
        )

    req.status = "ACTIVE"
    req.item.status = "BORROWED"
    db.commit()
    loaded = _load_request_or_404(db, req.id)
    return _serialize_request(loaded, include_otp=False)


@app.post("/api/requests/{req_id}/confirm-return", response_model=BorrowRequestOut)
def confirm_return(
    req_id: int,
    payload: Optional[ReturnConfirm] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = _load_request_or_404(db, req_id)

    if req.item.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the item owner can confirm item return",
        )
    if req.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only ACTIVE borrows can be marked as returned",
        )

    return_condition = payload.return_condition if payload else "GOOD"
    damage_note = payload.damage_note if payload else None

    if return_condition == "DAMAGED" and (
        damage_note is None or len(damage_note.strip()) < 5
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a short damage note (min 5 chars) when flagging a damaged return",
        )

    updated = (
        db.query(BorrowRequest)
        .filter(BorrowRequest.id == req.id, BorrowRequest.status == "ACTIVE")
        .update(
            {
                BorrowRequest.status: "RETURNED",
                BorrowRequest.returned_at: datetime.now(timezone.utc),
                BorrowRequest.return_condition: return_condition,
                BorrowRequest.damage_note: damage_note,
            },
            synchronize_session=False,
        )
    )
    if updated != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Return was already processed",
        )

    new_item_status = "MAINTENANCE" if return_condition == "DAMAGED" else "AVAILABLE"
    (
        db.query(Item)
        .filter(Item.id == req.item_id)
        .update({Item.status: new_item_status}, synchronize_session=False)
    )

    # Award owner +15 karma for completing the lend
    (
        db.query(User)
        .filter(User.id == req.item.owner_id)
        .update(
            {User.karma_score: User.karma_score + 15},
            synchronize_session=False,
        )
    )
    db.add(
        KarmaLog(
            user_id=req.item.owner_id,
            delta=15,
            reason=f"Lend completed: {req.item.title}",
        )
    )

    if return_condition == "DAMAGED":
        borrower_delta = -30
        borrower_reason = f"Damaged return penalty: {req.item.title}"
        if damage_note:
            borrower_reason = f"{borrower_reason} ({damage_note})"
    else:
        if date.today() <= req.end_date:
            borrower_delta = 10
            borrower_reason = f"On-time return: {req.item.title}"
        else:
            borrower_delta = -20
            borrower_reason = f"Late return penalty: {req.item.title}"

    (
        db.query(User)
        .filter(User.id == req.borrower_id)
        .update(
            {User.karma_score: User.karma_score + borrower_delta},
            synchronize_session=False,
        )
    )
    db.add(
        KarmaLog(
            user_id=req.borrower_id,
            delta=borrower_delta,
            reason=borrower_reason,
        )
    )

    db.commit()
    db.expire_all()
    loaded = _load_request_or_404(db, req.id)
    return _serialize_request(loaded, include_otp=False)


@app.post("/api/requests/{req_id}/dispute", response_model=BorrowRequestOut)
def dispute_return(
    req_id: int,
    payload: DisputeCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = _load_request_or_404(db, req_id)

    if req.borrower_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the borrower can file a dispute for this request",
        )
    if req.status != "RETURNED" or req.return_condition != "DAMAGED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Disputes can only be filed for returned items flagged as damaged",
        )
    if req.is_disputed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A dispute has already been filed for this return",
        )

    req.is_disputed = True
    req.dispute_reason = payload.reason
    db.add(
        KarmaLog(
            user_id=current_user.id,
            delta=0,
            reason=f"Dispute filed for damaged return: {req.item.title}",
        )
    )
    db.commit()
    loaded = _load_request_or_404(db, req.id)
    return _serialize_request(loaded, include_otp=False)


@app.get("/api/dashboard", response_model=DashboardOut)
def get_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    karma_logs = (
        db.query(KarmaLog)
        .filter(KarmaLog.user_id == current_user.id)
        .order_by(KarmaLog.created_at.desc(), KarmaLog.id.desc())
        .all()
    )

    my_items = (
        db.query(Item)
        .options(joinedload(Item.owner))
        .filter(Item.owner_id == current_user.id)
        .order_by(Item.created_at.desc(), Item.id.desc())
        .all()
    )

    incoming_raw = (
        db.query(BorrowRequest)
        .join(Item, BorrowRequest.item_id == Item.id)
        .options(
            joinedload(BorrowRequest.item).joinedload(Item.owner),
            joinedload(BorrowRequest.borrower),
        )
        .filter(Item.owner_id == current_user.id)
        .all()
    )

    status_rank = {
        "PENDING": 0,
        "APPROVED": 1,
        "ACTIVE": 2,
        "RETURNED": 3,
        "REJECTED": 4,
        "CANCELLED": 5,
    }
    incoming_sorted = sorted(
        incoming_raw,
        key=lambda r: (
            status_rank.get(r.status, 99),
            -(r.borrower.karma_score) if r.status == "PENDING" and r.borrower else 0,
            -r.id,
        ),
    )
    incoming_requests = [
        _serialize_request(r, include_otp=False) for r in incoming_sorted
    ]

    my_requests_raw = (
        db.query(BorrowRequest)
        .options(
            joinedload(BorrowRequest.item).joinedload(Item.owner),
            joinedload(BorrowRequest.borrower),
        )
        .filter(BorrowRequest.borrower_id == current_user.id)
        .order_by(BorrowRequest.created_at.desc(), BorrowRequest.id.desc())
        .all()
    )
    my_requests = [
        _serialize_request(r, include_otp=(r.status == "APPROVED"))
        for r in my_requests_raw
    ]

    return DashboardOut(
        user=UserOut.model_validate(current_user),
        karma_logs=[KarmaLogOut.model_validate(log) for log in karma_logs],
        my_items=[_serialize_item(item) for item in my_items],
        incoming_requests=incoming_requests,
        my_requests=my_requests,
    )


@app.post("/api/complaints", response_model=ComplaintOut)
def create_complaint(
    payload: ComplaintCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = (
        db.query(User)
        .filter(func.lower(User.username) == payload.target_username)
        .first()
    )
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No user found with that @username",
        )
    if target.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot file a complaint against yourself",
        )

    has_prior_transaction = (
        db.query(BorrowRequest.id)
        .join(Item, BorrowRequest.item_id == Item.id)
        .filter(
            or_(
                and_(
                    BorrowRequest.borrower_id == current_user.id,
                    Item.owner_id == target.id,
                ),
                and_(
                    BorrowRequest.borrower_id == target.id,
                    Item.owner_id == current_user.id,
                ),
            )
        )
        .first()
        is not None
    )

    complaint = Complaint(
        reporter_id=current_user.id,
        reported_user_id=target.id,
        rating=payload.rating,
        category=payload.category,
        description=payload.description,
        proof_image_url=payload.proof_image_url,
        has_prior_transaction=has_prior_transaction,
        status="OPEN",
    )
    db.add(complaint)
    db.commit()

    loaded = (
        db.query(Complaint)
        .options(
            joinedload(Complaint.reporter),
            joinedload(Complaint.reported_user),
        )
        .filter(Complaint.id == complaint.id)
        .first()
    )
    return ComplaintOut.model_validate(loaded or complaint)


def _load_complaints_by_column(
    db: Session,
    fk_column,
    user_id: int,
) -> list[ComplaintOut]:
    rows = (
        db.query(Complaint)
        .options(
            joinedload(Complaint.reporter),
            joinedload(Complaint.reported_user),
        )
        .filter(fk_column == user_id)
        .order_by(Complaint.created_at.desc(), Complaint.id.desc())
        .all()
    )
    return [ComplaintOut.model_validate(row) for row in rows]


@app.get("/api/complaints", response_model=ComplaintsListOut)
def list_complaints(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ComplaintsListOut(
        filed_by_me=_load_complaints_by_column(
            db, Complaint.reporter_id, current_user.id
        ),
        against_me=_load_complaints_by_column(
            db, Complaint.reported_user_id, current_user.id
        ),
    )
