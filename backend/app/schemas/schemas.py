from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

# Auth
class UserCreate(BaseModel):
    password: str = Field(min_length=6, max_length=128)

class UserLogin(BaseModel):
    password: str

class UserOut(BaseModel):
    """Public/self user view (no storage/disk details exposed to normal users)."""
    id: int
    username: str
    role: str
    is_active: bool
    is_suspended: bool
    max_projects: int
    max_cpu_percent: int
    max_ram_mb: int
    created_at: Optional[datetime] = None
    class Config:
        orm_mode = True

class AdminUserOut(UserOut):
    max_disk_mb: int
    storage_limit_gb: float = 0
    storage_used_mb: float = 0
    storage_used_gb: float = 0
    duration_days: Optional[int] = None
    class Config:
        orm_mode = True

class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut

# Project
class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    runtime: str = Field(default="static")
    description: Optional[str] = None
    start_command: Optional[str] = None
    build_command: Optional[str] = None
    entry_file: Optional[str] = None

class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    start_command: Optional[str] = None
    build_command: Optional[str] = None
    entry_file: Optional[str] = None
    working_dir: Optional[str] = None
    auto_restart: Optional[bool] = None
    port: Optional[int] = None
    runtime: Optional[str] = None

class ProjectOut(BaseModel):
    id: int
    owner_id: int
    name: str
    slug: str
    runtime: str
    description: Optional[str]
    start_command: Optional[str]
    build_command: Optional[str]
    entry_file: Optional[str]
    working_dir: str
    port: Optional[int]
    auto_restart: bool
    status: str
    pid: Optional[int]
    last_exit_code: Optional[int]
    last_started_at: Optional[datetime]
    last_stopped_at: Optional[datetime]
    public_slug: Optional[str]
    custom_domain: Optional[str]
    deploy_status: str
    last_deploy_at: Optional[datetime]
    max_ram_mb: int
    max_cpu_percent: int
    max_disk_mb: int
    created_at: Optional[datetime]
    updated_at: Optional[datetime]
    class Config:
        orm_mode = True

# Env
class EnvVarCreate(BaseModel):
    key: str = Field(min_length=1, max_length=255)
    value: str = ""
    is_secret: bool = True

class EnvVarOut(BaseModel):
    id: int
    project_id: int
    key: str
    value: str
    is_secret: bool
    created_at: Optional[datetime]
    class Config:
        orm_mode = True

class EnvVarUpdate(BaseModel):
    value: Optional[str] = None
    is_secret: Optional[bool] = None

# Files
class FileItem(BaseModel):
    name: str
    path: str
    is_dir: bool
    size: int
    modified: Optional[float] = None

class FileWrite(BaseModel):
    path: str
    content: str

class FilePath(BaseModel):
    path: str

class RenameRequest(BaseModel):
    path: str
    new_name: str

# Domain
class DomainCreate(BaseModel):
    hostname: str

class DomainOut(BaseModel):
    id: int
    project_id: int
    hostname: str
    verified: bool
    ssl_status: str
    created_at: Optional[datetime]
    class Config:
        orm_mode = True

# Admin
class AdminCreateUser(BaseModel):
    password: str = Field(min_length=6, max_length=128)
    duration_days: int = Field(default=30, ge=1)
    max_projects: int = Field(default=1, ge=1)
    storage_limit_gb: float = Field(default=1, ge=0.1)

class AdminUserUpdate(BaseModel):
    role: Optional[str] = None
    is_active: Optional[bool] = None
    is_suspended: Optional[bool] = None
    max_projects: Optional[int] = None
    max_cpu_percent: Optional[int] = None
    max_ram_mb: Optional[int] = None
    max_disk_mb: Optional[int] = None
    storage_limit_gb: Optional[float] = None
    password: Optional[str] = None
    duration_days: Optional[int] = None  # subscription duration in days
# Daily Claims
class DailyClaim(BaseModel):
    id: int
    user_id: int
    claimed_at: Optional[datetime] = None
    reward_days: Optional[int] = None
    claim_type: str = "default"
    class Config:
        orm_mode = True

# Referral Code
class ReferralCode(BaseModel):
    id: int
    user_id: int
    code: str
    used_by: Optional[int] = None
    reward_days: int = 7
    created_at: Optional[datetime] = None
    is_active: bool = True
    class Config:
        orm_mode = True

# Point Transaction
class PointTransaction(BaseModel):
    id: int
    from_user_id: Optional[int] = None
    to_user_id: int
    amount: int
    description: Optional[str] = None
    transaction_type: str = "transfer"
    created_at: Optional[datetime] = None
    class Config:
        orm_mode = True

# Leaderboard Entry
class LeaderboardEntry(BaseModel):
    id: int
    user_id: int
    points: int = 0
    referral_count: int = 0
    period: str = "all_time"
    class Config:
        orm_mode = True
