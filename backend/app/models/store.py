from sqlalchemy import Column, Integer, String, Boolean, DateTime, Text, ForeignKey, Enum as SQLAlchemyEnum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import datetime
from enum import Enum as PythonEnum

from .db import Base

class ProductCategory(PythonEnum):
    """Product categories in the store."""
    HOSTING = "hosting"
    DOMAIN = "domain"
    FEATURE = "feature"
    SUPPORT = "support"
    CUSTOM = "custom"

class VIPTier(PythonEnum):
    """VIP subscription tiers."""
    BASIC = "basic"
    PREMIUM = "premium"
    ELITE = "elite"

class VIPStatus(PythonEnum):
    """VIP subscription status."""
    ACTIVE = "active"
    EXPIRED = "expired"
    CANCELLED = "cancelled"

class StoreProduct(Base):
    __tablename__ = "store_products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False, unique=True)
    description = Column(Text, nullable=True)
    category = Column(SQLAlchemyEnum(ProductCategory), nullable=False, default=ProductCategory.FEATURE)
    price_points = Column(Integer, nullable=False, default=0)  # cost in points
    duration_days = Column(Integer, nullable=True)  # None = permanent, number = days
    is_recurring = Column(Boolean, nullable=False, default=False)
    max_projects = Column(Integer, nullable=True)  # additional projects allowed
    max_cpu_percent = Column(Integer, nullable=True)
    max_ram_mb = Column(Integer, nullable=True)
    max_disk_mb = Column(Integer, nullable=True)
    is_featured = Column(Boolean, nullable=False, default=False)
    is_available = Column(Boolean, nullable=False, default=True)
    sort_order = Column(Integer, nullable=False, default=0)
    extra_metadata = Column(Text, nullable=True)  # JSON extra info
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    purchase_history = relationship("StorePurchase", back_populates="product", cascade="all, delete-orphan")

class StorePurchase(Base):
    __tablename__ = "store_purchases"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    product_id = Column(Integer, ForeignKey("store_products.id", ondelete="CASCADE"), nullable=False)
    points_paid = Column(Integer, nullable=False)
    status = Column(String(20), nullable=False, default="active")  # active, expired, cancelled
    purchased_at = Column(DateTime(timezone=True), server_default=func.now())
    expires_at = Column(DateTime(timezone=True), nullable=True)  # for recurring/subscription products
    activated_at = Column(DateTime(timezone=True), nullable=True)
    order_id = Column(String(100), nullable=True, unique=True)
    extra_metadata = Column(Text, nullable=True)  # JSON extra info

    # Relationships
    user = relationship("User", back_populates="purchases")
    product = relationship("StoreProduct", back_populates="purchase_history")

class VIPSubscription(Base):
    __tablename__ = "vip_subscriptions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    tier = Column(String(20), nullable=False)  # basic, premium, elite - stored as string
    status = Column(String(20), nullable=False, default="active")  # active, expired, cancelled
    started_at = Column(DateTime(timezone=True), server_default=func.now())
    expires_at = Column(DateTime(timezone=True), nullable=True)
    auto_renew = Column(Boolean, nullable=False, default=True)
    points_cost = Column(Integer, nullable=False)  # points paid for this tier
    benefits = Column(Text, nullable=True)  # JSON list of benefits
    auto_renew_status = Column(String(20), nullable=True)  # auto_renewing, grace_period, cancelled
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    user = relationship("User", back_populates="vip_subscription")
