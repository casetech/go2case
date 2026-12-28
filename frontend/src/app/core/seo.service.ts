import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';

/** Public address of the site. Canonical links and share previews always point here. */
export const SITE_URL = 'https://go2case.com';
export const SITE_NAME = 'Case Technologies';
export const DEFAULT_DESCRIPTION =
  'Case Technologies helps federal, state and local agencies modernize legacy systems, move to the cloud securely, and ship mission software. CAGE 8UCW9, UEI F4C6EMMGLZG4.';
export const DEFAULT_IMAGE = `${SITE_URL}/og-image.png`;

/** Route data the service reads. */
export interface SeoRouteData {
  description?: string;
  /** Keep the page (and its child routes) out of search results. */
  noindex?: boolean;
}

export interface PageSeo {
  title: string;
  description?: string;
  image?: string;
  type?: 'website' | 'article';
}

const JSON_LD_ID = 'page-structured-data';

/**
 * Keeps the title, description, canonical link, share-preview tags and robots tag in step
 * with the current page. Route-level values come from each route's `title` and `data`;
 * detail pages (a job, a course) call `setPage` and `setStructuredData` once their data loads.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private meta = inject(Meta);
  private title = inject(Title);
  private doc = inject(DOCUMENT);
  private router = inject(Router);

  /** Called once from the root component. */
  init(): void {
    this.router.events.pipe(filter((e) => e instanceof NavigationStart)).subscribe(() => {
      this.setStructuredData(null);
    });
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => this.applyRoute(this.router.routerState.snapshot.root));
  }

  /** Page-specific values, e.g. a job title once the job has loaded. */
  setPage(page: PageSeo): void {
    this.title.setTitle(page.title);
    this.setTags(page.title, page.description || DEFAULT_DESCRIPTION, page.image || DEFAULT_IMAGE, page.type);
  }

  /** For "not found" pages, so search engines drop them. */
  setNoIndex(): void {
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
  }

  /** schema.org data for the current page (JobPosting, Course, ...). Pass null to remove it. */
  setStructuredData(data: object | null): void {
    this.doc.getElementById(JSON_LD_ID)?.remove();
    if (!data) return;
    const script = this.doc.createElement('script');
    script.type = 'application/ld+json';
    script.id = JSON_LD_ID;
    // "<" is escaped so text from the database can't close the script tag.
    script.text = JSON.stringify(data).replace(/</g, '\\u003c');
    this.doc.head.appendChild(script);
  }

  private applyRoute(root: ActivatedRouteSnapshot): void {
    let route: ActivatedRouteSnapshot = root;
    let noindex = false;
    let description: string | undefined;
    let pageTitle: string | undefined;
    for (;;) {
      const data = route.data as SeoRouteData;
      if (data?.noindex) noindex = true;
      if (data?.description) description = data.description;
      if (route.title) pageTitle = route.title;
      if (!route.firstChild) break;
      route = route.firstChild;
    }

    this.setCanonical(SITE_URL + this.cleanPath(this.router.url));
    this.meta.updateTag({ name: 'robots', content: noindex ? 'noindex, nofollow' : 'index, follow' });
    this.setTags(pageTitle || this.title.getTitle(), description || DEFAULT_DESCRIPTION, DEFAULT_IMAGE, 'website');
  }

  private setTags(title: string, description: string, image: string, type: PageSeo['type'] = 'website'): void {
    const url = SITE_URL + this.cleanPath(this.router.url);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ property: 'og:image', content: image });
    this.meta.updateTag({ property: 'og:type', content: type });
    this.meta.updateTag({ name: 'twitter:title', content: title });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    this.meta.updateTag({ name: 'twitter:image', content: image });
  }

  private setCanonical(href: string): void {
    let link = this.doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.rel = 'canonical';
      this.doc.head.appendChild(link);
    }
    link.href = href;
  }

  /** "/courses/3?x=1#top" -> "/courses/3" */
  private cleanPath(url: string): string {
    const path = url.split(/[?#]/)[0] || '/';
    return path.length > 1 ? path.replace(/\/+$/, '') : '/';
  }
}

/** Shortens text for a meta description (search engines show about 155 characters). */
export function toDescription(text: string, max = 155): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return (space > 80 ? cut.slice(0, space) : cut).replace(/[\s,.;:-]+$/, '') + '…';
}
