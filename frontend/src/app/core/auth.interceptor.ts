import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { AuthService } from './auth.service';

/** Adds the admin token to admin API calls and handles expired sessions. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const isAdminCall = req.url.startsWith('/api/admin') || req.url === '/api/auth/me';
  if (!isAdminCall) return next(req);

  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token;
  const authed = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authed).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401) {
        auth.logout(false);
        router.navigate(['/admin/login'], { queryParams: { expired: 1 } });
      }
      return throwError(() => err);
    }),
  );
};
