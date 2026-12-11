import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { formatDateRange, formatPrice } from '../../core/format';
import { Course, apiErrorMessage } from '../../core/models';

@Component({
  selector: 'app-admin-courses',
  imports: [RouterLink],
  styleUrl: '../admin-shared.css',
  template: `
    <div class="head">
      <h1>Courses</h1>
      <a routerLink="/admin/courses/new" class="btn btn-primary">+ New course</a>
    </div>

    @if (error()) {
      <div class="alert alert-error" role="alert">{{ error() }}</div>
    }

    <div class="panel">
      @if (loading()) {
        <div class="empty">Loading…</div>
      } @else if (!courses().length) {
        <div class="empty">No courses yet. Add one with “New course”, including its dates and price.</div>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Course</th>
                <th scope="col">Price</th>
                <th scope="col">Next date</th>
                <th scope="col">Status</th>
                <th scope="col"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (c of courses(); track c.id) {
                <tr>
                  <td>
                    <a [routerLink]="['/admin/courses', c.id]"><strong>{{ c.title }}</strong></a>
                    @if (c.category) { <div class="muted">{{ c.category }}</div> }
                  </td>
                  <td>{{ price(c) }}</td>
                  <td>
                    {{ nextDate(c) }}
                    <div class="muted">{{ upcomingCount(c) }} upcoming · {{ c.sessions.length }} total</div>
                  </td>
                  <td>
                    <span class="badge" [class.badge-live]="c.is_published" [class.badge-draft]="!c.is_published">
                      {{ c.is_published ? 'Live' : 'Draft' }}
                    </span>
                  </td>
                  <td>
                    <div class="row-actions">
                      <button type="button" class="btn btn-outline btn-sm" [disabled]="busyId() === c.id" (click)="togglePublish(c)">
                        {{ c.is_published ? 'Unpublish' : 'Publish' }}
                      </button>
                      <a [routerLink]="['/admin/courses', c.id]" class="btn btn-outline btn-sm">Edit</a>
                      <button type="button" class="btn btn-danger btn-sm" [disabled]="busyId() === c.id" (click)="remove(c)">Delete</button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class AdminCoursesComponent {
  private api = inject(ApiService);

  courses = signal<Course[]>([]);
  loading = signal(true);
  busyId = signal<number | null>(null);
  error = signal<string | null>(null);

  private today = new Date().toISOString().slice(0, 10);

  constructor() {
    this.api.adminCourses().subscribe({
      next: (c) => {
        this.courses.set(c);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err, "Couldn't load courses."));
      },
    });
  }

  price(c: Course): string {
    return formatPrice(c.price_cents);
  }

  private upcoming(c: Course) {
    return c.sessions.filter((s) => (s.end_date || s.start_date) >= this.today);
  }

  upcomingCount(c: Course): number {
    return this.upcoming(c).length;
  }

  nextDate(c: Course): string {
    const next = this.upcoming(c)[0];
    return next ? formatDateRange(next.start_date, next.end_date) : '—';
  }

  togglePublish(c: Course): void {
    this.busyId.set(c.id);
    this.error.set(null);
    this.api.updateCourse(c.id, { is_published: !c.is_published }).subscribe({
      next: (updated) => {
        this.courses.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
        this.busyId.set(null);
      },
      error: (err) => {
        this.busyId.set(null);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  remove(c: Course): void {
    if (!confirm(`Delete “${c.title}” and all of its dates? This can't be undone.`)) return;
    this.busyId.set(c.id);
    this.error.set(null);
    this.api.deleteCourse(c.id).subscribe({
      next: () => {
        this.courses.update((list) => list.filter((x) => x.id !== c.id));
        this.busyId.set(null);
      },
      error: (err) => {
        this.busyId.set(null);
        this.error.set(apiErrorMessage(err));
      },
    });
  }
}
