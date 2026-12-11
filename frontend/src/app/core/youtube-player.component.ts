import { Component, computed, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

const VALID_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Shows the video's thumbnail and only loads YouTube's player when clicked,
 * which keeps pages fast and avoids YouTube cookies until someone presses play.
 */
@Component({
  selector: 'app-youtube-player',
  template: `
    <div class="yt">
      @if (playing() && embedUrl()) {
        <iframe
          [src]="embedUrl()"
          [title]="title()"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
        ></iframe>
      } @else {
        <button type="button" class="yt-cover" (click)="playing.set(true)" [attr.aria-label]="'Play video: ' + title()">
          <img [src]="thumbnail()" alt="" loading="lazy" />
          <span class="yt-play" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"></path></svg>
          </span>
        </button>
      }
    </div>
  `,
  styles: `
    .yt { position: relative; aspect-ratio: 16 / 9; background: #0A0A0A; border-radius: 8px; overflow: hidden; }
    iframe, .yt-cover { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
    .yt-cover { padding: 0; cursor: pointer; background: #0A0A0A; }
    .yt-cover img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: 0.9; }
    .yt-play {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
      width: 68px; height: 68px; border-radius: 50%; background: #D71920; color: #fff;
      display: grid; place-items: center; transition: transform 0.15s ease;
    }
    .yt-cover:hover .yt-play, .yt-cover:focus-visible .yt-play { transform: translate(-50%, -50%) scale(1.08); }
  `,
})
export class YoutubePlayerComponent {
  private sanitizer = inject(DomSanitizer);

  youtubeId = input.required<string>();
  title = input('Video');
  thumbnailUrl = input<string | null>(null);

  playing = signal(false);

  thumbnail = computed(
    () => this.thumbnailUrl() || `https://i.ytimg.com/vi/${this.youtubeId()}/hqdefault.jpg`,
  );

  embedUrl = computed<SafeResourceUrl | null>(() => {
    const id = this.youtubeId();
    // Only a well-formed id ever reaches the iframe.
    if (!VALID_ID.test(id)) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
    );
  });
}
