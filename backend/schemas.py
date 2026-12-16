"""Pydantic v2 request and response schemas for BorrowLoop."""

from datetime import date, datetime
import re
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

CategoryType = Literal["Books", "Calculators", "Sports", "Tools", "Electronics"]
ConditionType = Literal["Like New", "Good", "Fair"]
ItemStatusType = Literal["AVAILABLE", "RESERVED", "BORROWED", "MAINTENANCE"]
RequestStatusType = Literal[
    "PENDING", "APPROVED", "REJECTED", "ACTIVE", "RETURNED", "CANCELLED"
]
ReturnConditionType = Literal["GOOD", "DAMAGED"]
ComplaintCategoryType = Literal[
    "Damaged Item", "Late Return", "No-Show", "Misbehavior", "Other"
]

_USERNAME_RE = re.compile(r"^[a-z0-9_]{3,24}$")


def _strip_non_empty(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} cannot be empty")
    return cleaned


def _normalize_optional_str(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


def _validate_media_path(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if (
        not cleaned.startswith("/uploads/")
        or ".." in cleaned
        or "\\" in cleaned
        or any(ch.isspace() for ch in cleaned)
    ):
        raise ValueError("Invalid media path")
    return cleaned


class UserRegister(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=72)
    hostel_block: str = Field(min_length=1, max_length=80)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_non_empty(v, "name")

    @field_validator("hostel_block")
    @classmethod
    def validate_hostel_block(cls, v: str) -> str:
        return _strip_non_empty(v, "hostel_block")


class UserLogin(BaseModel):
    email: str = Field(min_length=1)
    password: str = Field(min_length=1)


class OwnerPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    username: Optional[str] = None
    avatar_url: Optional[str] = None
    hostel_block: str
    show_karma: bool = True
    karma_score: Optional[int] = None
    is_restricted: bool = False


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    username: Optional[str] = None
    email: str
    hostel_block: str
    avatar_url: Optional[str] = None
    phone: Optional[str] = None
    show_phone: bool = False
    address: Optional[str] = None
    college: Optional[str] = None
    bio: Optional[str] = None
    show_karma: bool = True
    karma_score: int


class PublicUserProfile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    username: Optional[str] = None
    avatar_url: Optional[str] = None
    hostel_block: str
    college: Optional[str] = None
    address: Optional[str] = None
    bio: Optional[str] = None
    show_phone: bool
    phone: Optional[str] = None
    show_karma: bool
    karma_score: Optional[int] = None
    is_restricted: bool
    items_count: int
    avg_rating: Optional[float] = None
    complaints_count: int


class UserProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    username: Optional[str] = Field(default=None, max_length=30)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(default=None, max_length=25)
    show_phone: Optional[bool] = None
    hostel_block: Optional[str] = Field(default=None, min_length=1, max_length=80)
    address: Optional[str] = Field(default=None, max_length=200)
    college: Optional[str] = Field(default=None, max_length=120)
    bio: Optional[str] = Field(default=None, max_length=300)
    avatar_url: Optional[str] = Field(default=None, max_length=500)
    show_karma: Optional[bool] = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return _strip_non_empty(v, "name")

    @field_validator("hostel_block")
    @classmethod
    def validate_hostel_block(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return _strip_non_empty(v, "hostel_block")

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if cleaned.startswith("@"):
            cleaned = cleaned[1:].strip()
        cleaned = cleaned.lower()
        if not cleaned:
            return None
        if not _USERNAME_RE.match(cleaned):
            raise ValueError(
                "Username must be 3-24 characters using lowercase letters, numbers, or underscores"
            )
        return cleaned

    @field_validator("phone", "address", "college", "bio")
    @classmethod
    def normalize_optional_fields(cls, v: Optional[str]) -> Optional[str]:
        return _normalize_optional_str(v)

    @field_validator("avatar_url")
    @classmethod
    def validate_avatar_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_media_path(v)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ItemCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(min_length=1, max_length=1000)
    category: CategoryType
    condition: ConditionType
    image_url: Optional[str] = Field(default=None, max_length=500)

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        return _strip_non_empty(v, "title")

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str) -> str:
        return _strip_non_empty(v, "description")

    @field_validator("image_url")
    @classmethod
    def validate_image_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_media_path(v)


class ItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    title: str
    description: str
    category: str
    condition: str
    status: str
    image_url: Optional[str] = None
    owner: OwnerPublic
    created_at: datetime
    karma_awarded: Optional[int] = None


class ImageUploadOut(BaseModel):
    image_url: str
    format: str


class BorrowRequestCreate(BaseModel):
    start_date: date
    end_date: date
    purpose: str = Field(min_length=1, max_length=500)

    @field_validator("purpose")
    @classmethod
    def validate_purpose(cls, v: str) -> str:
        return _strip_non_empty(v, "purpose")


class HandoverConfirm(BaseModel):
    otp: str = Field(min_length=1, max_length=12)

    @field_validator("otp")
    @classmethod
    def validate_otp(cls, v: str) -> str:
        return _strip_non_empty(v, "otp")


class ReturnConfirm(BaseModel):
    return_condition: ReturnConditionType = "GOOD"
    damage_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("damage_note")
    @classmethod
    def normalize_damage_note(cls, v: Optional[str]) -> Optional[str]:
        return _normalize_optional_str(v)


class DisputeCreate(BaseModel):
    reason: str = Field(min_length=5, max_length=500)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 5:
            raise ValueError("Dispute reason must be at least 5 characters")
        return cleaned


class BorrowRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    item_id: int
    borrower_id: int
    start_date: date
    end_date: date
    purpose: str
    status: str
    handover_otp: Optional[str] = None
    returned_at: Optional[datetime] = None
    return_condition: Optional[str] = None
    damage_note: Optional[str] = None
    is_disputed: bool = False
    dispute_reason: Optional[str] = None
    created_at: datetime
    item: Optional[ItemOut] = None
    borrower: Optional[UserOut] = None


class KarmaLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    delta: int
    reason: str
    created_at: datetime


class DashboardOut(BaseModel):
    user: UserOut
    karma_logs: list[KarmaLogOut]
    my_items: list[ItemOut]
    incoming_requests: list[BorrowRequestOut]
    my_requests: list[BorrowRequestOut]


class ComplaintUserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    username: Optional[str] = None
    avatar_url: Optional[str] = None
    hostel_block: str


class ComplaintCreate(BaseModel):
    target_username: str = Field(min_length=1, max_length=40)
    rating: int = Field(ge=1, le=5)
    category: ComplaintCategoryType
    description: str = Field(min_length=10, max_length=1000)
    proof_image_url: Optional[str] = Field(default=None, max_length=500)

    @field_validator("target_username")
    @classmethod
    def validate_target_username(cls, v: str) -> str:
        cleaned = v.strip()
        if cleaned.startswith("@"):
            cleaned = cleaned[1:].strip()
        cleaned = cleaned.lower()
        if not cleaned:
            raise ValueError("Target @username cannot be empty")
        return cleaned

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 10:
            raise ValueError("Complaint description must be at least 10 characters")
        return cleaned

    @field_validator("proof_image_url")
    @classmethod
    def validate_proof_image_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_media_path(v)


class ComplaintOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    reporter: ComplaintUserSummary
    reported_user: ComplaintUserSummary
    rating: int
    category: str
    description: str
    proof_image_url: Optional[str] = None
    has_prior_transaction: bool
    status: str
    created_at: datetime


class ComplaintsListOut(BaseModel):
    filed_by_me: list[ComplaintOut]
    against_me: list[ComplaintOut]
