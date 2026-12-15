from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field

Category = Literal[
    "electricity", "water", "road", "streetlight", "waste", "public_space", "other"
]
Severity = Literal["low", "medium", "high", "critical"]


class Address(BaseModel):
    municipality: str | None = None
    settlement: str | None = None
    street: str | None = None
    oblast: str | None = None
    display_name: str | None = None


class Diagnosis(BaseModel):
    category: Category
    severity: Severity
    confidence: float = Field(ge=0, le=1)
    explanation: str = Field(min_length=10, max_length=2000)
    emergency: bool
    emergency_reason: str | None = None


class RoutingResult(BaseModel):
    institution: str
    recipient_email: EmailStr | None = None
    municipality: str | None = None
    oblast: str | None = None


class AnalyzeResponse(BaseModel):
    diagnosis: Diagnosis
    address: Address
    routing: RoutingResult | None
    maps_url: str
    analysis_token: str


class SubmitResponse(BaseModel):
    id: str
    status: Literal["queued", "saved"]
    institution: str
    recipient_email: EmailStr | None
    message: str


class ReportSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    status: str
    category: str
    severity: str
    explanation: str
    institution: str
    created_at: datetime


class ComplaintInput(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    language: Literal["bg", "en"] = "bg"
    diagnosis: Diagnosis
    address: Address
    complaint: str = Field(min_length=20, max_length=5000)
    reply_to_email: EmailStr
    analysis_token: str = Field(min_length=20)
