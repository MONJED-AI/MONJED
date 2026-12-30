"""
MONJED AI - Canonical Constants & Multilingual Lexicon

Single source of truth for supported hazards, languages, risk levels,
decision statuses, accessibility needs, and approved EN/AR/FR/SW labels
shared across MONJED's AI and backend communication layers.

IMPORTANT:
    These constants define communication/validation contracts only.
    The deterministic backend engines remain the sole source of truth
    for scientific risk calculation and operational decisions.
"""

from __future__ import annotations

from typing import Dict, Tuple


# ============================================================
# CANONICAL SUPPORTED VALUES
# ============================================================

SUPPORTED_HAZARDS: Tuple[str, ...] = (
    "flood",
    "earthquake",
    "storm",
    "heat",
    "landslide",
    "coastal",
)

SUPPORTED_LANGUAGES: Tuple[str, ...] = (
    "en",
    "ar",
    "fr",
    "sw",
)

SUPPORTED_RISK_LEVELS: Tuple[str, ...] = (
    "low",
    "moderate",
    "high",
    "critical",
)

SUPPORTED_DECISION_STATUSES: Tuple[str, ...] = (
    "no_adjustment",
    "action_adjusted",
    "human_review_required",
)

SUPPORTED_ACCESSIBILITY_NEEDS: Tuple[str, ...] = (
    "mobility",
    "visual",
    "hearing",
    "cognitive",
)


# ============================================================
# MULTILINGUAL HAZARD LABELS (EN / AR / FR / SW)
# ============================================================

HAZARD_LABELS: Dict[str, Dict[str, str]] = {
    "flood": {
        "en": "Flood",
        "ar": "فيضان",
        "fr": "Inondation",
        "sw": "Mafuriko",
    },
    "earthquake": {
        "en": "Earthquake",
        "ar": "زلزال",
        "fr": "Séisme",
        "sw": "Tetemeko la ardhi",
    },
    "storm": {
        "en": "Severe Storm",
        "ar": "عاصفة شديدة",
        "fr": "Tempête violente",
        "sw": "Dhoruba kali",
    },
    "heat": {
        "en": "Extreme Heat",
        "ar": "موجة حر شديدة",
        "fr": "Chaleur extrême",
        "sw": "Joto kali sana",
    },
    "landslide": {
        "en": "Landslide",
        "ar": "انهيار أرضي",
        "fr": "Glissement de terrain",
        "sw": "Maporomoko ya ardhi",
    },
    "coastal": {
        "en": "Coastal Hazard",
        "ar": "خطر ساحلي",
        "fr": "Danger côtier",
        "sw": "Hatari ya pwani",
    },
}


# ============================================================
# MULTILINGUAL RISK LEVEL LABELS (EN / AR / FR / SW)
# ============================================================

RISK_LEVEL_LABELS: Dict[str, Dict[str, str]] = {
    "low": {
        "en": "Low",
        "ar": "منخفض",
        "fr": "Faible",
        "sw": "Ndogo",
    },
    "moderate": {
        "en": "Moderate",
        "ar": "متوسط",
        "fr": "Modéré",
        "sw": "Wastani",
    },
    "high": {
        "en": "High",
        "ar": "مرتفع",
        "fr": "Élevé",
        "sw": "Kubwa",
    },
    "critical": {
        "en": "Critical",
        "ar": "حرج",
        "fr": "Critique",
        "sw": "Kubwa sana",
    },
    "unknown": {
        "en": "Unknown",
        "ar": "غير معروف",
        "fr": "Inconnu",
        "sw": "Haijulikani",
    },
}


def normalize_language_code(language: object, default: str = "en") -> str:
    """Normalize a language string (including BCP-47 tags like ar-EG) to a supported code."""
    if not isinstance(language, str):
        return default
    base = language.strip().lower().replace("_", "-").split("-", 1)[0]
    if base in SUPPORTED_LANGUAGES:
        return base
    return default


def get_hazard_label(hazard: str, language: str = "en") -> str:
    """Return the localized display label for a supported hazard."""
    lang = normalize_language_code(language)
    key = str(hazard or "").strip().lower()
    mapping = HAZARD_LABELS.get(key)
    if not mapping:
        return key.capitalize() if key else "Hazard"
    return mapping.get(lang, mapping["en"])


def get_risk_level_label(level: str, language: str = "en") -> str:
    """Return the localized display label for a risk level."""
    lang = normalize_language_code(language)
    key = str(level or "unknown").strip().lower()
    mapping = RISK_LEVEL_LABELS.get(key, RISK_LEVEL_LABELS["unknown"])
    return mapping.get(lang, mapping["en"])
