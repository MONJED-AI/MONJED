"""Persistence service for analyzed MONJED community reports.

MongoDB is the durable source of truth. A process-local cache is retained only
as an explicit resilience fallback for demos when MongoDB is unavailable.
The public function names and return types remain backward compatible.
"""

from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timedelta, timezone
from threading import RLock
from uuid import uuid4

from pymongo import DESCENDING, ReturnDocument
from pymongo.errors import PyMongoError

from app.schemas.community_report import (
    AnalysisSource,
    CommunityReportAnalysis,
    CommunityReportInput,
    CommunityReportRecord,
)
from database.reports_repository import get_reports_collection


logger = logging.getLogger(__name__)
PERSISTENCE_ERRORS = (PyMongoError, RuntimeError)

# Resilience cache only; MongoDB remains authoritative whenever reachable.
_reports: list[CommunityReportRecord] = []
_cache_lock = RLock()


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_aware_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _normalized(value: str) -> str:
    return " ".join(value.strip().lower().split())


def _dedupe_hash(report: CommunityReportInput) -> str:
    identity = "\x1f".join(
        (
            _normalized(report.zone_id),
            _normalized(report.location),
            _normalized(report.report_text),
            "" if report.latitude is None else format(report.latitude, ".7f"),
            "" if report.longitude is None else format(report.longitude, ".7f"),
        )
    )
    return hashlib.sha256(identity.encode("utf-8")).hexdigest()


def _record_to_document(
    record: CommunityReportRecord,
    *,
    dedupe_hash: str | None = None,
) -> dict:
    document = record.model_dump(mode="python")
    if dedupe_hash:
        document["_dedupe_hash"] = dedupe_hash
    return document


def _document_to_record(document: dict | None) -> CommunityReportRecord | None:
    if not document:
        return None
    cleaned = dict(document)
    cleaned.pop("_id", None)
    cleaned.pop("_dedupe_hash", None)
    try:
        return CommunityReportRecord.model_validate(cleaned)
    except Exception:
        logger.exception("Invalid community report document encountered")
        return None


def _cache_upsert(record: CommunityReportRecord) -> None:
    with _cache_lock:
        for index, existing in enumerate(_reports):
            if existing.report_id == record.report_id:
                _reports[index] = record
                return
        _reports.append(record)


def _cache_duplicate(
    report: CommunityReportInput,
    duplicate_window: datetime,
) -> CommunityReportRecord | None:
    wanted_hash = _dedupe_hash(report)
    with _cache_lock:
        for existing in reversed(_reports):
            if _ensure_aware_utc(existing.created_at) < duplicate_window:
                continue
            cached_input = CommunityReportInput(
                report_text=existing.report_text,
                zone_id=existing.zone_id,
                location=existing.location,
                latitude=existing.latitude,
                longitude=existing.longitude,
                reporter_id=existing.reporter_id,
            )
            if _dedupe_hash(cached_input) == wanted_hash:
                return existing
    return None


def save_report(
    report: CommunityReportInput,
    analysis: CommunityReportAnalysis,
    analysis_source: AnalysisSource,
) -> CommunityReportRecord:
    """Persist an analyzed report and suppress repeats within five minutes."""
    now = _utc_now()
    duplicate_window = now - timedelta(minutes=5)
    report_hash = _dedupe_hash(report)

    try:
        duplicate_document = get_reports_collection().find_one(
            {
                "_dedupe_hash": report_hash,
                "created_at": {"$gte": duplicate_window},
            },
            sort=[("created_at", DESCENDING)],
        )
        duplicate = _document_to_record(duplicate_document)
        if duplicate is not None:
            _cache_upsert(duplicate)
            return duplicate
    except PERSISTENCE_ERRORS:
        logger.exception("MongoDB duplicate check failed; using resilience cache")
        duplicate = _cache_duplicate(report, duplicate_window)
        if duplicate is not None:
            return duplicate

    record = CommunityReportRecord(
        report_id=str(uuid4()),
        zone_id=report.zone_id.strip(),
        location=report.location.strip(),
        latitude=report.latitude,
        longitude=report.longitude,
        report_text=report.report_text.strip(),
        reporter_id=report.reporter_id,
        analysis=analysis,
        analysis_source=analysis_source,
        verified=False,
        resolved=False,
        verified_at=None,
        resolved_at=None,
        created_at=now,
    )

    try:
        get_reports_collection().insert_one(
            _record_to_document(record, dedupe_hash=report_hash)
        )
    except PERSISTENCE_ERRORS:
        logger.exception("MongoDB report insert failed; report retained in resilience cache")

    _cache_upsert(record)
    return record


def get_recent_reports(
    zone_id: str,
    max_age_minutes: int = 180,
) -> list[CommunityReportRecord]:
    """Return unresolved reports for a zone, newest first."""
    normalized_zone = str(zone_id or "").strip()
    if not normalized_zone:
        return []
    if not isinstance(max_age_minutes, int) or not 1 <= max_age_minutes <= 10080:
        raise ValueError("max_age_minutes must be an integer between 1 and 10080")

    cutoff = _utc_now() - timedelta(minutes=max_age_minutes)
    try:
        documents = get_reports_collection().find(
            {
                "zone_id": normalized_zone,
                "created_at": {"$gte": cutoff},
                "resolved": {"$ne": True},
            }
        ).sort("created_at", DESCENDING)
        records = [record for doc in documents if (record := _document_to_record(doc))]
        for record in records:
            _cache_upsert(record)
        return records
    except PERSISTENCE_ERRORS:
        logger.exception("MongoDB recent-report read failed; using resilience cache")
        with _cache_lock:
            return sorted(
                [
                    item
                    for item in _reports
                    if item.zone_id.strip() == normalized_zone
                    and _ensure_aware_utc(item.created_at) >= cutoff
                    and not item.resolved
                ],
                key=lambda item: _ensure_aware_utc(item.created_at),
                reverse=True,
            )


def get_all_reports() -> list[CommunityReportRecord]:
    """Return all valid reports, newest first."""
    try:
        documents = get_reports_collection().find().sort("created_at", DESCENDING)
        records = [record for doc in documents if (record := _document_to_record(doc))]
        for record in records:
            _cache_upsert(record)
        return records
    except PERSISTENCE_ERRORS:
        logger.exception("MongoDB report listing failed; using resilience cache")
        with _cache_lock:
            return sorted(
                list(_reports),
                key=lambda item: _ensure_aware_utc(item.created_at),
                reverse=True,
            )


def get_report(report_id: str) -> CommunityReportRecord | None:
    normalized_id = str(report_id or "").strip()
    if not normalized_id:
        return None
    try:
        record = _document_to_record(
            get_reports_collection().find_one({"report_id": normalized_id})
        )
        if record is not None:
            _cache_upsert(record)
        return record
    except PERSISTENCE_ERRORS:
        logger.exception("MongoDB report read failed; using resilience cache")
        with _cache_lock:
            return next(
                (item for item in _reports if item.report_id == normalized_id),
                None,
            )


def _set_report_state(
    report_id: str,
    *,
    state_field: str,
    timestamp_field: str,
) -> CommunityReportRecord | None:
    normalized_id = str(report_id or "").strip()
    if not normalized_id:
        return None
    now = _utc_now()
    try:
        document = get_reports_collection().find_one_and_update(
            {"report_id": normalized_id},
            {
                "$set": {
                    state_field: True,
                    timestamp_field: now,
                    "updated_at": now,
                }
            },
            return_document=ReturnDocument.AFTER,
        )
        record = _document_to_record(document)
        if record is not None:
            _cache_upsert(record)
        return record
    except PERSISTENCE_ERRORS:
        logger.exception("MongoDB report update failed; updating resilience cache")
        with _cache_lock:
            for item in _reports:
                if item.report_id == normalized_id:
                    setattr(item, state_field, True)
                    setattr(item, timestamp_field, now)
                    return item
        return None


def verify_report(report_id: str) -> CommunityReportRecord | None:
    """Mark a report independently verified without changing scientific risk."""
    return _set_report_state(
        report_id,
        state_field="verified",
        timestamp_field="verified_at",
    )


def resolve_report(report_id: str) -> CommunityReportRecord | None:
    """Close a report operationally without altering its historical analysis."""
    return _set_report_state(
        report_id,
        state_field="resolved",
        timestamp_field="resolved_at",
    )


def clear_reports() -> None:
    """Clear only the local resilience cache; persistent records are preserved."""
    with _cache_lock:
        _reports.clear()
