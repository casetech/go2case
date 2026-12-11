import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { Job, apiErrorMessage } from '../../core/models';

@Component({
  selector: 'app-admin-jobs',
  imports: [RouterLink, DatePipe],
  styleUrl: '../admin-shared.css',
  template: `
    <div class="head">
      <h1>Job board</h1>
      <a routerLink="/admin/jobs/new" class="btn btn-primary">+ New job</a>
    </div>

    @if (error()) {
      <div class="alert alert-error" role="alert">{{ error() }}</div>
    }

    <div class="panel">
      @if (loading()) {
        <div class="empty">Loading…</div>
      } @else if (!jobs().length) {
        <div class="empty">No jobs yet. Add your first opening with “New job”.</div>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Title</th>
                <th scope="col">Location</th>
                <th scope="col">Status</th>
                <th scope="col">Updated</th>
                <th scope="col"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (job of jobs(); track job.id) {
                <tr>
                  <td>
                    <a [routerLink]="['/admin/jobs', job.id]"><strong>{{ job.title }}</strong></a>
                    @if (job.department) { <div class="muted">{{ job.department }}</div> }
                  </td>
                  <td>{{ job.location || '—' }}</td>
                  <td>
                    <span class="badge" [class.badge-live]="job.is_published" [class.badge-draft]="!job.is_published">
                      {{ job.is_published ? 'Live' : 'Draft' }}
                    </span>
                  </td>
                  <td class="muted">{{ job.updated_at | date: 'mediumDate' }}</td>
                  <td>
                    <div class="row-actions">
                      <button type="button" class="btn btn-outline btn-sm" [disabled]="busyId() === job.id" (click)="togglePublish(job)">
                        {{ job.is_published ? 'Unpublish' : 'Publish' }}
                      </button>
                      <a [routerLink]="['/admin/jobs', job.id]" class="btn btn-outline btn-sm">Edit</a>
                      <button type="button" class="btn btn-danger btn-sm" [disabled]="busyId() === job.id" (click)="remove(job)">Delete</button>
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
export class AdminJobsComponent {
  private api = inject(ApiService);

  jobs = signal<Job[]>([]);
  loading = signal(true);
  busyId = signal<number | null>(null);
  error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.api.adminJobs().subscribe({
      next: (jobs) => {
        this.jobs.set(jobs);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err, "Couldn't load jobs."));
      },
    });
  }

  togglePublish(job: Job): void {
    this.busyId.set(job.id);
    this.error.set(null);
    this.api.updateJob(job.id, { is_published: !job.is_published }).subscribe({
      next: (updated) => {
        this.jobs.update((list) => list.map((j) => (j.id === updated.id ? updated : j)));
        this.busyId.set(null);
      },
      error: (err) => {
        this.busyId.set(null);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  remove(job: Job): void {
    if (!confirm(`Delete “${job.title}”? This can't be undone.`)) return;
    this.busyId.set(job.id);
    this.error.set(null);
    this.api.deleteJob(job.id).subscribe({
      next: () => {
        this.jobs.update((list) => list.filter((j) => j.id !== job.id));
        this.busyId.set(null);
      },
      error: (err) => {
        this.busyId.set(null);
        this.error.set(apiErrorMessage(err));
      },
    });
  }
}
