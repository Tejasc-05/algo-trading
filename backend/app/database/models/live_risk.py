"""Persistent account/day loss state and independent recovery evidence."""
from datetime import date, datetime
from decimal import Decimal
from sqlalchemy import Date, DateTime, ForeignKey, String, Numeric, Integer, Boolean, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column
from app.database.models.base import Base, uuid_pk, JSONVariant


class LiveRiskDay(Base):
    __tablename__ = 'live_risk_days'
    account_id: Mapped[str] = mapped_column(ForeignKey('live_accounts.id'), primary_key=True)
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    opening_equity: Mapped[Decimal] = mapped_column(Numeric(28,12), nullable=False)
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    breached: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    entries_reserved: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class LiveRunRisk(Base):
    __tablename__ = 'live_run_risk'
    run_id: Mapped[str] = mapped_column(ForeignKey('live_runs.id'), primary_key=True)
    opening_equity: Mapped[Decimal] = mapped_column(Numeric(28,12), nullable=False)
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    breached: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class LiveMonitor(Base):
    __tablename__ = 'live_monitors'
    account_id: Mapped[str] = mapped_column(ForeignKey('live_accounts.id'), primary_key=True)
    checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    success_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    next_poll_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    failures: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    breach_latched: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    entry_blocked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    reasons: Mapped[list] = mapped_column(JSONVariant, nullable=False, default=list)
    exposure: Mapped[dict] = mapped_column(JSONVariant, nullable=False, default=dict)


class LiveRiskReservation(Base):
    __tablename__ = 'live_risk_reservations'
    order_id: Mapped[str] = mapped_column(ForeignKey('live_orders.id'), primary_key=True)
    account_id: Mapped[str] = mapped_column(ForeignKey('live_accounts.id'), nullable=False, index=True)
    day: Mapped[date] = mapped_column(Date, nullable=False)
    notional: Mapped[Decimal] = mapped_column(Numeric(28,12), nullable=False)


class LiveAlert(Base):
    __tablename__ = 'live_alerts'
    __table_args__ = (UniqueConstraint('account_id','dedup_key',name='uq_live_alert_key'),)
    id: Mapped[str] = uuid_pk()
    account_id: Mapped[str] = mapped_column(ForeignKey('live_accounts.id'), nullable=False, index=True)
    dedup_key: Mapped[str] = mapped_column(String(160), nullable=False)
    code: Mapped[str] = mapped_column(String(64), nullable=False)
    first_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    occurrences: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class LiveReadBudget(Base):
    __tablename__ = 'live_read_budgets'
    name: Mapped[str] = mapped_column(String(32), primary_key=True)
    window_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used: Mapped[int] = mapped_column(Integer, nullable=False)
    blocked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
