import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { Job } from '../../core/models';
import { SeoService, toDescription } from '../../core/seo.service';
import { jobPostingData } from '../../core/structured-data';

@Component({
  selector: 'app-job-detail',
  imports: [RouterLink, DatePipe],
  template: `
    <section class="page-hero">
      <div class="wrap">
        <a routerLink="/careers" class="back">← All positions</a>
        @if (job(); as j) {
          <h1>{{ j.title }}</h1>
          <p class="tags">
            @if (j.department) { <span>{{ j.department }}</span> }
            @if (j.location) { <span>{{ j.location }}</span> }
            <span>{{ j.employment_type }}</span>
            @if (j.clearance) { <span>Clearance: {{ j.clearance }}</span> }
          </p>
        } @else if (state() === 'missing') {
          <h1>Position not found</h1>
          <p>This position may have been filled or removed.</p>
        } @else if (state() === 'error') {
          <h1>Something went wrong</h1>
          <p>We couldn't load this position. Please try again shortly.</p>
        } @else {
          <h1>Loading…</h1>
        }
      </div>
    </section>

    @if (job(); as j) {
      <section class="section">
        <div class="wrap split">
          <article class="main">
            @if (j.summary) { <p class="lead summary">{{ j.summary }}</p> }
            <div class="description">{{ j.description }}</div>
          </article>
          <aside class="side">
            <div class="apply card">
              <h2>Interested?</h2>
              @if (applyHref(); as href) {
                <a class="btn btn-primary" [href]="href" [attr.target]="j.apply_url ? '_blank' : null" rel="noopener noreferrer">
                  Apply for this role
                </a>
              } @else {
                <a class="btn btn-primary" href="mailto:careers&#64;go2case.com">Email your resume</a>
              }
              <p class="posted">Posted {{ j.created_at | date: 'mediumDate' }}</p>
            </div>
          </aside>
        </div>
      </section>
    }
  `,
  styles: `
    .back { display: inline-block; color: var(--soft-on-dark); text-decoration: none; font-size: 15px; margin-bottom: 20px; }
    .back:hover { color: #fff; }
    .tags { display: flex; flex-wrap: wrap; gap: 8px; }
    .tags span { font-size: 14px; padding: 5px 12px; border: 1px solid var(--line-dark-2); border-radius: 999px; color: var(--soft-on-dark); }
    .summary { margin-top: 0; }
    .description { margin-top: 24px; font-size: 16px; line-height: 1.75; white-space: pre-line; }
    .apply { position: sticky; top: 24px; display: flex; flex-direction: column; gap: 16px; }
    .apply h2 { font-size: 20px; font-weight: 600; }
    .posted { margin: 0; font-size: 14px; color: var(--muted); }
  `,
})
export class JobDetailComponent {
  private api = inject(ApiService);
  private seo = inject(SeoService);

  /** Bound from the :id route parameter. */
  id = input.required<string>();

  job = signal<Job | null>(null);
  state = signal<'loading' | 'ready' | 'missing' | 'error'>('loading');

  applyHref = computed(() => {
    const j = this.job();
    if (!j) return null;
    if (j.apply_url) return j.apply_url;
    if (j.apply_email) return `mailto:${j.apply_email}?subject=${encodeURIComponent('Application: ' + j.title)}`;
    return null;
  });

  constructor() {
    effect(() => {
      const id = Number(this.id());
      this.state.set('loading');
      this.job.set(null);
      if (!Number.isInteger(id)) {
        this.state.set('missing');
        return;
      }
      this.api.publicJob(id).subscribe({
        next: (job) => {
          this.job.set(job);
          this.state.set('ready');
          const where = [job.location, job.employment_type].filter(Boolean).join(', ');
          this.seo.setPage({
            title: `${job.title}${job.location ? ' (' + job.location + ')' : ''} | Careers | Case Technologies`,
            description: toDescription(
              job.summary || `${job.title} at Case Technologies${where ? ' — ' + where : ''}. ${job.description}`,
            ),
          });
          this.seo.setStructuredData(jobPostingData(job));
        },
        error: (err) => {
          const missing = err?.status === 404;
          this.state.set(missing ? 'missing' : 'error');
          if (missing) this.seo.setNoIndex();
        },
      });
    });
  }
}
