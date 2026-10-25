"""Persistent risk baselines, attempt reservations and recovery evidence."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = '0014_live_risk_recovery'
down_revision = '0013_live_order_ledger'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('live_read_budgets',
        sa.Column('name',sa.String(32),primary_key=True),
        sa.Column('window_at',sa.DateTime(timezone=True),nullable=False),
        sa.Column('used',sa.Integer(),nullable=False),
        sa.Column('blocked_until',sa.DateTime(timezone=True)))
    op.create_table('live_risk_days',
        sa.Column('account_id',sa.String(36),sa.ForeignKey('live_accounts.id'),primary_key=True),
        sa.Column('day',sa.Date(),primary_key=True),
        sa.Column('opening_equity',sa.Numeric(28,12),nullable=False),
        sa.Column('opened_at',sa.DateTime(timezone=True),nullable=False),
        sa.Column('breached',sa.Boolean(),nullable=False),
        sa.Column('entries_reserved',sa.Integer(),nullable=False))
    op.create_table('live_run_risk',
        sa.Column('run_id',sa.String(36),sa.ForeignKey('live_runs.id'),primary_key=True),
        sa.Column('opening_equity',sa.Numeric(28,12),nullable=False),
        sa.Column('opened_at',sa.DateTime(timezone=True),nullable=False),
        sa.Column('breached',sa.Boolean(),nullable=False))
    op.create_table('live_monitors',
        sa.Column('account_id',sa.String(36),sa.ForeignKey('live_accounts.id'),primary_key=True),
        sa.Column('checked_at',sa.DateTime(timezone=True)),
        sa.Column('success_at',sa.DateTime(timezone=True)),
        sa.Column('next_poll_at',sa.DateTime(timezone=True)),
        sa.Column('failures',sa.Integer(),nullable=False),
        sa.Column('breach_latched',sa.Boolean(),nullable=False),
        sa.Column('entry_blocked',sa.Boolean(),nullable=False),
        sa.Column('reasons',JSONB(),nullable=False),
        sa.Column('exposure',JSONB(),nullable=False))
    op.create_table('live_risk_reservations',
        sa.Column('order_id',sa.String(36),sa.ForeignKey('live_orders.id'),primary_key=True),
        sa.Column('account_id',sa.String(36),sa.ForeignKey('live_accounts.id'),nullable=False),
        sa.Column('day',sa.Date(),nullable=False),
        sa.Column('notional',sa.Numeric(28,12),nullable=False))
    op.create_index('ix_live_risk_reservations_account_id','live_risk_reservations',['account_id'])
    op.create_table('live_alerts',
        sa.Column('id',sa.String(36),primary_key=True),
        sa.Column('account_id',sa.String(36),sa.ForeignKey('live_accounts.id'),nullable=False),
        sa.Column('dedup_key',sa.String(160),nullable=False),
        sa.Column('code',sa.String(64),nullable=False),
        sa.Column('first_seen_at',sa.DateTime(timezone=True),nullable=False,server_default=sa.func.now()),
        sa.Column('last_seen_at',sa.DateTime(timezone=True),nullable=False),
        sa.Column('occurrences',sa.Integer(),nullable=False),
        sa.Column('resolved_at',sa.DateTime(timezone=True)),
        sa.UniqueConstraint('account_id','dedup_key',name='uq_live_alert_key'))
    op.create_index('ix_live_alerts_account_id','live_alerts',['account_id'])


def downgrade():
    for table in ('live_read_budgets','live_alerts','live_risk_reservations','live_monitors','live_run_risk','live_risk_days'):
        op.drop_table(table)
