from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.security import get_db, get_current_user
from app.models.project import EnvVar
from app.schemas.schemas import EnvVarCreate, EnvVarOut, EnvVarUpdate
from app.services.project_service import get_project_owned, log_activity

router = APIRouter(prefix="/api/projects/{project_id}/env", tags=["env"])

def _mask(v: EnvVar) -> EnvVarOut:
    # Mask secrets in responses
    val = v.value
    if v.is_secret and val:
        if len(val) <= 4:
            val = "****"
        else:
            val = val[:2] + "*" * min(12, len(val) - 4) + val[-2:]
    return EnvVarOut(id=v.id, project_id=v.project_id, key=v.key, value=val, is_secret=v.is_secret, created_at=v.created_at)

@router.get("", response_model=List[EnvVarOut])
def list_env(project_id: int, reveal: bool = False, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    rows = db.query(EnvVar).filter(EnvVar.project_id == p.id).order_by(EnvVar.key.asc()).all()
    if reveal:
        # only owner/admin can reveal; still return but mark - frontend should use sparingly
        return [EnvVarOut.model_validate(r) for r in rows]
    return [_mask(r) for r in rows]

@router.post("", response_model=EnvVarOut)
def create_env(project_id: int, data: EnvVarCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    key = data.key.strip()
    if not key:
        raise HTTPException(status_code=400, detail="Key required")
    existing = db.query(EnvVar).filter(EnvVar.project_id == p.id, EnvVar.key == key).first()
    if existing:
        raise HTTPException(status_code=400, detail="Key already exists")
    row = EnvVar(project_id=p.id, key=key, value=data.value, is_secret=data.is_secret)
    db.add(row)
    db.commit()
    db.refresh(row)
    log_activity(db, user.id, p.id, "env.create", f"Added env {key}")
    return _mask(row)

@router.patch("/{env_id}", response_model=EnvVarOut)
@router.put("/{env_id}", response_model=EnvVarOut)
def update_env(project_id: int, env_id: int, data: EnvVarUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    row = db.query(EnvVar).filter(EnvVar.id == env_id, EnvVar.project_id == p.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Env var not found")
    if data.value is not None:
        row.value = data.value
    if data.is_secret is not None:
        row.is_secret = data.is_secret
    db.commit()
    db.refresh(row)
    log_activity(db, user.id, p.id, "env.update", f"Updated env {row.key}")
    return _mask(row)

@router.delete("/{env_id}")
def delete_env(project_id: int, env_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    row = db.query(EnvVar).filter(EnvVar.id == env_id, EnvVar.project_id == p.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Env var not found")
    key = row.key
    db.delete(row)
    db.commit()
    log_activity(db, user.id, p.id, "env.delete", f"Deleted env {key}")
    return {"ok": True}
