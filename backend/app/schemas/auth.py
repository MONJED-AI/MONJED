from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator

RegisterRole = Literal[
    "citizen",
    "volunteer",
]

# تعريف المهارات المقبولة بالظبط كما يطلبها الـ Validation
SkillType = Literal[
    "evacuation",
    "transportation",
    "mobility_assistance",
    "medical_support",
    "rescue_support",
    "general_support",
]

VehicleType = Literal["motorcycle", "car", "van", "boat"]


def _normalize_optional_phone(value):
    if value is None:
        return None
    if not isinstance(value, str):
        return value

    cleaned = (
        value.strip()
        .replace(" ", "")
        .replace("-", "")
        .replace("(", "")
        .replace(")", "")
    )
    if not cleaned:
        return None
    if not cleaned.startswith("+") and cleaned.isdigit():
        cleaned = f"+{cleaned}"
    return cleaned


def _normalize_optional_text(value):
    if value is None:
        return None
    if not isinstance(value, str):
        return value
    cleaned = value.strip()
    return cleaned or None


class RegisterRequest(BaseModel):
    display_name: str = Field(
        ...,
        min_length=2,
        max_length=100,
    )

    email: str = Field(
        ...,
        min_length=5,
        max_length=254,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    )

    password: str = Field(
        ...,
        min_length=8,
        max_length=128,
    )

    phone: str | None = Field(
        default=None,
        pattern=r"^\+[1-9]\d{7,14}$",
    )

    role: RegisterRole = "citizen"

    zone_id: str | None = Field(
        default=None,
        max_length=100,
    )

    country: str | None = Field(
        default=None,
        max_length=100,
    )

    preferred_language: Literal[
        "en",
        "ar",
        "sw",
        "fr",
    ] = "en"

    accessibility_needs: list[str] = Field(
        default_factory=list
    )

    # إضافة حقل المهارات لتفادي خطأ Validation
    skills: list[SkillType] = Field(
        default_factory=list
    )

    vehicle_type: VehicleType | None = None
    capacity: int = Field(default=1, ge=1, le=100)

    @model_validator(mode="after")
    def validate_volunteer_transport(self):
        if self.role != "volunteer" and (self.vehicle_type is not None or self.capacity != 1):
            raise ValueError("Vehicle and capacity are only available for volunteers.")
        if self.role == "volunteer" and self.vehicle_type is None and self.capacity != 1:
            raise ValueError("Capacity requires a vehicle.")
        return self

    notification_consent: bool = True

    @field_validator("phone", mode="before")
    @classmethod
    def normalize_phone(cls, value):
        return _normalize_optional_phone(value)

    @field_validator("zone_id", "country", mode="before")
    @classmethod
    def normalize_optional_strings(cls, value):
        return _normalize_optional_text(value)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        if isinstance(value, str):
            return value.strip().lower()
        return value

    @field_validator("display_name", mode="before")
    @classmethod
    def normalize_display_name(cls, value):
        if isinstance(value, str):
            return value.strip()
        return value


class LoginRequest(BaseModel):
    identifier: str = Field(
        ...,
        min_length=3,
        max_length=254,
    )

    password: str = Field(
        ...,
        min_length=1,
        max_length=128,
    )

    @field_validator("identifier", mode="before")
    @classmethod
    def normalize_identifier(cls, value):
        if isinstance(value, str):
            return value.strip()
        return value


class AuthUserResponse(BaseModel):
    user_id: str
    display_name: str | None = None
    role: str
    email: str | None = None
    phone: str | None = None
    zone_id: str | None = None
    country: str | None = None
    preferred_language: str = "en"


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: AuthUserResponse


OtpPurpose = Literal["register", "login", "admin_login"]


class OTPRequiredResponse(BaseModel):
    requires_otp: bool = True
    user_id: str
    email: str
    purpose: OtpPurpose
    otp_token: str
    expires_in_seconds: int = 600
    resend_after_seconds: int = 60
    delivery_channel: Literal["email"] = "email"
    email_provider: str = "none"
    message: str = "A 6-digit verification code has been sent to your email."


class VerifyOTPRequest(BaseModel):
    otp_token: str = Field(..., min_length=20, max_length=4096)
    code: str = Field(..., pattern=r"^\d{6}$", description="6-digit OTP code")
    user_id: str | None = Field(default=None, min_length=1, max_length=100)


class ResendOTPRequest(BaseModel):
    otp_token: str = Field(..., min_length=20, max_length=4096)
