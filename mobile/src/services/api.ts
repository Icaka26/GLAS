import type {
  Analysis,
  ChatTurn,
  Location,
  PublicMapReport,
  ReportCreated,
  ReportSummary,
  RoadContext,
  TemplateType,
} from "../types";

const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "");

export type AppConfig = {
  live_dispatch_enabled: boolean;
  test_delivery_enabled: boolean;
};

function requireApiUrl(): string {
  if (!API_URL) {
    throw new Error(
      "Липсва EXPO_PUBLIC_API_URL. Копирайте mobile/.env.example като mobile/.env и задайте адреса на API сървъра.",
    );
  }
  return API_URL;
}

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof body.detail === "string" ? body.detail : `Заявката е неуспешна (${response.status}).`;
    throw new Error(detail);
  }
  return body as T;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const base = requireApiUrl();
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, init);
  } catch {
    throw new Error(
      `Няма връзка с API сървъра на ${base}. Проверете дали backend работи и дали адресът е достъпен от телефона.`,
    );
  }
  return readJson<T>(response);
}

async function appendPhoto(form: FormData, photoUri: string): Promise<void> {
  const isPng = photoUri.toLowerCase().split("?")[0].endsWith(".png");
  const name = isPng ? "signal.png" : "signal.jpg";
  const mimeType = isPng ? "image/png" : "image/jpeg";

  if (/^https?:\/\//i.test(photoUri)) {
    let response: Response;
    try {
      response = await fetch(photoUri);
    } catch {
      throw new Error("Не успяхме да заредим примерната снимка. Проверете интернет връзката.");
    }
    if (!response.ok) {
      throw new Error("Не успяхме да заредим примерната снимка. Проверете интернет връзката.");
    }
    const photo = await response.blob();
    form.append("image", photo, name);
    return;
  }

  form.append(
    "image",
    {
      uri: photoUri,
      name,
      type: mimeType,
    } as unknown as Blob,
  );
}

export async function fetchAppConfig(): Promise<AppConfig> {
  return request<AppConfig>("/api/v1/app-config");
}

export async function analyzePhoto(photoUri: string, location: Location): Promise<Analysis> {
  const form = new FormData();
  form.append("latitude", String(location.latitude));
  form.append("longitude", String(location.longitude));
  await appendPhoto(form, photoUri);
  return request<Analysis>("/api/v1/reports/analyze", {
    method: "POST",
    body: form,
  });
}

export async function chatAboutAnalysis(
  analysisId: string,
  photoUri: string,
  message: string,
  history: ChatTurn[],
): Promise<{ reply: string }> {
  const form = new FormData();
  form.append("message", message);
  form.append("history_json", JSON.stringify(history));
  await appendPhoto(form, photoUri);
  return request<{ reply: string }>(`/api/v1/reports/${analysisId}/chat`, {
    method: "POST",
    body: form,
  });
}

export async function createReport(
  analysisId: string,
  reporterEmail: string,
  reporterPhone: string,
  complaint: string,
  photoUri: string,
  roadContext?: RoadContext,
  accessToken?: string,
  testDelivery = false,
): Promise<ReportCreated> {
  const form = new FormData();
  form.append("analysis_id", analysisId);
  form.append("reporter_email", reporterEmail);
  form.append("reporter_phone", reporterPhone);
  form.append("complaint_bg", complaint);
  if (roadContext) form.append("road_context", roadContext);
  if (testDelivery) form.append("test_delivery", "true");
  await appendPhoto(form, photoUri);
  return request<ReportCreated>("/api/v1/reports/submit", {
    method: "POST",
    body: form,
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
  });
}

export async function fetchHistory(accessToken: string): Promise<ReportSummary[]> {
  return request<ReportSummary[]>("/api/v1/reports", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

export async function fetchPublicMapReports(): Promise<PublicMapReport[]> {
  return request<PublicMapReport[]>("/api/v1/map/reports");
}

export async function loginWithPassword(
  email: string,
  password: string,
): Promise<{ access_token: string; refresh_token: string }> {
  return request<{ access_token: string; refresh_token: string }>("/api/v1/auth/password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

export async function fetchReportStatus(reportId: string, trackingToken: string): Promise<{
  status: string;
  institution: string;
  template_type?: TemplateType;
  sms_status?: string;
}> {
  const body = await request<{
    status: string;
    institution: string;
    template_type?: TemplateType;
    sms_status?: string;
  }>(`/api/v1/reports/${reportId}/status`, {
    headers: { "X-Report-Token": trackingToken },
  });
  return body;
}

export async function findDuplicateCluster(
  latitude: number,
  longitude: number,
  category: "electricity" | "water" | "municipal",
): Promise<{ cluster: null | { report_id: string; confirmation_count: number; status: string } }> {
  const form = new FormData();
  form.append("latitude", String(latitude));
  form.append("longitude", String(longitude));
  form.append("category", category);
  return request("/api/v1/reports/cluster", { method: "POST", body: form });
}

export async function confirmReport(reportId: string, deviceId: string): Promise<{ confirmation_count: number }> {
  const form = new FormData();
  form.append("report_id", reportId);
  form.append("device_id", deviceId);
  return request("/api/v1/reports/confirm", { method: "POST", body: form });
}
