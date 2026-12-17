import { Component, effect, inject, input, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { centsToDollars, dollarsToCents } from '../../core/format';
import { CourseInput, CourseSession, apiErrorMessage } from '../../core/models';

@Component({
  selector: 'app-course-form',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: '../admin-shared.css',
  template: `
    <div class="head">
      <h1>{{ isNew() ? 'New course' : 'Edit course' }}</h1>
      <a routerLink="/admin/courses" class="btn btn-outline">Back to courses</a>
    </div>

    @if (error()) {
      <div class="alert alert-error" role="alert">{{ error() }}</div>
    }

    @if (loading()) {
      <div class="panel empty">Loading…</div>
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" novalidate class="stack">
        <fieldset class="panel form">
          <legend>Course details</legend>
          <div class="field">
            <label for="title">Course title *</label>
            <input id="title" class="input" formControlName="title" maxlength="200" required />
          </div>
          <div class="cols">
            <div class="field">
              <label for="category">Category</label>
              <input id="category" class="input" formControlName="category" placeholder="Cloud, DevSecOps, Agile…" maxlength="120" />
            </div>
            <div class="field">
              <label for="duration">Length</label>
              <input id="duration" class="input" formControlName="duration" placeholder="3 days" maxlength="120" />
            </div>
            <div class="field">
              <label for="sort">Display order</label>
              <input id="sort" class="input" type="number" formControlName="sort_order" />
              <span class="hint">Lower numbers show first.</span>
            </div>
          </div>
          <div class="field">
            <label for="summary">Short summary</label>
            <input id="summary" class="input" formControlName="summary" maxlength="500" />
            <span class="hint">One sentence shown on the courses page.</span>
          </div>
          <div class="field">
            <label for="description">Full description</label>
            <textarea id="description" class="textarea" formControlName="description" rows="10"></textarea>
            <span class="hint">Who it's for, what's covered, prerequisites. Line breaks are kept.</span>
          </div>
        </fieldset>

        <fieldset class="panel form">
          <legend>Pricing and registration</legend>
          <div class="cols">
            <div class="field">
              <label for="price">Price (USD)</label>
              <div class="money"><span aria-hidden="true">$</span><input id="price" class="input" formControlName="price" inputmode="decimal" placeholder="1495" /></div>
              <span class="hint">Leave blank to show “Contact us”. Enter 0 for free.</span>
            </div>
            <div class="field">
              <label for="price_note">Price note</label>
              <input id="price_note" class="input" formControlName="price_note" placeholder="per person" maxlength="120" />
            </div>
          </div>
          <div class="cols">
            <div class="field">
              <label for="register_url">Registration link</label>
              <input id="register_url" class="input" type="url" formControlName="register_url" placeholder="https://… (Eventbrite, form, checkout)" maxlength="500" />
            </div>
            <div class="field">
              <label for="register_email">Or registration email</label>
              <input id="register_email" class="input" type="email" formControlName="register_email" placeholder="training&#64;go2case.com" maxlength="255" />
            </div>
          </div>
          <span class="hint">If both are empty, the Register button emails training&#64;go2case.com.</span>
        </fieldset>

        <fieldset class="panel form">
          <legend>Dates</legend>
          <p class="hint top">Each row is one class. Past dates are hidden from the public automatically. Leave a row's price blank to use the course price.</p>

          <div formArrayName="sessions" class="sessions">
            @for (s of sessions.controls; track s; let i = $index) {
              <div class="session" [formGroupName]="i">
                <div class="session-head">
                  <strong>Class {{ i + 1 }}</strong>
                  <button type="button" class="btn btn-danger btn-sm" (click)="removeSession(i)">Remove</button>
                </div>
                <div class="cols">
                  <div class="field">
                    <label [for]="'start' + i">Start date *</label>
                    <input [id]="'start' + i" class="input" type="date" formControlName="start_date" required />
                  </div>
                  <div class="field">
                    <label [for]="'end' + i">End date</label>
                    <input [id]="'end' + i" class="input" type="date" formControlName="end_date" />
                  </div>
                  <div class="field">
                    <label [for]="'sched' + i">Time</label>
                    <input [id]="'sched' + i" class="input" formControlName="schedule" placeholder="9:00 AM – 5:00 PM ET" maxlength="120" />
                  </div>
                </div>
                <div class="cols">
                  <div class="field">
                    <label [for]="'deliv' + i">Format</label>
                    <select [id]="'deliv' + i" class="select" formControlName="delivery">
                      @for (d of deliveryOptions; track d) { <option [value]="d">{{ d }}</option> }
                    </select>
                  </div>
                  <div class="field">
                    <label [for]="'loc' + i">Location</label>
                    <input [id]="'loc' + i" class="input" formControlName="location" placeholder="Washington, DC or Zoom" maxlength="200" />
                  </div>
                  <div class="field">
                    <label [for]="'sprice' + i">Price for this class</label>
                    <div class="money"><span aria-hidden="true">$</span><input [id]="'sprice' + i" class="input" formControlName="price" inputmode="decimal" placeholder="Course price" /></div>
                  </div>
                  <div class="field">
                    <label [for]="'seats' + i">Seats left</label>
                    <input [id]="'seats' + i" class="input" type="number" min="0" formControlName="seats" placeholder="Not shown" />
                  </div>
                </div>
                <label class="check">
                  <input type="checkbox" formControlName="is_full" />
                  Class is full (hides the Register button)
                </label>
              </div>
            } @empty {
              <p class="hint">No dates yet. The course will show “On request”.</p>
            }
          </div>
          <div>
            <button type="button" class="btn btn-outline" (click)="addSession()">+ Add a date</button>
          </div>
        </fieldset>

        <div class="panel form">
          <label class="check">
            <input type="checkbox" formControlName="is_published" />
            Published (visible on the courses page)
          </label>
          <div class="actions">
            <button type="submit" class="btn btn-primary" [disabled]="saving()">
              {{ saving() ? 'Saving…' : isNew() ? 'Create course' : 'Save changes' }}
            </button>
            <a routerLink="/admin/courses" class="btn btn-outline">Cancel</a>
          </div>
        </div>
      </form>
    }
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 20px; }
    .form { padding: 28px 32px; display: flex; flex-direction: column; gap: 18px; margin: 0; min-width: 0; }
    legend { font-size: 18px; font-weight: 600; padding: 0; float: left; width: 100%; margin-bottom: 4px; }
    .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; }
    .hint { font-size: 13px; color: var(--muted); margin: 0; }
    .hint.top { margin-top: -6px; }
    .money { display: flex; align-items: center; gap: 6px; }
    .money span { color: var(--muted); }
    .sessions { display: flex; flex-direction: column; gap: 16px; }
    .session { border: 1px solid var(--line); border-radius: 8px; padding: 20px; display: flex; flex-direction: column; gap: 14px; background: #FCFCFC; }
    .session-head { display: flex; justify-content: space-between; align-items: center; }
    .actions { display: flex; gap: 12px; flex-wrap: wrap; }
  `,
})
export class CourseFormComponent {
  private fb = inject(FormBuilder);
  private api = inject(ApiService);
  private router = inject(Router);

  id = input<string | undefined>(undefined);
  isNew = signal(true);
  loading = signal(false);
  saving = signal(false);
  error = signal<string | null>(null);

  deliveryOptions = ['Virtual', 'In person', 'Hybrid'];

  form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    category: [''],
    duration: [''],
    sort_order: [0],
    summary: [''],
    description: [''],
    price: [''],
    price_note: ['per person'],
    register_url: [''],
    register_email: ['', Validators.email],
    is_published: [false],
    sessions: this.fb.array<FormGroup>([]),
  });

  get sessions(): FormArray<FormGroup> {
    return this.form.controls.sessions;
  }

  constructor() {
    effect(() => {
      const id = this.id();
      this.isNew.set(!id);
      if (!id) return;
      this.loading.set(true);
      this.api.adminCourse(Number(id)).subscribe({
        next: (c) => {
          this.sessions.clear();
          c.sessions.forEach((s) => this.addSession(s));
          this.form.patchValue({
            title: c.title,
            category: c.category,
            duration: c.duration,
            sort_order: c.sort_order,
            summary: c.summary,
            description: c.description,
            price: centsToDollars(c.price_cents),
            price_note: c.price_note,
            register_url: c.register_url ?? '',
            register_email: c.register_email ?? '',
            is_published: c.is_published,
          });
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(err, "Couldn't load this course."));
        },
      });
    });
  }

  addSession(s?: CourseSession): void {
    this.sessions.push(
      this.fb.nonNullable.group({
        id: [s?.id ?? (null as number | null)],
        start_date: [s?.start_date ?? '', Validators.required],
        end_date: [s?.end_date ?? ''],
        schedule: [s?.schedule ?? ''],
        delivery: [s?.delivery ?? 'Virtual'],
        location: [s?.location ?? ''],
        price: [centsToDollars(s?.price_cents)],
        seats: [s?.seats ?? (null as number | null)],
        is_full: [s?.is_full ?? false],
      }),
    );
  }

  removeSession(i: number): void {
    this.sessions.removeAt(i);
  }

  save(): void {
    this.error.set(null);
    const v = this.form.getRawValue();

    if (!v.title.trim()) return this.fail('A course title is required.');
    if (this.form.controls.register_email.invalid) return this.fail('Check the registration email address.');
    const registerUrl = v.register_url.trim();
    if (registerUrl && !/^https?:\/\//i.test(registerUrl)) {
      return this.fail('The registration link must start with http:// or https://');
    }
    const price = dollarsToCents(v.price);
    if (Number.isNaN(price)) return this.fail('Enter the course price as a number, like 1495 or 1495.50.');

    const sessions: CourseSession[] = [];
    for (const [i, raw] of (v.sessions as Record<string, any>[]).entries()) {
      const n = i + 1;
      if (!raw['start_date']) return this.fail(`Class ${n} needs a start date.`);
      if (raw['end_date'] && raw['end_date'] < raw['start_date']) {
        return this.fail(`Class ${n}: the end date is before the start date.`);
      }
      const sPrice = dollarsToCents(raw['price']);
      if (Number.isNaN(sPrice)) return this.fail(`Class ${n}: enter the price as a number, like 1295.`);
      const seats = raw['seats'] === '' || raw['seats'] === null ? null : Number(raw['seats']);
      if (seats !== null && (!Number.isInteger(seats) || seats < 0)) {
        return this.fail(`Class ${n}: seats left must be a whole number.`);
      }
      sessions.push({
        id: raw['id'] ?? undefined,
        start_date: raw['start_date'],
        end_date: raw['end_date'] || null,
        schedule: (raw['schedule'] ?? '').trim(),
        delivery: raw['delivery'],
        location: (raw['location'] ?? '').trim(),
        price_cents: sPrice,
        seats,
        is_full: !!raw['is_full'],
      });
    }

    const body: CourseInput = {
      title: v.title.trim(),
      category: v.category.trim(),
      duration: v.duration.trim(),
      sort_order: Number(v.sort_order) || 0,
      summary: v.summary.trim(),
      description: v.description,
      price_cents: price,
      price_note: v.price_note.trim(),
      register_url: registerUrl || null,
      register_email: v.register_email.trim() || null,
      is_published: v.is_published,
      sessions,
    };

    this.saving.set(true);
    const id = this.id();
    const req = id ? this.api.updateCourse(Number(id), body) : this.api.createCourse(body);
    req.subscribe({
      next: () => this.router.navigate(['/admin/courses']),
      error: (err) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err, "Couldn't save the course."));
      },
    });
  }

  private fail(message: string): void {
    this.error.set(message);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
