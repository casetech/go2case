import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { apiErrorMessage } from '../../core/models';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="login-page">
      <div class="login-card">
        <a routerLink="/" class="brand"><img src="case-logo.png" alt="Case Technologies home" width="72" height="80" /></a>
        <h1>Admin sign in</h1>

        @if (expired) {
          <div class="alert alert-error" role="status">Your session ended. Please sign in again.</div>
        }
        @if (error()) {
          <div class="alert alert-error" role="alert">{{ error() }}</div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="field">
            <label for="email">Email</label>
            <input id="email" class="input" type="email" formControlName="email" autocomplete="username" required />
          </div>
          <div class="field">
            <label for="password">Password</label>
            <input id="password" class="input" type="password" formControlName="password" autocomplete="current-password" required />
          </div>
          <button class="btn btn-dark" type="submit" [disabled]="busy()">
            {{ busy() ? 'Signing in…' : 'Sign in' }}
          </button>
        </form>
      </div>
    </main>
  `,
  styles: `
    .login-page { min-height: 100vh; display: grid; place-items: center; background: var(--ink); padding: 24px; }
    .login-card { width: 100%; max-width: 400px; background: #fff; border-radius: 12px; padding: 40px 32px; display: flex; flex-direction: column; gap: 20px; }
    .brand { align-self: center; }
    .brand img { display: block; height: 80px; width: auto; }
    h1 { font-size: 28px; font-weight: 600; }
    form { display: flex; flex-direction: column; gap: 16px; }
  `,
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);

  expired = !!inject(ActivatedRoute).snapshot.queryParamMap.get('expired');
  busy = signal(false);
  error = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  submit(): void {
    if (this.form.invalid) {
      this.error.set('Enter your email and password.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: () => this.router.navigate(['/admin/jobs']),
      error: (err) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err, "Couldn't sign in. Please try again."));
      },
    });
  }
}
