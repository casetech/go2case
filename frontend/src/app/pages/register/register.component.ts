import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { formatDateRange, formatPrice, sessionPrice } from '../../core/format';
import { Course, CourseSession, RegistrationReceipt, apiErrorMessage } from '../../core/models';

interface DateOption {
  id: number;
  label: string;
  detail: string;
  price: string;
  seatsLeft: number | null;
}

/**
 * Course registration. Reached from a course page (?course=&session=) or the Courses page.
 * Collects contact details and a note; the team follows up from Admin > Registrations.
 * Payment (Stripe) can be added after submit without changing this form.
 */
@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="page-hero">
      <div class="wrap">
        <a routerLink="/courses" class="back">← All courses</a>
        <p class="eyebrow">Training registration</p>
        <h1>Register for a course</h1>
        <p>Tell us which course you're interested in. We'll confirm your seat, dates and payment details by email within one business day.</p>
      </div>
    </section>

    <section class="section">
      <div class="wrap reg">
        @if (receipt(); as r) {
          <div class="done card" role="status">
            <h2>You're registered</h2>
            <p class="lead">{{ r.message }}</p>
            <dl class="summary">
              <div><dt>Course</dt><dd>{{ r.course_title }}</dd></div>
              @if (r.session_label) { <div><dt>Class</dt><dd>{{ r.session_label }}</dd></div> }
              <div><dt>Seats</dt><dd>{{ r.seats }}</dd></div>
              <div><dt>Total</dt><dd>{{ priceText(r.amount_cents) }}</dd></div>
              <div><dt>Payment</dt><dd>We'll send payment options with your confirmation. Purchase orders are welcome.</dd></div>
            </dl>
            <div class="actions">
              <a routerLink="/courses" class="btn btn-outline">Back to courses</a>
              <button type="button" class="btn btn-dark" (click)="startOver()">Register someone else</button>
            </div>
          </div>
        } @else if (state() === 'loading') {
          <p class="lead">Loading courses…</p>
        } @else if (state() === 'error') {
          <div class="alert alert-error" role="alert">We couldn't load courses right now. Please try again shortly, or email training&#64;go2case.com.</div>
        } @else {
          <form class="card form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            @if (error()) {
              <div class="alert alert-error" role="alert">{{ error() }}</div>
            }

            <fieldset>
              <legend>Course</legend>
              <div class="field">
                <label for="course">Course of interest *</label>
                <select id="course" class="select" formControlName="courseId" required>
                  <option value="">Choose a course…</option>
                  @for (c of courses(); track c.id) {
                    <option [value]="c.id">{{ c.title }}</option>
                  }
                </select>
              </div>

              @if (selectedCourse(); as c) {
                @if (dateOptions().length) {
                  <div class="field" role="radiogroup" aria-labelledby="dates-label">
                    <span id="dates-label" class="label">Class date *</span>
                    <div class="dates">
                      @for (d of dateOptions(); track d.id) {
                        <label class="date" [class.on]="form.controls.sessionId.value === '' + d.id">
                          <input type="radio" formControlName="sessionId" [value]="'' + d.id" />
                          <span class="date-main">
                            <strong>{{ d.label }}</strong>
                            <span class="muted">{{ d.detail }}</span>
                          </span>
                          <span class="date-side">
                            <span>{{ d.price }}</span>
                            @if (d.seatsLeft !== null) { <span class="muted">{{ d.seatsLeft }} left</span> }
                          </span>
                        </label>
                      }
                    </div>
                  </div>
                } @else {
                  <p class="hint">No dates are scheduled for {{ c.title }} yet. Register your interest and we'll contact you when the next class is set, or to arrange private training for your team.</p>
                }
              }
            </fieldset>

            <fieldset>
              <legend>Your details</legend>
              <div class="cols">
                <div class="field">
                  <label for="name">Full name *</label>
                  <input id="name" class="input" formControlName="name" autocomplete="name" maxlength="200" required />
                </div>
                <div class="field">
                  <label for="email">Email *</label>
                  <input id="email" class="input" type="email" formControlName="email" autocomplete="email" maxlength="255" required />
                </div>
                <div class="field">
                  <label for="phone">Phone</label>
                  <input id="phone" class="input" type="tel" formControlName="phone" autocomplete="tel" maxlength="40" />
                </div>
                <div class="field">
                  <label for="org">Organization or agency</label>
                  <input id="org" class="input" formControlName="organization" autocomplete="organization" maxlength="200" />
                </div>
                <div class="field narrow">
                  <label for="seats">Seats</label>
                  <input id="seats" class="input" type="number" min="1" max="50" formControlName="seats" />
                </div>
              </div>
              <div class="field">
                <label for="note">Note for our team</label>
                <textarea id="note" class="textarea short" formControlName="note" maxlength="2000"
                          placeholder="Questions, scheduling needs, purchase order or invoicing details…"></textarea>
              </div>
              <!-- Spam trap: hidden from people, filled in by bots. -->
              <div class="hp" aria-hidden="true">
                <label for="website">Website</label>
                <input id="website" type="text" formControlName="website" tabindex="-1" autocomplete="off" />
              </div>
            </fieldset>

            <div class="submit-row">
              @if (estimate(); as e) { <p class="estimate">Estimated total: <strong>{{ e }}</strong></p> }
              <button type="submit" class="btn btn-primary" [disabled]="busy()">{{ busy() ? 'Sending…' : 'Submit registration' }}</button>
            </div>
            <p class="hint">No payment is taken now. We'll confirm your registration and send payment options by email.</p>
          </form>
        }
      </div>
    </section>
  `,
  styles: `
    .back { display: inline-block; color: var(--soft-on-dark); text-decoration: none; font-size: 15px; margin-bottom: 20px; }
    .back:hover { color: #fff; }
    .reg { max-width: 820px; }
    .form { display: flex; flex-direction: column; gap: 28px; }
    fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 16px; min-width: 0; }
    legend { font-size: 20px; font-weight: 600; padding: 0; margin-bottom: 4px; }
    .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
    .narrow { max-width: 140px; }
    .label { font-size: 14px; font-weight: 600; }
    .dates { display: flex; flex-direction: column; gap: 10px; margin-top: 6px; }
    .date { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border: 1px solid #C4C4C4; border-radius: 8px; cursor: pointer; }
    .date.on { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink); }
    .date input { width: 18px; height: 18px; accent-color: var(--red-btn); flex: none; }
    .date-main { flex: 1; display: flex; flex-direction: column; gap: 2px; }
    .date-side { display: flex; flex-direction: column; align-items: flex-end; font-weight: 600; }
    .muted { font-size: 14px; color: var(--muted); font-weight: 400; }
    .hint { font-size: 14px; color: var(--muted); margin: 0; }
    .short { min-height: 110px; }
    .hp { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
    .submit-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }
    .estimate { margin: 0; font-size: 16px; }
    .done h2 { font-size: 28px; font-weight: 600; }
    .summary { margin: 24px 0; display: flex; flex-direction: column; gap: 10px; }
    .summary div { display: flex; gap: 16px; }
    .summary dt { min-width: 90px; color: var(--muted); }
    .summary dd { margin: 0; }
    .actions { display: flex; flex-wrap: wrap; gap: 12px; }
  `,
})
export class RegisterComponent {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);

  courses = signal<Course[]>([]);
  state = signal<'loading' | 'ready' | 'error'>('loading');
  busy = signal(false);
  error = signal<string | null>(null);
  receipt = signal<RegistrationReceipt | null>(null);
  private courseIdValue = signal('');
  private sessionIdValue = signal('');
  private seatsValue = signal(1);
  private pendingSession: string | null = null;

  form = this.fb.nonNullable.group({
    courseId: ['', Validators.required],
    sessionId: [''],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    organization: [''],
    seats: [1, [Validators.min(1), Validators.max(50)]],
    note: [''],
    website: [''],
  });

  selectedCourse = computed(() => this.courses().find((c) => String(c.id) === this.courseIdValue()) ?? null);

  dateOptions = computed<DateOption[]>(() => {
    const c = this.selectedCourse();
    if (!c) return [];
    return c.sessions
      .filter((s) => !s.is_full && s.id !== undefined)
      .map((s: CourseSession) => ({
        id: s.id as number,
        label: formatDateRange(s.start_date, s.end_date),
        detail: [s.schedule, s.delivery, s.location].filter(Boolean).join(' · '),
        price: formatPrice(sessionPrice(c, s)),
        seatsLeft: s.seats,
      }));
  });

  estimate = computed(() => {
    const c = this.selectedCourse();
    if (!c) return null;
    const s = c.sessions.find((x) => String(x.id) === this.sessionIdValue());
    const unit = s ? sessionPrice(c, s) : c.price_cents;
    if (unit === null || unit === undefined) return null;
    return formatPrice(unit * Math.max(1, this.seatsValue() || 1));
  });

  constructor() {
    this.form.controls.courseId.valueChanges.subscribe((v) => {
      this.courseIdValue.set(v);
      this.onCourseChange(this.pendingSession);
      this.pendingSession = null;
    });
    this.form.controls.sessionId.valueChanges.subscribe((v) => this.sessionIdValue.set(v));
    this.form.controls.seats.valueChanges.subscribe((v) => this.seatsValue.set(Number(v)));

    this.api.publicCourses().subscribe({
      next: (courses) => {
        this.courses.set(courses);
        this.state.set('ready');
        const q = this.route.snapshot.queryParamMap;
        const course = q.get('course');
        if (course && courses.some((c) => String(c.id) === course)) {
          this.pendingSession = q.get('session');
          this.form.controls.courseId.setValue(course);
        }
      },
      error: () => this.state.set('error'),
    });
  }

  /** Pick the requested date, or the only date when there is just one. */
  onCourseChange(preferredSession: string | null = null): void {
    const options = this.dateOptions();
    const wanted = options.find((o) => String(o.id) === preferredSession);
    const pick = wanted ?? (options.length === 1 ? options[0] : null);
    this.form.controls.sessionId.setValue(pick ? String(pick.id) : '');
  }

  priceText(cents: number | null): string {
    return cents === null ? 'We will confirm the price with you' : formatPrice(cents);
  }

  submit(): void {
    this.error.set(null);
    const v = this.form.getRawValue();
    if (!v.courseId) return this.fail('Please choose a course.');
    if (this.dateOptions().length && !v.sessionId) return this.fail('Please choose a class date.');
    if (!v.name.trim()) return this.fail('Please enter your name.');
    if (!v.email.trim() || this.form.controls.email.invalid) return this.fail('Please enter a valid email address.');
    const seats = Number(v.seats);
    if (!Number.isInteger(seats) || seats < 1 || seats > 50) return this.fail('Seats must be between 1 and 50.');

    this.busy.set(true);
    this.api
      .register(Number(v.courseId), {
        session_id: v.sessionId ? Number(v.sessionId) : null,
        name: v.name.trim(),
        email: v.email.trim(),
        phone: v.phone.trim(),
        organization: v.organization.trim(),
        seats,
        note: v.note.trim(),
        website: v.website,
      })
      .subscribe({
        next: (r) => {
          this.busy.set(false);
          this.receipt.set(r);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        },
        error: (err) => {
          this.busy.set(false);
          this.fail(apiErrorMessage(err, "Your registration couldn't be sent. Please try again or email training@go2case.com."));
        },
      });
  }

  startOver(): void {
    const courseId = this.form.controls.courseId.value;
    this.pendingSession = this.form.controls.sessionId.value;
    this.form.reset({ courseId, seats: 1 });
    this.receipt.set(null);
  }

  private fail(message: string): void {
    this.error.set(message);
  }
}
