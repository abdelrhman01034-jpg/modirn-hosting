from sqlalchemy import Column, Integer, String, Boolean, DateTime, Text, ForeignKey
from sqlalchemy.sql import func
from .db import Base

class Project(Base):
    __tablename__ = "projects"
    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name = Column(String(100), nullable=False)
    slug = Column(String(120), index=True, nullable=False)
    runtime = Column(String(50), nullable=False, default="static")  # python,node,static,php,etc
    description = Column(Text, nullable=True)
    # runtime config
    start_command = Column(String(500), nullable=True)
    build_command = Column(String(500), nullable=True)
    entry_file = Column(String(255), nullable=True)
    working_dir = Column(String(255), default=".")
    port = Column(Integer, nullable=True)  # assigned internal port
    auto_restart = Column(Boolean, default=False)
    # state
    status = Column(String(30), default="stopped")  # stopped, running, starting, error, building
    pid = Column(Integer, nullable=True)
    last_exit_code = Column(Integer, nullable=True)
    last_started_at = Column(DateTime(timezone=True), nullable=True)
    last_stopped_at = Column(DateTime(timezone=True), nullable=True)
    # deployment
    public_slug = Column(String(120), unique=True, index=True, nullable=True)
    custom_domain = Column(String(255), nullable=True)
    deploy_status = Column(String(30), default="not_deployed")  # not_deployed, deploying, deployed, failed
    last_deploy_at = Column(DateTime(timezone=True), nullable=True)
    # limits (per project, can inherit from user)
    max_ram_mb = Column(Integer, default=512)
    max_cpu_percent = Column(Integer, default=80)
    max_disk_mb = Column(Integer, default=1024)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class EnvVar(Base):
    __tablename__ = "env_vars"
    id = Column(Integer, primary_key=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), index=True, nullable=False)
    key = Column(String(255), nullable=False)
    value = Column(Text, nullable=False)
    is_secret = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Domain(Base):
    __tablename__ = "domains"
    id = Column(Integer, primary_key=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), index=True, nullable=False)
    hostname = Column(String(255), unique=True, nullable=False)
    verified = Column(Boolean, default=False)
    ssl_status = Column(String(30), default="pending")  # pending, active, failed
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Deployment(Base):
    __tablename__ = "deployments"
    id = Column(Integer, primary_key=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), index=True, nullable=False)
    status = Column(String(30), default="pending")  # pending, running, success, failed
    log = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    finished_at = Column(DateTime(timezone=True), nullable=True)


class ActivityLog(Base):
    __tablename__ = "activity_logs"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(100), nullable=False)
    detail = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
