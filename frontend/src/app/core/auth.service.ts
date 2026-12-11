import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';

import { TokenResponse } from './models';

const STORAGE_KEY = 'go2case.admin.session';

interface Session {
  token: string;
  expiresAt: number; // epoch ms
}

/**
 * Keeps the admin's sign-in token in sessionStorage, so closing the browser
 * signs them out.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private session = signal<Session | null>(this.load());

  readonly isSignedIn = computed(() => {
    const s = this.session();
    return !!s && s.expiresAt > Date.now();
  });

  get token(): string | null {
    const s = this.session();
    if (!s || s.expiresAt <= Date.now()) return null;
    return s.token;
  }

  login(email: string, password: string): Observable<TokenResponse> {
    return this.http.post<TokenResponse>('/api/auth/login', { email, password }).pipe(
      tap((res) => {
        const s: Session = { token: res.access_token, expiresAt: Date.now() + res.expires_in * 1000 };
        this.session.set(s);
        try {
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify(s));
        } catch {
          /* storage blocked: stay signed in for this tab only */
        }
      }),
    );
  }

  logout(redirect = true): void {
    this.session.set(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    if (redirect) this.router.navigate(['/admin/login']);
  }

  private load(): Session | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw) as Session;
      return s.expiresAt > Date.now() ? s : null;
    } catch {
      return null;
    }
  }
}
