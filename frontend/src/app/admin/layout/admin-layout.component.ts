import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { RegistrationBadgeService } from '../registrations/registration-badge.service';

@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="admin">
      <header class="admin-bar">
        <div class="admin-wrap bar-inner">
          <span class="title">Case Technologies <span class="tag">Admin</span></span>
          <nav aria-label="Admin">
            <a routerLink="/admin/jobs" routerLinkActive="active">Job board</a>
            <a routerLink="/admin/courses" routerLinkActive="active">Courses</a>
            <a routerLink="/admin/registrations" routerLinkActive="active">
              Registrations
              @if (badge.newCount()) { <span class="badge-count" [attr.aria-label]="badge.newCount() + ' new'">{{ badge.newCount() }}</span> }
            </a>
            <a routerLink="/admin/videos" routerLinkActive="active">Videos</a>
            <a routerLink="/" target="_blank" rel="noopener">View site ↗</a>
            <button type="button" class="signout" (click)="auth.logout()">Sign out</button>
          </nav>
        </div>
      </header>
      <main class="admin-wrap admin-main">
        <router-outlet />
      </main>
    </div>
  `,
  styles: `
    .admin { min-height: 100vh; background: var(--bg-soft); }
    .admin-bar { background: var(--ink); color: #fff; }
    .admin-wrap { max-width: 1100px; margin: 0 auto; padding: 0 24px; }
    .bar-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; min-height: 64px; }
    .title { font-weight: 600; }
    .tag { font-size: 12px; font-weight: 600; background: var(--red-btn); padding: 3px 8px; border-radius: 4px; margin-left: 8px; }
    nav { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
    nav a, .signout { color: var(--soft-on-dark); text-decoration: none; font: 500 15px var(--sans); padding: 10px 12px; border-radius: 6px; background: none; border: 0; cursor: pointer; min-height: 44px; display: inline-flex; align-items: center; }
    nav a:hover, .signout:hover { color: #fff; background: var(--ink-2); }
    nav a.active { color: #fff; background: #262626; }
    .badge-count { background: var(--red-btn); color: #fff; font-size: 12px; font-weight: 600; border-radius: 999px; padding: 1px 7px; margin-left: 6px; }
    .admin-main { padding-top: 40px; padding-bottom: 80px; }
  `,
})
export class AdminLayoutComponent {
  auth = inject(AuthService);
  badge = inject(RegistrationBadgeService);

  constructor() {
    this.badge.refresh();
  }
}
