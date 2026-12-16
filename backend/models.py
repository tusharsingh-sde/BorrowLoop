"""SQLAlchemy 2.0 typed ORM models for BorrowLoop."""

from datetime import date as date_type, datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


def utc_now() -> datetime:
    """Return the current UTC timestamp."""
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    username: Mapped[Optional[str]] = mapped_column(
        String, unique=True, index=True, nullable=True
    )
    email: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    hostel_block: Mapped[str] = mapped_column(String, nullable=False)
    avatar_url: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    show_phone: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    address: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    college: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    bio: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    show_karma: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    karma_score: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    items: Mapped[list["Item"]] = relationship(
        "Item",
        back_populates="owner",
        cascade="all, delete-orphan",
    )
    borrow_requests: Mapped[list["BorrowRequest"]] = relationship(
        "BorrowRequest",
        back_populates="borrower",
        foreign_keys="BorrowRequest.borrower_id",
        cascade="all, delete-orphan",
    )
    karma_logs: Mapped[list["KarmaLog"]] = relationship(
        "KarmaLog",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    complaints_filed: Mapped[list["Complaint"]] = relationship(
        "Complaint",
        back_populates="reporter",
        foreign_keys="Complaint.reporter_id",
        cascade="all, delete-orphan",
    )
    complaints_received: Mapped[list["Complaint"]] = relationship(
        "Complaint",
        back_populates="reported_user",
        foreign_keys="Complaint.reported_user_id",
        cascade="all, delete-orphan",
    )


class Item(Base):
    __tablename__ = "items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[str] = mapped_column(String, nullable=False)
    category: Mapped[str] = mapped_column(String, nullable=False, index=True)
    condition: Mapped[str] = mapped_column(String, nullable=False)
    status: Mapped[str] = mapped_column(
        String, nullable=False, default="AVAILABLE", index=True
    )
    image_url: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    owner: Mapped["User"] = relationship("User", back_populates="items")
    borrow_requests: Mapped[list["BorrowRequest"]] = relationship(
        "BorrowRequest",
        back_populates="item",
        cascade="all, delete-orphan",
    )


class BorrowRequest(Base):
    __tablename__ = "borrow_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    item_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("items.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    borrower_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    start_date: Mapped[date_type] = mapped_column(Date, nullable=False)
    end_date: Mapped[date_type] = mapped_column(Date, nullable=False)
    purpose: Mapped[str] = mapped_column(String, nullable=False)
    status: Mapped[str] = mapped_column(
        String, nullable=False, default="PENDING", index=True
    )
    handover_otp: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    returned_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    return_condition: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    damage_note: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    is_disputed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    dispute_reason: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    __table_args__ = (
        Index("ix_borrow_requests_item_status", "item_id", "status"),
        Index("ix_borrow_requests_borrower_status", "borrower_id", "status"),
    )

    item: Mapped["Item"] = relationship("Item", back_populates="borrow_requests")
    borrower: Mapped["User"] = relationship(
        "User",
        back_populates="borrow_requests",
        foreign_keys=[borrower_id],
    )


class KarmaLog(Base):
    __tablename__ = "karma_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    delta: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    __table_args__ = (
        Index("ix_karma_logs_user_created", "user_id", "created_at"),
    )

    user: Mapped["User"] = relationship("User", back_populates="karma_logs")


class Complaint(Base):
    __tablename__ = "complaints"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    reporter_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reported_user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    category: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[str] = mapped_column(String, nullable=False)
    proof_image_url: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    has_prior_transaction: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    status: Mapped[str] = mapped_column(String, nullable=False, default="OPEN")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    reporter: Mapped["User"] = relationship(
        "User",
        back_populates="complaints_filed",
        foreign_keys=[reporter_id],
    )
    reported_user: Mapped["User"] = relationship(
        "User",
        back_populates="complaints_received",
        foreign_keys=[reported_user_id],
    )
