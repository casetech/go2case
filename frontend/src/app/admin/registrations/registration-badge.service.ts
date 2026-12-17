import { Injectable, inject, signal } from '@angular/core';

import { ApiService } from '../../core/api.service';

/** Number of new (unanswered) registrations, shown next to "Registrations" in the admin menu. */
@Injectable({ providedIn: 'root' })
export class RegistrationBadgeService {
  private api = inject(ApiService);
  readonly newCount = signal(0);

  refresh(): void {
    this.api.registrationCounts().subscribe({
      next: (c) => this.newCount.set(c.new),
      error: () => {
        /* keep the last value */
      },
    });
  }
}
