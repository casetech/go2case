import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { Job } from '../../core/models';

@Component({
  selector: 'app-careers',
  imports: [RouterLink],
  template: `
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Careers</p>
        <h1>Build technology that serves the public.</h1>
        <p>Join engineers, architects and program managers modernizing the systems agencies depend on.</p>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        @if (state() === 'loading') {
          <p class="lead">Loading open positions…</p>
        } @else if (state() === 'error') {
          <div class="alert alert-error" role="alert">We couldn't load open positions right now. Please try again shortly.</div>
        } @else if (!jobs().length) {
          <div class="empty">
            <h2 class="h2">No open positions right now</h2>
            <p class="lead">
              We're always glad to hear from cleared engineers and cloud specialists.
              Send your resume to <a href="mailto:careers&#64;go2case.com">careers&#64;go2case.com</a>.
            </p>
          </div>
        } @else {
          <div class="filters">
            <div class="field grow">
              <label for="q">Search</label>
              <input id="q" class="input" type="search" placeholder="Title, skill or location"
                     [value]="query()" (input)="query.set($any($event.target).value)" />
            </div>
            @if (departments().length > 1) {
              <div class="field">
                <label for="dept">Department</label>
                <select id="dept" class="select" [value]="department()" (change)="department.set($any($event.target).value)">
                  <option value="">All departments</option>
                  @for (d of departments(); track d) {
                    <option [value]="d">{{ d }}</option>
                  }
                </select>
              </div>
            }
          </div>

          <p class="count" aria-live="polite">{{ filtered().length }} open {{ filtered().length === 1 ? 'position' : 'positions' }}</p>

          <ul class="job-list">
            @for (job of filtered(); track job.id) {
              <li>
                <a [routerLink]="['/careers', job.id]" class="job-row">
                  <div class="job-main">
                    <h2>{{ job.title }}</h2>
                    @if (job.summary) { <p>{{ job.summary }}</p> }
                  </div>
                  <div class="job-tags">
                    @if (job.department) { <span>{{ job.department }}</span> }
                    @if (job.location) { <span>{{ job.location }}</span> }
                    <span>{{ job.employment_type }}</span>
                    @if (job.clearance) { <span class="clr">{{ job.clearance }}</span> }
                  </div>
                </a>
              </li>
            } @empty {
              <li class="lead">No positions match your search.</li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end; }
    .grow { flex: 1 1 320px; }
    .count { margin: 28px 0 12px; font-size: 14px; color: var(--muted); }
    .job-list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
    .job-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; padding: 28px 4px; border-bottom: 1px solid var(--line); text-decoration: none; color: inherit; }
    .job-row:hover h2 { color: var(--red); }
    .job-main { flex: 1 1 420px; min-width: 0; }
    .job-main h2 { font-size: 22px; font-weight: 600; letter-spacing: -0.01em; }
    .job-main p { margin: 8px 0 0; font-size: 15px; line-height: 1.6; color: var(--muted); }
    .job-tags { display: flex; flex-wrap: wrap; gap: 8px; align-content: flex-start; }
    .job-tags span { font-size: 13px; padding: 5px 10px; border: 1px solid var(--line); border-radius: 999px; color: var(--muted); }
    .job-tags .clr { border-color: #F0B3BC; color: var(--red); }
    .empty { max-width: 640px; }
  `,
})
export class CareersComponent {
  private api = inject(ApiService);

  jobs = signal<Job[]>([]);
  state = signal<'loading' | 'ready' | 'error'>('loading');
  query = signal('');
  department = signal('');

  departments = computed(() =>
    [...new Set(this.jobs().map((j) => j.department).filter(Boolean))].sort(),
  );

  filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const dept = this.department();
    return this.jobs().filter((j) => {
      if (dept && j.department !== dept) return false;
      if (!q) return true;
      return [j.title, j.summary, j.location, j.department, j.description, j.clearance ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  });

  constructor() {
    this.api.publicJobs().subscribe({
      next: (jobs) => {
        this.jobs.set(jobs);
        this.state.set('ready');
      },
      error: () => this.state.set('error'),
    });
  }
}
