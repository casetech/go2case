import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin, of } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { Video, VideoUpdate, apiErrorMessage } from '../../core/models';

@Component({
  selector: 'app-admin-videos',
  imports: [ReactiveFormsModule],
  styleUrl: '../admin-shared.css',
  template: `
    <div class="head">
      <h1>Videos</h1>
    </div>

    <form class="panel add" [formGroup]="form" (ngSubmit)="add()" novalidate>
      <h2>Add a video from YouTube</h2>
      <div class="add-row">
        <div class="field grow">
          <label for="url">YouTube link *</label>
          <input id="url" class="input" formControlName="url" placeholder="https://www.youtube.com/watch?v=… or https://youtu.be/…" required />
        </div>
        <div class="field grow">
          <label for="title">Title (optional)</label>
          <input id="title" class="input" formControlName="title" placeholder="Leave blank to use the YouTube title" maxlength="300" />
        </div>
      </div>
      <div class="field">
        <label for="vdesc">Description (optional)</label>
        <textarea id="vdesc" class="textarea short" formControlName="description" rows="3"></textarea>
      </div>
      <div class="add-row end">
        <label class="check">
          <input type="checkbox" formControlName="is_published" />
          Show on the site right away
        </label>
        <button type="submit" class="btn btn-primary" [disabled]="adding()">{{ adding() ? 'Adding…' : 'Add video' }}</button>
      </div>
      @if (addError()) {
        <div class="alert alert-error" role="alert">{{ addError() }}</div>
      }
      @if (added()) {
        <div class="alert alert-ok" role="status">Added “{{ added() }}”.</div>
      }
    </form>

    @if (error()) {
      <div class="alert alert-error" role="alert">{{ error() }}</div>
    }

    <div class="panel">
      @if (loading()) {
        <div class="empty">Loading…</div>
      } @else if (!videos().length) {
        <div class="empty">No videos yet. Paste a YouTube link above to add one.</div>
      } @else {
        <ul class="vlist">
          @for (v of videos(); track v.id; let i = $index, first = $first, last = $last) {
            <li class="vrow">
              <img [src]="v.thumbnail_url" alt="" width="160" height="90" loading="lazy" />
              <div class="vmain">
                @if (editingId() === v.id) {
                  <label class="sr-only" [for]="'t' + v.id">Video title</label>
                  <input class="input" [id]="'t' + v.id" #t [value]="v.title" maxlength="300"
                         (keydown.enter)="saveTitle(v, t.value)" (keydown.escape)="editingId.set(null)" />
                  <div class="row-actions start">
                    <button type="button" class="btn btn-dark btn-sm" (click)="saveTitle(v, t.value)">Save</button>
                    <button type="button" class="btn btn-outline btn-sm" (click)="editingId.set(null)">Cancel</button>
                  </div>
                } @else {
                  <strong>{{ v.title }}</strong>
                  <div class="muted">
                    <a [href]="'https://www.youtube.com/watch?v=' + v.youtube_id" target="_blank" rel="noopener noreferrer">youtu.be/{{ v.youtube_id }}</a>
                    ·
                    <span class="badge" [class.badge-live]="v.is_published" [class.badge-draft]="!v.is_published">
                      {{ v.is_published ? 'Live' : 'Hidden' }}
                    </span>
                  </div>
                }
              </div>
              <div class="row-actions">
                <button type="button" class="btn btn-outline btn-sm" [disabled]="first || busy()" (click)="move(i, -1)" aria-label="Move up">↑</button>
                <button type="button" class="btn btn-outline btn-sm" [disabled]="last || busy()" (click)="move(i, 1)" aria-label="Move down">↓</button>
                <button type="button" class="btn btn-outline btn-sm" [disabled]="busy()" (click)="editingId.set(v.id)">Rename</button>
                <button type="button" class="btn btn-outline btn-sm" [disabled]="busy()" (click)="togglePublish(v)">{{ v.is_published ? 'Hide' : 'Show' }}</button>
                <button type="button" class="btn btn-danger btn-sm" [disabled]="busy()" (click)="remove(v)">Delete</button>
              </div>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    .add { padding: 28px 32px; display: flex; flex-direction: column; gap: 16px; margin-bottom: 24px; }
    .add h2 { font-size: 18px; font-weight: 600; letter-spacing: 0; }
    .add-row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end; }
    .add-row.end { justify-content: space-between; align-items: center; }
    .grow { flex: 1 1 300px; }
    .short { min-height: 80px; }
    .vlist { list-style: none; margin: 0; padding: 0; }
    .vrow { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; padding: 16px; border-bottom: 1px solid var(--line); }
    .vrow:last-child { border-bottom: 0; }
    .vrow img { width: 160px; height: 90px; object-fit: cover; border-radius: 6px; background: #0A0A0A; flex: none; }
    .vmain { flex: 1 1 260px; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
    .row-actions.start { justify-content: flex-start; }
  `,
})
export class AdminVideosComponent {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);

  videos = signal<Video[]>([]);
  loading = signal(true);
  busy = signal(false);
  adding = signal(false);
  editingId = signal<number | null>(null);
  error = signal<string | null>(null);
  addError = signal<string | null>(null);
  added = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    url: ['', Validators.required],
    title: [''],
    description: [''],
    is_published: [true],
  });

  constructor() {
    this.api.adminVideos().subscribe({
      next: (v) => {
        this.videos.set(v);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err, "Couldn't load videos."));
      },
    });
  }

  add(): void {
    const v = this.form.getRawValue();
    if (!v.url.trim()) {
      this.addError.set('Paste a YouTube link first.');
      return;
    }
    this.adding.set(true);
    this.addError.set(null);
    this.added.set(null);
    this.api
      .addVideo({
        url: v.url.trim(),
        title: v.title.trim() || null,
        description: v.description,
        is_published: v.is_published,
      })
      .subscribe({
        next: (video) => {
          this.videos.update((list) => [video, ...list]);
          this.form.reset({ url: '', title: '', description: '', is_published: true });
          this.added.set(video.title);
          this.adding.set(false);
        },
        error: (err) => {
          this.adding.set(false);
          this.addError.set(apiErrorMessage(err, "Couldn't add that video."));
        },
      });
  }

  saveTitle(video: Video, title: string): void {
    const clean = title.trim();
    if (!clean || clean === video.title) {
      this.editingId.set(null);
      return;
    }
    this.patch(video, { title: clean }, () => this.editingId.set(null));
  }

  togglePublish(video: Video): void {
    this.patch(video, { is_published: !video.is_published });
  }

  /** Swap a video with its neighbour and save the new order. */
  move(index: number, delta: -1 | 1): void {
    const list = [...this.videos()];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];

    const changes = list
      .map((v, i) => ({ v, i }))
      .filter(({ v, i }) => v.sort_order !== i)
      .map(({ v, i }) => this.api.updateVideo(v.id, { sort_order: i }));

    this.busy.set(true);
    this.error.set(null);
    (changes.length ? forkJoin(changes) : of([])).subscribe({
      next: (updated) => {
        const byId = new Map(updated.map((u) => [u.id, u]));
        this.videos.set(list.map((v) => byId.get(v.id) ?? v));
        this.busy.set(false);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err, "Couldn't save the new order."));
      },
    });
  }

  remove(video: Video): void {
    if (!confirm(`Remove “${video.title}” from the site? It stays on YouTube.`)) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.deleteVideo(video.id).subscribe({
      next: () => {
        this.videos.update((list) => list.filter((v) => v.id !== video.id));
        this.busy.set(false);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  private patch(video: Video, changes: VideoUpdate, done?: () => void): void {
    this.busy.set(true);
    this.error.set(null);
    this.api.updateVideo(video.id, changes).subscribe({
      next: (updated) => {
        this.videos.update((list) => list.map((v) => (v.id === updated.id ? updated : v)));
        this.busy.set(false);
        done?.();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err));
      },
    });
  }
}
