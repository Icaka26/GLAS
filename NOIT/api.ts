import { Analysis, ComplaintInput, Report } from '../types';

const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = await response.json();
    return body.detail || `Request failed (${response.status})`;
  } catch {
    return `Request failed (${response.status})`;
  }
}

export async function analyzeReport(
  photoUri: string,
  latitude: number,
  longitude: number,
  language: 'bg' | 'en',
): Promise<Analysis> {
  const form = new FormData();
  form.append('photo', {
    uri: photoUri,
    name: 'signal.jpg',
    type: 'image/jpeg',
  } as unknown as Blob);
  form.append('latitude', String(latitude));
  form.append('longitude', String(longitude));
  form.append('language', language);
  const response = await fetch(`${API_URL}/api/v1/reports/analyze`, {
    method: 'POST',
    body: form,
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  return response.json();
}

export async function submitReport(
  photoUri: string,
  report: ComplaintInput,
): Promise<{ id: string; status: 'queued' | 'saved'; institution: string; message: string }> {
  const form = new FormData();
  form.append('photo', {
    uri: photoUri,
    name: 'signal.jpg',
    type: 'image/jpeg',
  } as unknown as Blob);
  form.append('report_data', JSON.stringify(report));
  const response = await fetch(`${API_URL}/api/v1/reports`, { method: 'POST', body: form });
  if (!response.ok) throw new Error(await errorMessage(response));
  return response.json();
}

export async function fetchMyReports(accessToken: string): Promise<Report[]> {
  const response = await fetch(`${API_URL}/api/v1/reports/mine`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  return response.json();
}

export function getApiUrl(): string {
  return API_URL;
}
