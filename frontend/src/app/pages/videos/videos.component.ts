import { Component, inject, signal } from '@angular/core';

import { ApiService } from '../../core/api.service';
import { Video } from '../../core/models';
import { YoutubePlayerComponent } from '../../core/youtube-player.component';

@Component({
  selector: 'app-videos',
  imports: [YoutubePlayerComponent],
  template: `
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Videos</p>
        <h1>See how we work.</h1>
        <p>Demos, talks and project stories from the Case Technologies YouTube channel.</p>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        @if (state() === 'loading') {
          <p class="lead">Loading videos…</p>
        } @else if (state() === 'error') {
          <div class="alert alert-error" role="alert">We couldn't load videos right now. Please try again shortly.</div>
        } @else {
          <div class="video-grid">
            @for (v of videos(); track v.id) {
              <article>
                <app-youtube-player [youtubeId]="v.youtube_id" [title]="v.title" [thumbnailUrl]="v.thumbnail_url" />
                <h2>{{ v.title }}</h2>
                @if (v.description) { <p>{{ v.description }}</p> }
              </article>
            } @empty {
              <p class="lead">No videos yet. Check back soon.</p>
            }
          </div>
        }
      </div>
    </section>
  `,
  styles: `
    .video-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 40px 28px; }
    h2 { font-size: 18px; font-weight: 600; margin-top: 14px; line-height: 1.35; letter-spacing: -0.01em; }
    p { margin: 6px 0 0; font-size: 15px; line-height: 1.6; color: var(--muted); white-space: pre-line; }
    @media (max-width: 420px) { .video-grid { grid-template-columns: 1fr; } }
  `,
})
export class VideosComponent {
  private api = inject(ApiService);
  videos = signal<Video[]>([]);
  state = signal<'loading' | 'ready' | 'error'>('loading');

  constructor() {
    this.api.publicVideos().subscribe({
      next: (v) => {
        this.videos.set(v);
        this.state.set('ready');
      },
      error: () => this.state.set('error'),
    });
  }
}
