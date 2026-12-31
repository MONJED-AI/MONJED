from datetime import datetime
from typing import Annotated, Literal, Optional
from pydantic import BaseModel, Field, StringConstraints, model_validator

# ============================================================
# TYPES
# ============================================================

HazardType = Literal[
    "flood",
    "earthquake",
    "storm",
    "heat",
    "landslide",
    "coastal",
    "fire",
    "other",
]

RequestPriority = Literal[
    "low",
    "moderate",
    "high",
    "critical",
]

RequestStatus = Literal[
    "pending",
    "assigned",
    "in_progress",
    "resolved",
]

RequestType = Literal[
    "evacuation",
    "transportation",
    "mobility_assistance",
    "medical_support",
    "rescue_support",
    "other",
]

AssistanceRequestSource = Literal[
    "manual",
    "decision_engine",
]

AccessibilityNeed = Literal[
    "mobility",
    "visual",
    "hearing",
    "cognitive",
]

SupportNeed = Literal[
    "menstrual_support",
    "pregnant",
    "child_present",
    "diabetes",
]

E164Phone = Annotated[
    str,
    StringConstraints(strip_whitespace=True, pattern=r"^\+[1-9]\d{7,14}$"),
]

ZoneId = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=100,
        pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*$",
    ),
]


# ============================================================
# INPUT SCHEMAS
# ============================================================

class AssistanceRequestInput(BaseModel):
    """
    Standard incoming assistance request.
    GPS is optional to enable map visualization and responder ranking.
    """
    zone_id: str = Field(..., min_length=1)
    location: str = Field(..., min_length=2)

    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)

    hazard: HazardType
    request_type: RequestType
    priority: RequestPriority

    description: str = Field(..., min_length=3, max_length=500)
    accessibility_needs: list[AccessibilityNeed] = Field(default_factory=list)
    support_needs: list[SupportNeed] = Field(default_factory=list)
    people_count: int = Field(default=1, ge=1, le=50)
    
    requester_phone: Optional[E164Phone] = Field(
        default=None,
        description="Callback number for the volunteer or ops team.",
    )


class DistressRequest(BaseModel):
    """
    Lightweight direct distress payload for rapid guest submission.
    """
    phone: E164Phone = Field(
        ...,
        description="User phone number for distress request",
    )
    zone_id: ZoneId = Field(
        ...,
        description="Dispatch zone used for automatic responder matching.",
    )
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    location: Optional[str] = Field(default=None, min_length=2, max_length=250)
    hazard: HazardType
    request_type: RequestType
    people_count: int = Field(default=1, ge=1, le=50)
    accessibility_needs: list[AccessibilityNeed] = Field(default_factory=list)
    support_needs: list[SupportNeed] = Field(default_factory=list)
    details: Optional[str] = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_location(self):
        has_latitude = self.latitude is not None
        has_longitude = self.longitude is not None
        if has_latitude != has_longitude:
            raise ValueError("latitude and longitude must be supplied together")
        if not self.location and not (has_latitude and has_longitude):
            raise ValueError("location or GPS coordinates are required")
        if self.location:
            self.location = self.location.strip()
        self.accessibility_needs = list(dict.fromkeys(self.accessibility_needs))
        self.support_needs = list(dict.fromkeys(self.support_needs))
        return self


# ============================================================
# STORED RECORD SCHEMA
# ============================================================

class AssistanceRequestRecord(BaseModel):
    request_id: str
    zone_id: str
    location: str

    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)

    hazard: HazardType
    request_type: RequestType
    priority: RequestPriority
    description: str
    requester_phone: Optional[str] = None

    # --------------------------------------------------------
    # Lifecycle
    # --------------------------------------------------------
    status: RequestStatus = "pending"
    assigned_volunteer_id: Optional[str] = None

    # --------------------------------------------------------
    # Traceability
    # --------------------------------------------------------
    source: AssistanceRequestSource = "manual"
    decision_status: Optional[Literal["human_review_required"]] = None
    evidence_used: int = Field(default=0, ge=0)
    source_report_ids: list[str] = Field(default_factory=list)

    # --------------------------------------------------------
    # Accessibility / Safety
    # --------------------------------------------------------
    accessibility_needs: list[AccessibilityNeed] = Field(default_factory=list)
    support_needs: list[SupportNeed] = Field(default_factory=list)
    people_count: int = Field(default=1, ge=1, le=50)
    requires_trained_responder: bool = False

    # --------------------------------------------------------
    # Time
    # --------------------------------------------------------
    created_at: datetime
    assigned_at: Optional[datetime] = None
    started_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
