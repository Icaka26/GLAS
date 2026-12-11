from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, SecretStr

Category = Literal["electricity", "water", "municipal", "unknown"]
Severity = Literal["low", "medium", "high", "critical", "unknown"]
RoadContext = Literal["local_road", "national_road", "other"]
PhotoAssessment = Literal["no_obvious_issue", "possible_manipulation", "possible_location_mismatch", "uncertain"]
InfrastructureDomain = Literal[
    "electricity", "water_sewage", "municipal_street", "national_road", "emergency_112"
]
TemplateType = Literal["VIK", "ELECTRICITY", "MUNICIPALITY_APK", "ROAD_API"]


class LocationDetails(BaseModel):
    municipality: str = "Неизвестна община"
    settlement: str = "Неизвестно населено място"
    street: str = ""
    address: str = ""
    region: str = ""
    country_code: str = ""
    road_ref: str = ""


class RouteDetails(BaseModel):
    institution: str
    email: str
    municipality: str
    verified: bool
    available: bool
    note: str = ""
    template_type: TemplateType | None = None
    duty_phone: str | None = None


class AnalysisResult(BaseModel):
    analysis_id: UUID
    category: Category
    severity: Severity
    confidence: float = Field(ge=0, le=1)
    explanation_bg: str
    explanation_en: str
    complaint_bg: str
    location: LocationDetails
    route: RouteDetails
    route_options: dict[RoadContext, RouteDetails] = Field(default_factory=dict)
    emergency: bool = False
    emergency_reason: str = ""
    photo_assessment: PhotoAssessment = "uncertain"
    photo_assessment_note_bg: str = "Произходът и автентичността на снимката не могат да бъдат потвърдени автоматично."
    infrastructure_domain: InfrastructureDomain = "municipal_street"
    technical_risk_note_bg: str = ""


class AnalysisChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1000)


class AnalysisChatResponse(BaseModel):
    reply: str


class PasswordLoginRequest(BaseModel):
    email: EmailStr
    password: SecretStr = Field(min_length=8, max_length=128)


class PasswordLoginResponse(BaseModel):
    access_token: str
    refresh_token: str


class PublicMapReport(BaseModel):
    category: str
    severity: str
    status: str
    municipality: str
    latitude: float
    longitude: float
    created_at: str


class ReportCreated(BaseModel):
    id: UUID
    status: str
    institution: str
    institution_email: str
    created_at: str
    tracking_token: str
    test_delivery: bool = False
    template_type: TemplateType | None = None


class ReportSummary(BaseModel):
    id: UUID
    category: str
    severity: str
    status: str
    institution: str
    municipality: str
    address: str
    created_at: str
    template_type: TemplateType | None = None
    email_template_used: TemplateType | None = None
    sms_status: str | None = None
