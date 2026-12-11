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
