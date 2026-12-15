import { Analysis, ComplaintInput } from '../types';

export function createComplaint(
  analysis: Analysis,
  latitude: number,
  longitude: number,
  email: string,
  language: 'bg' | 'en',
): ComplaintInput {
  const address = analysis.address.display_name || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  const recipient = analysis.routing?.institution || (language === 'bg' ? 'компетентната институция' : 'the responsible authority');
  const complaint = language === 'bg'
    ? `До ${recipient},\n\nПодавам сигнал за установен инфраструктурен проблем на адрес: ${address}.\n\n${analysis.diagnosis.explanation}\n\nМоля да бъде извършена проверка и необходимият ремонт. Координати: ${latitude}, ${longitude}.\nКарта: ${analysis.maps_url}`
    : `To ${recipient},\n\nI am reporting an infrastructure issue at: ${address}.\n\n${analysis.diagnosis.explanation}\n\nPlease inspect and carry out the necessary repair. Coordinates: ${latitude}, ${longitude}.\nMap: ${analysis.maps_url}`;
  return {
    latitude,
    longitude,
    language,
    diagnosis: analysis.diagnosis,
    address: analysis.address,
    complaint,
    reply_to_email: email,
    analysis_token: analysis.analysis_token,
  };
}
