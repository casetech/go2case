import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { formatDateRange, formatPrice, sessionPrice } from '../../core/format';
import { Course, CourseSession } from '../../core/models';
import { SeoService, toDescription } from '../../core/seo.service';
import { courseData } from '../../core/structured-data';

interface SessionRow {
  dates: string;
  schedule: string;
  where: string;
  price: string;
  isFull: boolean;
  seats: number | null;
  href: string;
  external: boolean;
  sessionId: number | undefined;
}

@Component({
  selector: 'app-course-detail',
  imports: [RouterLink],
  template: `
    <section class="page-hero">
      <div class="wrap">
        <a routerLink="/courses" class="back">← All courses</a>
        @if (course(); as c) {
          @if (c.category) { <p class="eyebrow">{{ c.category }}</p> }
          <h1>{{ c.title }}</h1>
          @if (c.summary) { <p>{{ c.summary }}</p> }
        } @else if (state() === 'missing') {
          <h1>Course not found</h1>
          <p>This course may no longer be offered.</p>
        } @else if (state() === 'error') {
          <h1>Something went wrong</h1>
          <p>We couldn't load this course. Please try again shortly.</p>
        } @else {
          <h1>Loading…</h1>
        }
      </div>
    </section>

    @if (course(); as c) {
      <section class="section">
        <div class="wrap split">
          <div class="main">
            <h2 class="sub">Upcoming dates</h2>
            @if (rows().length) {
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Dates</th>
                      <th scope="col">Format</th>
                      <th scope="col">Price</th>
                      <th scope="col"><span class="sr-only">Register</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of rows(); track $index) {
                      <tr>
                        <td>
                          <strong>{{ r.dates }}</strong>
                          @if (r.schedule) { <div class="muted">{{ r.schedule }}</div> }
                        </td>
                        <td>{{ r.where }}</td>
                        <td class="price">{{ r.price }}</td>
                        <td class="act">
                          @if (r.isFull) {
                            <span class="full">Full</span>
                          } @else {
                            @if (r.external) {
                              <a class="btn btn-primary btn-sm" [href]="r.href" target="_blank" rel="noopener noreferrer">Register</a>
                            } @else {
                              <a class="btn btn-primary btn-sm" routerLink="/courses/register" [queryParams]="{ course: c.id, session: r.sessionId }">Register</a>
                            }
                            @if (r.seats !== null) { <div class="muted seats">{{ r.seats }} seats</div> }
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <p class="lead first">
                No dates are scheduled right now.
                <a routerLink="/courses/register" [queryParams]="{ course: c.id }">Register your interest</a>
                and we'll contact you when the next class is set.
              </p>
            }

            @if (c.description) {
              <h2 class="sub">About this course</h2>
              <div class="description">{{ c.description }}</div>
            }
          </div>

          <aside class="side">
            <div class="card facts">
              <div>
                <span class="label">Price</span>
                <span class="big">{{ coursePrice() }}</span>
                @if (c.price_note && c.price_cents !== null) { <span class="muted">{{ c.price_note }}</span> }
              </div>
              @if (c.duration) {
                <div><span class="label">Length</span><span>{{ c.duration }}</span></div>
              }
              <a class="btn btn-primary" routerLink="/courses/register" [queryParams]="{ course: c.id }">Register</a>
              <a class="private" [href]="requestHref()">Private or group training for your team →</a>
            </div>
          </aside>
        </div>
      </section>
    }
  `,
  styles: `
    .back { display: inline-block; color: var(--soft-on-dark); text-decoration: none; font-size: 15px; margin-bottom: 20px; }
    .back:hover { color: #fff; }
    .sub { font-size: 24px; font-weight: 600; margin: 0 0 20px; }
    .sub ~ .sub { margin-top: 48px; }
    .first { margin-top: 0; }
    .table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: var(--radius); }
    table { width: 100%; border-collapse: collapse; font-size: 15px; }
    th, td { text-align: left; padding: 16px; border-bottom: 1px solid var(--line); vertical-align: middle; }
    th { font-size: 13px; font-weight: 600; color: var(--muted); background: #FAFAFA; }
    tr:last-child td { border-bottom: 0; }
    .price { font-weight: 600; white-space: nowrap; }
    .act { text-align: right; white-space: nowrap; }
    .full { font-size: 13px; font-weight: 600; color: var(--muted); background: #EDEDED; padding: 4px 10px; border-radius: 999px; }
    .seats { margin-top: 4px; }
    .muted { color: var(--muted); font-size: 14px; }
    .description { font-size: 16px; line-height: 1.75; white-space: pre-line; }
    .facts { display: flex; flex-direction: column; gap: 18px; position: sticky; top: 24px; }
    .facts > div { display: flex; flex-direction: column; gap: 2px; }
    .label { font-size: 13px; color: var(--muted); }
    .big { font-size: 28px; font-weight: 600; }
    .private { font-size: 14px; text-align: center; }
  `,
})
export class CourseDetailComponent {
  private api = inject(ApiService);
  private seo = inject(SeoService);

  id = input.required<string>();
  course = signal<Course | null>(null);
  state = signal<'loading' | 'ready' | 'missing' | 'error'>('loading');

  coursePrice = computed(() => formatPrice(this.course()?.price_cents));

  rows = computed<SessionRow[]>(() => {
    const c = this.course();
    if (!c) return [];
    return c.sessions.map((s) => {
      const reg = this.registerLink(c, s);
      return {
        dates: formatDateRange(s.start_date, s.end_date),
        schedule: s.schedule,
        where: [s.delivery, s.location].filter(Boolean).join(' · '),
        price: formatPrice(sessionPrice(c, s)),
        isFull: s.is_full,
        seats: s.seats,
        href: reg.href,
        external: reg.external,
        sessionId: s.id,
      };
    });
  });

  requestHref = computed(() => {
    const c = this.course();
    const to = c?.register_email || 'training@go2case.com';
    return `mailto:${to}?subject=${encodeURIComponent('Training inquiry: ' + (c?.title ?? ''))}`;
  });

  constructor() {
    effect(() => {
      const id = Number(this.id());
      this.state.set('loading');
      this.course.set(null);
      if (!Number.isInteger(id)) {
        this.state.set('missing');
        return;
      }
      this.api.publicCourse(id).subscribe({
        next: (c) => {
          this.course.set(c);
          this.state.set('ready');
          this.seo.setPage({
            title: `${c.title} Training Course | Dates & Pricing | Case Technologies`,
            description: toDescription(
              c.summary || c.description || `${c.title} training from Case Technologies. See upcoming dates and prices and register online.`,
            ),
          });
          this.seo.setStructuredData(courseData(c, (s) => sessionPrice(c, s)));
        },
        error: (err) => {
          const missing = err?.status === 404;
          this.state.set(missing ? 'missing' : 'error');
          if (missing) this.seo.setNoIndex();
        },
      });
    });
  }

  /** An external registration link set in the admin panel wins; otherwise the on-site form. */
  private registerLink(c: Course, _s: CourseSession): { href: string; external: boolean } {
    if (c.register_url) return { href: c.register_url, external: true };
    return { href: '', external: false };
  }
}
