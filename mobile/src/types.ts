export type Location = {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
};

export type RoadContext = "local_road" | "national_road" | "other";
export type TemplateType = "VIK" | "ELECTRICITY" | "MUNICIPALITY_APK" | "ROAD_API";
export type InfrastructureDomain =
  | "electricity"
  | "water_sewage"
  | "municipal_street"
  | "national_road"
  | "emergency_112";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type Route = {
  institution: string;
  email: string;
  municipality: string;
  verified: boolean;
  available: boolean;
  note: string;
  template_type?: TemplateType;
  duty_phone?: string;
};

export type Analysis = {
  analysis_id: string;
  category: "electricity" | "water" | "municipal" | "unknown";
  severity: string;
  confidence: number;
  explanation_bg: string;
  explanation_en: string;
  complaint_bg: string;
  location: {
    municipality: string;
    settlement: string;
    street: string;
    address: string;
    region: string;
    road_ref: string;
  };
  route: Route;
  route_options: Partial<Record<RoadContext, Route>>;
  emergency: boolean;
  emergency_reason: string;
  photo_assessment: "no_obvious_issue" | "possible_manipulation" | "possible_location_mismatch" | "uncertain";
  photo_assessment_note_bg: string;
  infrastructure_domain: InfrastructureDomain;
  technical_risk_note_bg: string;
};

export type LocalDraft = {
  id: string;
  photoUri: string;
  location: Location;
  createdAt: string;
  /** Built-in or user-picked photo used only to preview the AI image check. */
  isSample?: boolean;
  /** The draft can be analysed but never dispatched. */
  isTest?: boolean;
  locationSource?: "device_gps";
};

export type ReportCreated = {
  id: string;
  status: string;
  institution: string;
  institution_email: string;
  created_at: string;
  tracking_token: string;
  test_delivery: boolean;
  template_type?: TemplateType;
};

export type ReportSummary = {
  id: string;
  category: string;
  severity: string;
  status: string;
  institution: string;
  municipality: string;
  address: string;
  created_at: string;
  template_type?: TemplateType;
  email_template_used?: TemplateType;
  sms_status?: string;
};

export type PublicMapReport = {
  category: string;
  severity: string;
  status: string;
  municipality: string;
  latitude: number;
  longitude: number;
  created_at: string;
};
