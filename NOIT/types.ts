export type Category =
  | 'electricity'
  | 'water'
  | 'road'
  | 'streetlight'
  | 'waste'
  | 'public_space'
  | 'other';

export type Diagnosis = {
  category: Category;
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  explanation: string;
  emergency: boolean;
  emergency_reason?: string | null;
};

export type Address = {
  municipality?: string | null;
  settlement?: string | null;
  street?: string | null;
  oblast?: string | null;
  display_name?: string | null;
};

export type Routing = {
  institution: string;
  recipient_email?: string | null;
  municipality?: string | null;
  oblast?: string | null;
};

export type Analysis = {
  diagnosis: Diagnosis;
  address: Address;
  routing: Routing | null;
  maps_url: string;
  analysis_token: string;
};

export type ComplaintInput = {
  latitude: number;
  longitude: number;
  language: 'bg' | 'en';
  diagnosis: Diagnosis;
  address: Address;
  complaint: string;
  reply_to_email: string;
  analysis_token: string;
};

export type Draft = {
  id: string;
  photoUri: string;
  latitude: number;
  longitude: number;
  createdAt: string;
  status: 'pending';
};

export type Report = {
  id: string;
  status: string;
  category: string;
  severity: string;
  explanation: string;
  institution: string;
  created_at: string;
};
