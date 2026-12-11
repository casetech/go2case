import { Component, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { JobInput, apiErrorMessage } from '../../core/models';

@Component({
  selector: 'app-job-form',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: '../admin-shared.css',
  template: `
    <div class="head">
      <h1>{{ isNew() ? 'New job' : 'Edit job' }}</h1>
      <a routerLink="/admin/jobs" class="btn btn-outline">Back to job board</a>
    </div>

    @if (error()) {
      <div class="alert alert-error" role="alert">{{ error() }}</div>
    }

    @if (loading()) {
      <div class="panel empty">Loading…</div>
    } @else {
      <form class="panel form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <div class="field">
          <label for="title">Job title *</label>
          <input id="title" class="input" formControlName="title" maxlength="200" required />
        </div>

        <div class="cols">
          <div class="field">
            <label for="department">Department</label>
            <input id="department" class="input" formControlName="department" placeholder="Engineering" maxlength="120" />
          </div>
          <div class="field">
            <label for="location">Location</label>
            <input id="location" class="input" formControlName="location" placeholder="Remote, Washington DC" maxlength="120" />
          </div>
          <div class="field">
            <label for="type">Employment type</label>
            <select id="type" class="select" formControlName="employment_type">
              @for (t of employmentTypes; track t) { <option [value]="t">{{ t }}</option> }
            </select>
          </div>
          <div class="field">
            <label for="clearance">Clearance required</label>
            <input id="clearance" class="input" formControlName="clearance" placeholder="Public Trust, Secret, TS/SCI…" maxlength="120" />
          </div>
        </div>

        <div class="field">
          <label for="summary">Short summary</label>
          <input id="summary" class="input" formControlName="summary" maxlength="500" />
          <span class="hint">One sentence shown on the careers list.</span>
        </div>

        <div class="field">
          <label for="description">Full description</label>
          <textarea id="description" class="textarea" formControlName="description" rows="12"></textarea>
          <span class="hint">Responsibilities, requirements and benefits. Line breaks are kept.</span>
        </div>

        <div class="cols">
          <div class="field">
            <label for="apply_url">Application link</label>
            <input id="apply_url" class="input" type="url" formControlName="apply_url" placeholder="https://…" maxlength="500" />
          </div>
          <div class="field">
            <label for="apply_email">Or application email</label>
            <input id="apply_email" class="input" type="email" formControlName="apply_email" placeholder="careers&#64;go2case.com" maxlength="255" />
          </div>
        </div>
        <span class="hint">If both are empty, applicants are asked to email careers&#64;go2case.com.</span>

        <label class="check">
          <input type="checkbox" formControlName="is_published" />
          Published (visible on the careers page)
        </label>

        <div class="actions">
          <button type="submit" class="btn btn-primary" [disabled]="saving()">
            {{ saving() ? 'Saving…' : isNew() ? 'Create job' : 'Save changes' }}
          </button>
          <a routerLink="/admin/jobs" class="btn btn-outline">Cancel</a>
        </div>
      </form>
    }
  `,
  styles: `
    .form { padding: 32px; display: flex; flex-direction: column; gap: 20px; }
    .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px; }
    .actions { display: flex; gap: 12px; flex-wrap: wrap; }
    .hint { font-size: 13px; color: var(--muted); }
  `,
})
export class JobFormComponent {
  private fb = inject(FormBuilder);
  private api = inject(ApiService);
  private router = inject(Router);

  /** Bound from the :id route parameter; undefined on /admin/jobs/new. */
  id = input<string | undefined>(undefined);
  isNew = signal(true);
  loading = signal(false);
  saving = signal(false);
  error = signal<string | null>(null);

  employmentTypes = ['Full-time', 'Part-time', 'Contract', 'Contract-to-hire', 'Internship'];

  form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    department: [''],
    location: [''],
    employment_type: ['Full-time'],
    clearance: [''],
    summary: [''],
    description: [''],
    apply_url: [''],
    apply_email: ['', Validators.email],
    is_published: [false],
  });

  constructor() {
    effect(() => {
      const id = this.id();
      this.isNew.set(!id);
      if (!id) return;
      this.loading.set(true);
      this.api.adminJob(Number(id)).subscribe({
        next: (job) => {
          this.form.reset({
            title: job.title,
            department: job.department,
            location: job.location,
            employment_type: job.employment_type,
            clearance: job.clearance ?? '',
            summary: job.summary,
            description: job.description,
            apply_url: job.apply_url ?? '',
            apply_email: job.apply_email ?? '',
            is_published: job.is_published,
          });
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(err, "Couldn't load this job."));
        },
      });
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(
        this.form.controls.title.invalid ? 'A job title is required.' : 'Check the application email address.',
      );
      return;
    }
    const v = this.form.getRawValue();
    const applyUrl = v.apply_url.trim();
    if (applyUrl && !/^https?:\/\//i.test(applyUrl)) {
      this.error.set('The application link must start with http:// or https://');
      return;
    }
    const body: JobInput = {
      ...v,
      title: v.title.trim(),
      clearance: v.clearance.trim() || null,
      apply_url: applyUrl || null,
      apply_email: v.apply_email.trim() || null,
    };

    this.saving.set(true);
    this.error.set(null);
    const id = this.id();
    const req = id ? this.api.updateJob(Number(id), body) : this.api.createJob(body);
    req.subscribe({
      next: () => this.router.navigate(['/admin/jobs']),
      error: (err) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err, "Couldn't save the job."));
      },
    });
  }
}
