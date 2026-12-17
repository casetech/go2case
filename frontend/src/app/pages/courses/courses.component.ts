import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { formatDateRange, formatPrice, lowestPrice } from '../../core/format';
import { Course } from '../../core/models';

interface CourseCard {
  course: Course;
  price: string;
  priceIsFrom: boolean;
  next: string | null;
  nextDelivery: string;
  moreDates: number;
}

@Component({
  selector: 'app-courses',
  imports: [RouterLink],
  template: `
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Training</p>
        <h1>Courses for government technology teams.</h1>
        <p>Hands-on training in security, cloud, infrastructure and AI, taught by engineers who do the work.</p>
        <a routerLink="/courses/register" class="btn btn-primary hero-cta">Register for a course</a>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        @if (state() === 'loading') {
          <p class="lead">Loading courses…</p>
        } @else if (state() === 'error') {
          <div class="alert alert-error" role="alert">We couldn't load courses right now. Please try again shortly.</div>
        } @else if (!cards().length) {
          <div class="empty">
            <h2 class="h2">New courses coming soon</h2>
            <p class="lead">
              Want training for your team? Email
              <a href="mailto:training&#64;go2case.com">training&#64;go2case.com</a>.
            </p>
          </div>
        } @else {
          @if (categories().length > 1) {
            <div class="chips" role="group" aria-label="Filter by category">
              <button type="button" class="chip" [class.on]="!category()" [attr.aria-pressed]="!category()" (click)="category.set('')">All</button>
              @for (c of categories(); track c) {
                <button type="button" class="chip" [class.on]="category() === c" [attr.aria-pressed]="category() === c" (click)="category.set(c)">{{ c }}</button>
              }
            </div>
          }

          <div class="course-grid">
            @for (card of filtered(); track card.course.id) {
              <a class="course-card" [routerLink]="['/courses', card.course.id]">
                <div class="top">
                  @if (card.course.category) { <span class="cat">{{ card.course.category }}</span> }
                  <h2>{{ card.course.title }}</h2>
                  @if (card.course.summary) { <p class="sum">{{ card.course.summary }}</p> }
                </div>
                <dl class="facts">
                  @if (card.course.duration) {
                    <div><dt>Length</dt><dd>{{ card.course.duration }}</dd></div>
                  }
                  <div>
                    <dt>Next date</dt>
                    <dd>
                      @if (card.next) {
                        {{ card.next }} · {{ card.nextDelivery }}
                        @if (card.moreDates) { <span class="more">+{{ card.moreDates }} more</span> }
                      } @else {
                        On request
                      }
                    </dd>
                  </div>
                </dl>
                <div class="bottom">
                  <span class="price">
                    @if (card.priceIsFrom) { <small>From</small> }
                    {{ card.price }}
                    @if (card.course.price_note && card.price !== 'Contact us') { <small>{{ card.course.price_note }}</small> }
                  </span>
                  <span class="go">Dates &amp; registration →</span>
                </div>
              </a>
            }
          </div>
        }
      </div>
    </section>
  `,
  styles: `
    .hero-cta { margin-top: 28px; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 32px; }
    .chip { font: 500 14px var(--sans); min-height: 40px; padding: 8px 16px; border-radius: 999px; border: 1px solid #C4C4C4; background: #fff; color: var(--text); cursor: pointer; }
    .chip.on { background: var(--ink); border-color: var(--ink); color: #fff; }
    .course-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 24px; }
    .course-card { display: flex; flex-direction: column; gap: 20px; border: 1px solid var(--line); border-radius: var(--radius); padding: 28px; text-decoration: none; color: inherit; background: #fff; transition: border-color 0.15s; }
    .course-card:hover { border-color: var(--text); color: inherit; }
    .course-card:hover h2 { color: var(--red); }
    .top { flex: 1; }
    .cat { font-family: var(--mono); font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--red); }
    h2 { font-size: 21px; font-weight: 600; line-height: 1.3; margin-top: 8px; letter-spacing: -0.01em; }
    .sum { margin: 10px 0 0; font-size: 15px; line-height: 1.6; color: var(--muted); }
    .facts { margin: 0; display: flex; flex-direction: column; gap: 8px; font-size: 14px; }
    .facts > div { display: flex; gap: 12px; }
    .facts dt { color: var(--muted); min-width: 76px; }
    .facts dd { margin: 0; }
    .more { color: var(--muted); margin-left: 4px; }
    .bottom { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px; border-top: 1px solid var(--line); padding-top: 18px; }
    .price { font-size: 22px; font-weight: 600; }
    .price small { font-size: 13px; font-weight: 400; color: var(--muted); }
    .go { font-size: 14px; font-weight: 600; color: var(--red); }
    .empty { max-width: 640px; }
    @media (max-width: 420px) { .course-grid { grid-template-columns: 1fr; } }
  `,
})
export class CoursesComponent {
  private api = inject(ApiService);

  courses = signal<Course[]>([]);
  state = signal<'loading' | 'ready' | 'error'>('loading');
  category = signal('');

  categories = computed(() =>
    [...new Set(this.courses().map((c) => c.category).filter(Boolean))].sort(),
  );

  cards = computed<CourseCard[]>(() =>
    this.courses().map((course) => {
      const sessions = course.sessions; // already upcoming only, sorted by date
      const first = sessions[0];
      const low = lowestPrice(course);
      const distinctPrices = new Set(
        [course.price_cents, ...sessions.map((s) => s.price_cents ?? course.price_cents)].filter((p) => p !== null),
      );
      return {
        course,
        price: formatPrice(low),
        priceIsFrom: distinctPrices.size > 1,
        next: first ? formatDateRange(first.start_date, first.end_date) : null,
        nextDelivery: first ? first.delivery : '',
        moreDates: Math.max(0, sessions.length - 1),
      };
    }),
  );

  filtered = computed(() => {
    const c = this.category();
    return c ? this.cards().filter((card) => card.course.category === c) : this.cards();
  });

  constructor() {
    this.api.publicCourses().subscribe({
      next: (c) => {
        this.courses.set(c);
        this.state.set('ready');
      },
      error: () => this.state.set('error'),
    });
  }
}
