from sqlalchemy import Column, Integer, String, Boolean, DateTime, Text, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from .store import StorePurchase, VIPSubscription
from .db import Base

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)  # generated handle for password-only auth
    email = Column(String(255), index=True, nullable=True)  # optional, for password-only auth email is not required
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default="user", nullable=False)  # user | admin
    is_active = Column(Boolean, default=True)
    is_suspended = Column(Boolean, default=False)
    max_projects = Column(Integer, default=5)
    max_cpu_percent = Column(Integer, default=80)
    max_ram_mb = Column(Integer, default=512)
    max_disk_mb = Column(Integer, default=1024)
    points = Column(Integer, default=0, nullable=False)
    duration_days = Column(Integer, nullable=True)  # subscription duration in days
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships for store and VIP system
    purchases = relationship("StorePurchase", back_populates="user", cascade="all, delete-orphan")
    vip_subscription = relationship("VIPSubscription", back_populates="user", uselist=False, cascade="all, delete-orphan")

class SessionToken(Base):
    __tablename__ = "session_tokens"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    jti = Column(String(64), unique=True, index=True, nullable=False)
    revoked = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    expires_at = Column(DateTime(timezone=True), nullable=True)
    user_agent = Column(String(255), nullable=True)
    ip_address = Column(String(64), nullable=True)

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action = Column(String(100), nullable=False)
    detail = Column(Text, nullable=True)
    ip_address = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
