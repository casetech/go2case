import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';

import { ApiService } from '../../core/api.service';
import { formatPrice } from '../../core/format';
import { PaymentStatus, Registration, RegistrationStatus, apiErrorMessage } from '../../core/models';
import { RegistrationBadgeService } from './registration-badge.service';

const STATUSES: { value: RegistrationStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'waitlisted', label: 'Waitlisted' },
  { value: 'cancelled', label: 'Cancelled' },
];

const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  not_started: 'Not paid yet',
  pending: 'Payment pending',
  paid: 'Paid',
  refunded: 'Refunded',
  failed: 'Payment failed',
  not_required: 'No payment due',
};

@Component({
  selector: 'app-admin-registrations',
  imports: [DatePipe],
  styleUrl: '../admin-shared.css',
  template: `
    <div class="head">
      <h1>Registrations</h1>
    </div>

    <div class="tabs" role="tablist" aria-label="Filter by status">
      <button type="button" role="tab" class="tab" [class.on]="filter() === ''" [attr.aria-selected]="filter() === ''" (click)="setFilter('')">All</button>
      @for (s of statuses; track s.value) {
        <button type="button" role="tab" class="tab" [class.on]="filter() === s.value" [attr.aria-selected]="filter() === s.value" (click)="setFilter(s.value)">
          {{ s.label }}
          @if (s.value === 'new' && newCount()) { <span class="count">{{ newCount() }}</span> }
        </button>
      }
    </div>

    @if (error()) {
      <div class="alert alert-error" role="alert">{{ error() }}</div>
    }

    <div class="panel">
      @if (loading()) {
        <div class="empty">Loading…</div>
      } @else if (!items().length) {
        <div class="empty">
          {{ filter() ? 'No registrations with this status.' : 'No registrations yet. They appear here when someone registers on the Courses page.' }}
        </div>
      } @else {
        <ul class="regs">
          @for (r of items(); track r.id) {
            <li class="reg" [class.is-new]="r.status === 'new'">
              <div class="top">
                <div class="who">
                  <strong>{{ r.name }}</strong>
                  @if (r.organization) { <span class="muted"> · {{ r.organization }}</span> }
                  <div class="contact">
                    <a [href]="replyHref(r)">{{ r.email }}</a>
                    @if (r.phone) { · <a [href]="'tel:' + r.phone">{{ r.phone }}</a> }
                  </div>
                </div>
                <div class="when muted">{{ r.created_at | date: 'MMM d, y, h:mm a' }}</div>
              </div>

              <div class="what">
                <span><strong>{{ r.course_title }}</strong></span>
                <span>{{ r.session_label }}</span>
                <span>{{ r.seats }} seat{{ r.seats === 1 ? '' : 's' }} · {{ price(r.amount_cents) }}</span>
                <span class="pay">{{ paymentLabel(r.payment_status) }}</span>
              </div>

              @if (r.note) {
                <blockquote class="note">{{ r.note }}</blockquote>
              }

              <div class="manage">
                <div class="field status">
                  <label [for]="'st' + r.id">Status</label>
                  <select class="select" [id]="'st' + r.id" [value]="r.status" (change)="setStatus(r, $any($event.target).value)" [disabled]="busyId() === r.id">
                    @for (s of statuses; track s.value) { <option [value]="s.value">{{ s.label }}</option> }
                  </select>
                </div>
                <div class="field notes">
                  <label [for]="'nt' + r.id">Internal notes</label>
                  <textarea class="textarea" [id]="'nt' + r.id" #notes rows="2" [value]="r.admin_notes" placeholder="Only visible to admins"></textarea>
                </div>
                <div class="row-actions">
                  <button type="button" class="btn btn-outline btn-sm" [disabled]="busyId() === r.id" (click)="saveNotes(r, notes.value)">Save notes</button>
                  <a class="btn btn-dark btn-sm" [href]="replyHref(r)" (click)="markContacted(r)">Reply by email</a>
                  <button type="button" class="btn btn-danger btn-sm" [disabled]="busyId() === r.id" (click)="remove(r)">Delete</button>
                </div>
              </div>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    .tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; }
    .tab { font: 500 14px var(--sans); min-height: 40px; padding: 8px 14px; border-radius: 999px; border: 1px solid #C4C4C4; background: #fff; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
    .tab.on { background: var(--ink); color: #fff; border-color: var(--ink); }
    .count { background: var(--red-btn); color: #fff; font-size: 12px; font-weight: 600; border-radius: 999px; padding: 1px 7px; }
    .regs { list-style: none; margin: 0; padding: 0; }
    .reg { padding: 20px 24px; border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 12px; }
    .reg:last-child { border-bottom: 0; }
    .reg.is-new { border-left: 4px solid var(--red-btn); padding-left: 20px; }
    .top { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
    .contact { margin-top: 2px; font-size: 14px; }
    .what { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 14px; }
    .pay { color: var(--muted); }
    .note { margin: 0; padding: 12px 14px; background: var(--bg-soft); border-radius: 6px; font-size: 15px; line-height: 1.5; white-space: pre-line; }
    .manage { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
    .status { flex: 0 0 170px; }
    .notes { flex: 1 1 260px; }
    .notes .textarea { min-height: 44px; }
    .row-actions { justify-content: flex-start; }
  `,
})
export class AdminRegistrationsComponent {
  private api = inject(ApiService);
  private badge = inject(RegistrationBadgeService);

  statuses = STATUSES;
  items = signal<Registration[]>([]);
  filter = signal<RegistrationStatus | ''>('new');
  loading = signal(true);
  busyId = signal<number | null>(null);
  error = signal<string | null>(null);
  newCount = computed(() => this.badge.newCount());

  constructor() {
    this.load();
  }

  setFilter(f: RegistrationStatus | ''): void {
    this.filter.set(f);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.adminRegistrations(this.filter()).subscribe({
      next: (items) => {
        this.items.set(items);
        this.loading.set(false);
        this.badge.refresh();
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err, "Couldn't load registrations."));
      },
    });
  }

  price(cents: number | null): string {
    return cents === null ? 'price to confirm' : formatPrice(cents);
  }

  paymentLabel(s: PaymentStatus): string {
    return PAYMENT_LABELS[s] ?? s;
  }

  replyHref(r: Registration): string {
    const subject = `Your registration: ${r.course_title}`;
    const body =
      `Hi ${r.name.split(' ')[0]},\n\nThank you for registering for ${r.course_title}` +
      (r.session_label && r.session_label !== 'Date to be arranged' ? ` (${r.session_label})` : '') +
      `.\n\n`;
    return `mailto:${r.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  setStatus(r: Registration, status: RegistrationStatus): void {
    if (status === r.status) return;
    this.patch(r, { status });
  }

  /** Opening a reply moves a new registration to "contacted". */
  markContacted(r: Registration): void {
    if (r.status === 'new') this.patch(r, { status: 'contacted' });
  }

  saveNotes(r: Registration, notes: string): void {
    this.patch(r, { admin_notes: notes });
  }

  remove(r: Registration): void {
    if (!confirm(`Delete the registration from ${r.name}? This can't be undone.`)) return;
    this.busyId.set(r.id);
    this.api.deleteRegistration(r.id).subscribe({
      next: () => {
        this.items.update((list) => list.filter((x) => x.id !== r.id));
        this.busyId.set(null);
        this.badge.refresh();
      },
      error: (err) => {
        this.busyId.set(null);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  private patch(r: Registration, changes: Partial<Pick<Registration, 'status' | 'admin_notes'>>): void {
    this.busyId.set(r.id);
    this.error.set(null);
    this.api.updateRegistration(r.id, changes).subscribe({
      next: (updated) => {
        const f = this.filter();
        // When viewing one status, a registration moved to another status leaves the list.
        const leaves = changes.status !== undefined && f !== '' && updated.status !== f;
        this.items.update((list) =>
          leaves ? list.filter((x) => x.id !== updated.id) : list.map((x) => (x.id === updated.id ? updated : x)),
        );
        this.busyId.set(null);
        this.badge.refresh();
      },
      error: (err) => {
        this.busyId.set(null);
        this.error.set(apiErrorMessage(err));
      },
    });
  }
}
