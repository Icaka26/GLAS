type SpeechResultEvent = { results?: { transcript?: string }[] };
type SpeechEventName = "result" | "end" | "error";

type SpeechRecognitionModule = {
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  start: (options: {
    lang: string;
    interimResults: boolean;
    continuous: boolean;
    requiresOnDeviceRecognition: boolean;
  }) => void;
};

type SpeechPackage = {
  ExpoSpeechRecognitionModule: SpeechRecognitionModule;
  useSpeechRecognitionEvent: (
    event: SpeechEventName,
    handler: (event: SpeechResultEvent) => void,
  ) => void;
};

// expo-speech-recognition ships native code and is not included in Expo Go.
// Loading it defensively keeps the rest of the app usable there; voice input
// simply falls back to typing.
let speech: SpeechPackage | null = null;
try {
  speech = require("expo-speech-recognition") as SpeechPackage;
} catch {
  speech = null;
}

export const voiceInputAvailable = speech !== null;

export function useVoiceSpeechEvent(
  event: SpeechEventName,
  handler: (event: SpeechResultEvent) => void,
): void {
  if (speech) speech.useSpeechRecognitionEvent(event, handler);
}

export async function requestVoicePermission(): Promise<boolean> {
  if (!speech) return false;
  const permission = await speech.ExpoSpeechRecognitionModule.requestPermissionsAsync();
  return permission.granted;
}

export function startVoiceRecognition(): boolean {
  if (!speech) return false;
  speech.ExpoSpeechRecognitionModule.start({
    lang: "bg-BG",
    interimResults: false,
    continuous: false,
    requiresOnDeviceRecognition: false,
  });
  return true;
}
