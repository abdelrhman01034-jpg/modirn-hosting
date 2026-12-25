import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Body
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from app.core.security import get_db, get_current_user
from app.core.config import settings
from app.models.user import User
from app.models.store import StoreProduct, StorePurchase, VIPSubscription, ProductCategory, VIPTier, VIPStatus
from app.models.project import Project

router = APIRouter(prefix="/api/store", tags=["store"])


class PurchaseRequest(BaseModel):
    product_id: int


class VIPRenewRequest(BaseModel):
    tier: str


class VIPStatusResponse(BaseModel):
    has_vip: bool
    tier: Optional[str] = None
    status: Optional[str] = None
    expires_at: Optional[str] = None
    benefits: Optional[dict] = None
    auto_renew: bool = False
    auto_renew_status: Optional[str] = None


@router.get("/", response_model=List[dict])
def list_products(
    category: Optional[str] = None,
    featured: Optional[bool] = None,
    available: bool = True,
    db: Session = Depends(get_db),
):
    """List store products, filterable by category and feature status."""
    query = db.query(StoreProduct).filter(StoreProduct.is_available == available)
    if category:
        try:
            cat_enum = ProductCategory(category)
            query = query.filter(StoreProduct.category == cat_enum.value)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid category")
    if featured:
        query = query.filter(StoreProduct.is_featured == True)
    products = query.order_by(StoreProduct.sort_order.asc(), StoreProduct.name.asc()).all()
    return [{
        "id": p.id,
        "name": p.name,
        "description": p.description,
        "category": p.category,
        "price_points": p.price_points,
        "duration_days": p.duration_days,
        "is_recurring": p.is_recurring,
        "max_projects": p.max_projects,
        "max_cpu_percent": p.max_cpu_percent,
        "max_ram_mb": p.max_ram_mb,
        "max_disk_mb": p.max_disk_mb,
        "is_featured": p.is_featured,
        "is_available": p.is_available,
    } for p in products]


@router.get("/categories")
def list_categories():
    """List available product categories."""
    return [{"value": c.value, "label": c.name.replace("_", " ").title()}
            for c in ProductCategory]


@router.post("/purchase", status_code=201)
def purchase_product(
    request: PurchaseRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """Purchase a store product using points."""
    product_id = request.product_id

    # Check product exists and is available
    product = db.query(StoreProduct).filter(StoreProduct.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    if not product.is_available:
        raise HTTPException(status_code=400, detail="Product is not available")

    # Check user has enough points
    if user.points < product.price_points:
        raise HTTPException(status_code=400, detail="Insufficient points")

    # Check recurring product limits
    if product.is_recurring:
        existing = db.query(StorePurchase).filter(
            StorePurchase.user_id == user.id,
            StorePurchase.product_id == product_id,
            StorePurchase.status == "active",
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="You already have an active purchase of this product")

    # Create purchase
    from datetime import datetime, timezone, timedelta

    points_to_deduct = product.price_points
    user.points -= points_to_deduct

    purchase = StorePurchase(
        user_id=user.id,
        product_id=product.id,
        points_paid=points_to_deduct,
        status="active",
        order_id=f"order_{user.id}_{product.id}_{int(datetime.now(timezone.utc).timestamp())}",
        extra_metadata=json.dumps({}) if product.duration_days else None,
    )

    # Apply duration if specified
    if product.duration_days:
        purchase.expires_at = datetime.now(timezone.utc) + timedelta(days=product.duration_days)

    db.add(purchase)
    db.commit()
    db.refresh(purchase)

    # Also apply VIP/subscription benefits to user project quotas
    if product.is_recurring and product.duration_days:
        # Extend or set VIP subscription
        vip = db.query(VIPSubscription).filter(VIPSubscription.user_id == user.id).first()
        if vip:
            if vip.expires_at:
                new_expire = max(vip.expires_at, purchase.expires_at)
                vip.expires_at = new_expire
            else:
                vip.expires_at = purchase.expires_at
            vip.points_cost = product.price_points  # Update cost
            vip.benefits = json.dumps({"product": product.name, "duration_days": product.duration_days})
        else:
            vip = VIPSubscription(
                user_id=user.id,
                tier=VIPTier.BASIC.value,  # "basic"
                status=VIPStatus.ACTIVE.value,  # "active"
                points_cost=points_to_deduct,
                benefits=json.dumps({"product": product.name, "duration_days": product.duration_days}),
                auto_renew=True,
                auto_renew_status="auto_renewing",
            )
            db.add(vip)

        # Apply quota enhancements
        if product.max_projects is not None:
            user.max_projects = max(user.max_projects or 5, product.max_projects)
        if product.max_cpu_percent is not None:
            user.max_cpu_percent = max(user.max_cpu_percent or 80, product.max_cpu_percent)
        if product.max_ram_mb is not None:
            user.max_ram_mb = max(user.max_ram_mb or 512, product.max_ram_mb)
        if product.max_disk_mb is not None:
            user.max_disk_mb = max(user.max_disk_mb or 1024, product.max_disk_mb)

    db.commit()

    return {
        "ok": True,
        "purchase_id": purchase.id,
        "product_name": product.name,
        "points_deducted": points_to_deduct,
        "remaining_points": user.points,
        "expires_at": purchase.expires_at,
        "applied_quotas": {
            "max_projects": user.max_projects,
            "max_cpu_percent": user.max_cpu_percent,
            "max_ram_mb": user.max_ram_mb,
            "max_disk_mb": user.max_disk_mb,
        } if any([product.max_projects, product.max_cpu_percent, product.max_ram_mb, product.max_disk_mb]) else None,
    }


@router.get("/my-purchases")
def my_purchases(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """List user's store purchases."""
    purchases = db.query(StorePurchase).filter(StorePurchase.user_id == user.id).order_by(StorePurchase.purchased_at.desc()).all()
    return [{
        "id": p.id,
        "product_name": p.product.name,
        "product_category": p.product.category,
        "price_points": p.points_paid,
        "status": p.status,
        "purchased_at": p.purchased_at,
        "expires_at": p.expires_at,
        "activated_at": p.activated_at,
    } for p in purchases]


@router.get("/vip-status", response_model=VIPStatusResponse)
def vip_status(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Get user's VIP subscription status."""
    from enum import Enum

    vip = db.query(VIPSubscription).filter(VIPSubscription.user_id == user.id).first()
    if not vip:
        return {
            "has_vip": False,
            "tier": None,
            "status": None,
            "expires_at": None,
            "benefits": None,
            "auto_renew": False,
            "auto_renew_status": None,
        }

    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    is_active = vip.status == VIPStatus.ACTIVE.value and (vip.expires_at is None or vip.expires_at > now)

    # Normalize tier value (SQLAlchemy Enum may store lowercase)
    tier_value = vip.tier
    if isinstance(tier_value, str):
        tier_capitalized = tier_value.capitalize()
        # Map lowercase to enum names
        tier_map = {v.value: k for k, v in VIPTier.__members__.items()}
        tier_value = tier_map.get(tier_value.lower(), tier_value)

    return {
        "has_vip": is_active,
        "tier": tier_value,
        "status": vip.status,
        "expires_at": str(vip.expires_at) if vip.expires_at else None,
        "benefits": json.loads(vip.benefits) if vip.benefits else None,
        "auto_renew": vip.auto_renew,
        "auto_renew_status": vip.auto_renew_status,
    }


@router.post("/vip/renew", response_model=dict)
def vip_renew(
    request: VIPRenewRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """Renew or upgrade VIP subscription."""
    from datetime import datetime, timezone, timedelta

    # Get or create VIP subscription
    vip = db.query(VIPSubscription).filter(VIPSubscription.user_id == user.id).first()

    # Normalize tier input
    tier_input = request.tier.lower()
    tier_enum_map = {v.value: k for k, v in VIPTier.__members__.items()}
    tier_enum_name = tier_enum_map.get(tier_input, "basic")
    tier_enum = VIPTier[tier_enum_name]

    # Price points by tier
    tier_prices = {
        VIPTier.BASIC.value: 100,
        VIPTier.PREMIUM.value: 500,
        VIPTier.ELITE.value: 1500,
    }

    price_points = tier_prices.get(tier_enum.value, 100)

    # Check user has enough points
    if user.points < price_points:
        raise HTTPException(status_code=400, detail="Insufficient points")

    user.points -= price_points

    now = datetime.now(timezone.utc)

    if vip:
        # Extend existing subscription
        if vip.expires_at and vip.expires_at > now:
            new_expire = vip.expires_at + timedelta(days=30)  # 30-day extension
        else:
            new_expire = now + timedelta(days=30)
        vip.expires_at = new_expire
        vip.tier = tier_enum.value
        vip.points_cost = price_points
        vip.auto_renew = True
        vip.auto_renew_status = "auto_renewing"
        vip.benefits = json.dumps({"tier": tier_enum.value, "extended": True})
    else:
        # Create new subscription
        vip = VIPSubscription(
            user_id=user.id,
            tier=tier_enum.value,  # "basic", "premium", or "elite"
            status=VIPStatus.ACTIVE.value,  # "active"
            points_cost=price_points,
            benefits=json.dumps({"tier": tier_enum.value, "started": True}),
            auto_renew=True,
            auto_renew_status="auto_renewing",
        )
        db.add(vip)

    # Apply tier benefits to user quotas
    if tier_enum == VIPTier.PREMIUM:
        user.max_projects = max(user.max_projects or 5, 20)
        user.max_cpu_percent = max(user.max_cpu_percent or 80, 120)
        user.max_ram_mb = max(user.max_ram_mb or 512, 2048)
        user.max_disk_mb = max(user.max_disk_mb or 1024, 5120)
    elif tier_enum == VIPTier.ELITE:
        user.max_projects = max(user.max_projects or 5, 50)
        user.max_cpu_percent = max(user.max_cpu_percent or 80, 200)
        user.max_ram_mb = max(user.max_ram_mb or 512, 4096)
        user.max_disk_mb = max(user.max_disk_mb or 1024, 20480)

    db.commit()

    return {
        "ok": True,
        "vip_tier": tier_enum.value,
        "expires_at": vip.expires_at.isoformat() if vip.expires_at else None,
        "remaining_points": user.points,
        "applied_quotas": {
            "max_projects": user.max_projects,
            "max_cpu_percent": user.max_cpu_percent,
            "max_ram_mb": user.max_ram_mb,
            "max_disk_mb": user.max_disk_mb,
        } if tier_enum in [VIPTier.PREMIUM, VIPTier.ELITE] else None,
    }
