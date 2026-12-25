import os, shutil, zipfile, mimetypes
from pathlib import Path
from typing import List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.core.security import get_db, get_current_user
from app.core.config import settings
from app.schemas.schemas import FileItem, FileWrite, FilePath, RenameRequest
from app.services.project_service import get_project_owned, log_activity, check_project_storage_limit, project_storage_used_mb, user_storage_used_mb
from app.models.user import User
from app.runtime.manager import project_dir

router = APIRouter(prefix="/api/projects/{project_id}/files", tags=["files"])


def safe_path(project_id: int, rel: str) -> Path:
    base = project_dir(project_id).resolve()
    rel = (rel or ".").replace("\\", "/").lstrip("/")
    target = (base / rel).resolve()
    if not str(target).startswith(str(base)):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target


@router.get("", response_model=List[FileItem])
def list_files(project_id: int, path: str = ".", db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    target = safe_path(p.id, path)
    if not target.exists():
        raise HTTPException(status_code=404, detail="Path not found")
    if not target.is_dir():
        raise HTTPException(status_code=400, detail="Not a directory")
    items = []
    for child in sorted(target.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower())):
        try:
            st = child.stat()
            items.append(FileItem(
                name=child.name,
                path=str(child.relative_to(project_dir(p.id))),
                is_dir=child.is_dir(),
                size=st.st_size if child.is_file() else 0,
                modified=st.st_mtime,
            ))
        except Exception:
            continue
    return items


@router.get("/read")
def read_file(project_id: int, path: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    target = safe_path(p.id, path)
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    # limit size for editor
    size = target.stat().st_size
    if size > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large to edit in browser (max 2MB)")
    try:
        content = target.read_text(encoding="utf-8", errors="replace")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Cannot read file: {e}")
    return {"path": path, "content": content, "size": size}


@router.post("/write")
def write_file(project_id: int, data: FileWrite, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    target = safe_path(p.id, data.path)
    target.parent.mkdir(parents=True, exist_ok=True)
    new_bytes = len((data.content or "").encode("utf-8"))
    old_bytes = target.stat().st_size if target.exists() and target.is_file() else 0
    check_project_storage_limit(db, p, additional_bytes=max(0, new_bytes - old_bytes))
    target.write_text(data.content, encoding="utf-8")
    log_activity(db, user.id, p.id, "file.write", f"Wrote {data.path}")
    return {"ok": True, "path": data.path}


@router.post("/mkdir")
def mkdir(project_id: int, data: FilePath, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    target = safe_path(p.id, data.path)
    target.mkdir(parents=True, exist_ok=True)
    log_activity(db, user.id, p.id, "file.mkdir", f"Created folder {data.path}")
    return {"ok": True}


@router.post("/create")
def create_file(project_id: int, data: FilePath, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    target = safe_path(p.id, data.path)
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        target.write_text("", encoding="utf-8")
    log_activity(db, user.id, p.id, "file.create", f"Created file {data.path}")
    return {"ok": True}


@router.post("/rename")
def rename(project_id: int, data: RenameRequest, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    target = safe_path(p.id, data.path)
    if not target.exists():
        raise HTTPException(status_code=404, detail="Not found")
    new_name = data.new_name.strip().replace("/", "").replace("\\", "")
    if not new_name or new_name in (".", ".."):
        raise HTTPException(status_code=400, detail="Invalid name")
    new_target = target.parent / new_name
    # safety
    base = project_dir(p.id).resolve()
    if not str(new_target.resolve()).startswith(str(base)):
        raise HTTPException(status_code=400, detail="Invalid path")
    if new_target.exists():
        raise HTTPException(status_code=400, detail="Target already exists")
    target.rename(new_target)
    log_activity(db, user.id, p.id, "file.rename", f"Renamed {data.path} -> {new_name}")
    return {"ok": True}


@router.post("/delete")
def delete_file(project_id: int, data: FilePath, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    target = safe_path(p.id, data.path)
    base = project_dir(p.id).resolve()
    if target == base:
        raise HTTPException(status_code=400, detail="Cannot delete project root")
    if not target.exists():
        raise HTTPException(status_code=404, detail="Not found")
    if target.is_dir():
        shutil.rmtree(target)
    else:
        target.unlink()
    log_activity(db, user.id, p.id, "file.delete", f"Deleted {data.path}")
    return {"ok": True}


@router.post("/upload")
async def upload(project_id: int, path: str = ".", files: List[UploadFile] = File(...), db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    dest_dir = safe_path(p.id, path)
    dest_dir.mkdir(parents=True, exist_ok=True)
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    saved = []
    for uf in files:
        name = Path(uf.filename or "upload.bin").name
        if not name or name in (".", ".."):
            continue
        target = dest_dir / name
        # pre-check remaining storage (best-effort using content-length if available)
        content_length = getattr(uf, 'size', None)
        if content_length is None:
            try:
                content_length = int(uf.headers.get('content-length') or 0)
            except Exception:
                content_length = 0
        existing = target.stat().st_size if target.exists() and target.is_file() else 0
        if content_length:
            check_project_storage_limit(db, p, additional_bytes=max(0, int(content_length) - existing))
        # stream write with size limit
        size = 0
        tmp = target.with_suffix(target.suffix + '.uploading')
        with tmp.open("wb") as f:
            while True:
                chunk = await uf.read(1024 * 256)
                if not chunk:
                    break
                size += len(chunk)
                if size > max_bytes:
                    f.close()
                    tmp.unlink(missing_ok=True)
                    raise HTTPException(status_code=400, detail=f"File {name} exceeds max upload size ({settings.MAX_UPLOAD_MB}MB)")
                # enforce storage limit incrementally
                if size % (1024 * 256) == 0:
                    check_project_storage_limit(db, p, additional_bytes=max(0, size - existing))
                f.write(chunk)
        # final storage check
        check_project_storage_limit(db, p, additional_bytes=max(0, size - existing))
        tmp.replace(target)
        saved.append({"name": name, "size": size, "path": str(target.relative_to(project_dir(p.id)))})
    log_activity(db, user.id, p.id, "file.upload", f"Uploaded {len(saved)} file(s) to {path}")
    return {"ok": True, "files": saved}


@router.get("/download")
def download(project_id: int, path: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    target = safe_path(p.id, path)
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(str(target), filename=target.name)


@router.post("/zip")
def zip_folder(project_id: int, data: FilePath, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    target = safe_path(p.id, data.path)
    if not target.exists():
        raise HTTPException(status_code=404, detail="Path not found")
    base = project_dir(p.id).resolve()
    if target.is_file():
        # zip single file
        zip_path = target.with_suffix(target.suffix + ".zip")
    else:
        zip_path = target.parent / (target.name + ".zip")
    if not str(zip_path.resolve()).startswith(str(base)):
        raise HTTPException(status_code=400, detail="Invalid target")
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        if target.is_file():
            z.write(target, arcname=target.name)
        else:
            for root, dirs, files in os.walk(target):
                for f in files:
                    full = Path(root) / f
                    z.write(full, arcname=str(full.relative_to(target.parent)))
    return {"ok": True, "zip": str(zip_path.relative_to(base))}


@router.post("/unzip")
def unzip_file(project_id: int, data: FilePath, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    target = safe_path(p.id, data.path)
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="Zip file not found")
    if not target.name.lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="Not a zip file")
    base = project_dir(p.id).resolve()
    dest = target.parent
    with zipfile.ZipFile(target, "r") as z:
        # safety: prevent zip slip
        total_uncompressed = 0
        for info in z.infolist():
            member_path = (dest / info.filename).resolve()
            if not str(member_path).startswith(str(base)):
                raise HTTPException(status_code=400, detail="Unsafe zip entry detected")
            total_uncompressed += int(getattr(info, 'file_size', 0) or 0)
        check_project_storage_limit(db, p, additional_bytes=total_uncompressed)
        z.extractall(dest)
    log_activity(db, user.id, p.id, "file.unzip", f"Extracted {data.path}")
    return {"ok": True}
