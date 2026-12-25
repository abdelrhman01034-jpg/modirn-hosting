"""user_points_column

Revision ID: db7d356aa29e
Revises: fdd2b82e9a08
Create Date: 2026-12-21 11:06:38.571002
"""
from alembic import op
import sqlalchemy as sa


revision = 'db7d356aa29e'
down_revision = 'fdd2b82e9a08'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('users', sa.Column('points', sa.Integer(), nullable=False, server_default='0'))


def downgrade():
    op.drop_column('users', 'points')
