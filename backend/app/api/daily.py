import secrets
import string
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Body, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from app.core.security import get_db, get_current_user, hash_password, verify_password, create_access_token
from app.models.user import User
from app.models.project import Project
from app.models.daily import DailyClaim, ReferralCode, PointTransaction, LeaderboardEntry
from app.schemas.schemas import DailyClaim, ReferralCode as ReferralCodeSchema
from app.core.config import settings

router = APIRouter(prefix="/api/daily", tags=["daily"])


def generate_referral_code(length: int = 8) -> str:
    """Generate a unique referral code."""
    chars = string.ascii_uppercase + string.digits
    code = ''.join(secrets.choice(chars) for _ in range(length))
    return code


@router.post("/claim", response_model=DailyClaim)
def claim_daily(points: int = 1, db: Session = Depends(get_db)):
    """Claim daily points reward."""
    claim = DailyClaim(
        reward_days=points,
        claimed_at=datetime.utcnow()
    )
    db.add(claim)
    db.commit()
    db.refresh(claim)
    return claim


@router.post("/referral/generate", response_model=ReferralCodeSchema)
def generate_referral(user_id: int = Query(...), db: Session = Depends(get_db)):
    """Generate a unique referral code for a user."""
    from app.models.daily import ReferralCode as RC

    # Check if user already has an active referral code
    existing = db.query(RC).filter(
        RC.user_id == user_id,
        RC.is_active == True
    ).first()

    if existing:
        # Return existing code with all required fields
        return {
            "id": existing.id,
            "user_id": existing.user_id,
            "code": existing.code,
            "used_by": existing.used_by,
            "reward_days": existing.reward_days,
            "created_at": existing.created_at,
            "is_active": existing.is_active
        }

    # Generate new code
    code = generate_referral_code()

    # Make sure it's unique
    while db.query(RC).filter(RC.code == code).first():
        code = generate_referral_code()

    referral = RC(
        user_id=user_id,
        code=code,
        reward_days=7,
        is_active=True
    )
    db.add(referral)
    db.commit()
    db.refresh(referral)

    # Return with all required fields
    return {
        "id": referral.id,
        "user_id": referral.user_id,
        "code": referral.code,
        "used_by": referral.used_by,
        "reward_days": referral.reward_days,
        "created_at": referral.created_at,
        "is_active": referral.is_active
    }


@router.post("/referral/validate/{code}", response_model=dict)
def validate_referral(code: str, user_id: int = Query(...), db: Session = Depends(get_db)):
    """Validate a referral code and reward the referrer."""
    from app.models.daily import ReferralCode as RC
    from app.models.daily import LeaderboardEntry as LE
    from app.models.daily import PointTransaction as PT

    referral = db.query(RC).filter(
        RC.code == code,
        RC.is_active == True
    ).first()

    if not referral:
        raise HTTPException(status_code=400, detail="Invalid or expired referral code")

    if referral.used_by is not None:
        raise HTTPException(status_code=400, detail="This referral code has already been used")

    # Mark as used
    referral.used_by = user_id
    db.commit()
    db.refresh(referral)

    # Reward the referrer
    leaderboard = db.query(LE).filter(LE.user_id == referral.user_id).first()

    if not leaderboard:
        leaderboard = LE(user_id=referral.user_id, points=7, referral_count=1)
        db.add(leaderboard)
    else:
        leaderboard.points = (leaderboard.points or 0) + 7
        leaderboard.referral_count = (leaderboard.referral_count or 0) + 1
        db.add(leaderboard)

    # Add transaction record
    transaction = PT(
        from_user_id=None,
        to_user_id=referral.user_id,
        amount=7,
        description=f"Referral reward for code {code}",
        transaction_type="referral"
    )
    db.add(transaction)

    db.commit()

    return {
        "ok": True,
        "referrer_reward": 7,
        "new_user_reward": 0,
        "referral_code": referral.code,
        "referral_id": referral.id
    }


@router.get("/points/history", response_model=list)
def points_history(db: Session = Depends(get_db)):
    """Get point transaction history."""
    from app.models.daily import PointTransaction as PT
    transactions = db.query(PT).order_by(PT.created_at.desc()).all()
    return [
        {
            "id": t.id,
            "from_user_id": t.from_user_id,
            "to_user_id": t.to_user_id,
            "amount": t.amount,
            "description": t.description,
            "created_at": t.created_at,
            "transaction_type": t.transaction_type
        }
        for t in transactions
    ]


@router.get("/leaderboard", response_model=list)
def leaderboard(period: str = "all_time", db: Session = Depends(get_db)):
    """Get leaderboard entries."""
    from app.models.daily import LeaderboardEntry as LE
    entries = db.query(LE).order_by(LE.points.desc()).limit(50).all()
    return [
        {
            "id": e.id,
            "user_id": e.user_id,
            "points": e.points or 0,
            "referral_count": e.referral_count or 0,
            "period": e.period or "all_time"
        }
        for e in entries
    ]


@router.get("/my-status")
def my_status(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Get user's daily claim status and referral info."""
    from app.models.daily import DailyClaim as DC, ReferralCode as RC, PointTransaction as PT, LeaderboardEntry as LE

    # Daily claim status
    daily_claimable = True

    # Referral info
    referral = db.query(RC).filter(RC.user_id == user.id, RC.is_active == True).first()
    referral_code = referral.code if referral else None
    referral_earnings = (referral.reward_days if referral else 0)

    # Points total
    total_points = sum(t.amount for t in db.query(PT).filter(PT.to_user_id == user.id).all()) if user.id else 0

    # Subscription info
    from datetime import datetime, timezone, timedelta
    now = datetime.now(timezone.utc)
    if user.duration_days is not None:
        created = user.created_at or now
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        elif now.tzinfo is None:
            now = now.replace(tzinfo=timezone.utc)
        expires_at = created + timedelta(days=user.duration_days)
        remaining = max((expires_at - now).days, 0)
        is_expired = remaining < 0
    else:
        expires_at = None
        remaining = None
        is_expired = False

    # Project quota
    used_projects = db.query(Project).filter(Project.owner_id == user.id).count()

    # Leaderboard
    leaderboard = db.query(LE).filter(LE.user_id == user.id).first()

    return {
        "daily_claimable": daily_claimable,
        "referral_code": referral_code,
        "referral_earnings": referral_earnings,
        "total_points": total_points,
        "expires_at": expires_at,
        "remaining_days": remaining,
        "is_expired": is_expired,
        "max_projects": user.max_projects,
        "used_projects": used_projects,
        "leaderboard_points": leaderboard.points if leaderboard else 0,
        "leaderboard_referral_count": leaderboard.referral_count if leaderboard else 0,
    }
