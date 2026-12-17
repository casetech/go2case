export interface Job {
  id: number;
  title: string;
  department: string;
  location: string;
  employment_type: string;
  clearance: string | null;
  summary: string;
  description: string;
  apply_url: string | null;
  apply_email: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export type JobInput = Omit<Job, 'id' | 'created_at' | 'updated_at'>;

export interface Video {
  id: number;
  youtube_id: string;
  title: string;
  description: string;
  thumbnail_url: string;
  is_published: boolean;
  sort_order: number;
  created_at: string;
}

export interface VideoCreate {
  url: string;
  title?: string | null;
  description?: string;
  is_published?: boolean;
}

export type VideoUpdate = Partial<Pick<Video, 'title' | 'description' | 'is_published' | 'sort_order'>>;

export interface CourseSession {
  id?: number;
  start_date: string; // YYYY-MM-DD
  end_date: string | null;
  schedule: string;
  delivery: string;
  location: string;
  price_cents: number | null;
  seats: number | null;
  is_full: boolean;
}

export interface Course {
  id: number;
  title: string;
  category: string;
  summary: string;
  description: string;
  duration: string;
  price_cents: number | null;
  price_note: string;
  register_url: string | null;
  register_email: string | null;
  is_published: boolean;
  sort_order: number;
  sessions: CourseSession[];
  created_at: string;
  updated_at: string;
}

export type CourseInput = Omit<Course, 'id' | 'created_at' | 'updated_at'>;

export interface RegistrationCreate {
  session_id: number | null;
  name: string;
  email: string;
  phone: string;
  organization: string;
  seats: number;
  note: string;
  website: string; // honeypot, always empty for real visitors
}

export interface RegistrationReceipt {
  id: number;
  course_title: string;
  session_label: string;
  seats: number;
  amount_cents: number | null;
  payment_required: boolean;
  message: string;
}

export type RegistrationStatus = 'new' | 'contacted' | 'confirmed' | 'waitlisted' | 'cancelled';
export type PaymentStatus = 'not_started' | 'pending' | 'paid' | 'refunded' | 'failed' | 'not_required';

export interface Registration {
  id: number;
  course_id: number | null;
  session_id: number | null;
  course_title: string;
  session_label: string;
  name: string;
  email: string;
  phone: string;
  organization: string;
  seats: number;
  note: string;
  status: RegistrationStatus;
  admin_notes: string;
  amount_cents: number | null;
  currency: string;
  payment_status: PaymentStatus;
  created_at: string;
  updated_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

/** Pulls the message out of a FastAPI error response. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const detail = (err as { error?: { detail?: unknown } })?.error?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length && typeof detail[0]?.msg === 'string') {
    return detail[0].msg;
  }
  return fallback;
}
