import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { YoutubePlayerComponent } from '../../core/youtube-player.component';

interface Capability {
  title: string;
  text: string;
}

@Component({
  selector: 'app-home',
  imports: [RouterLink, YoutubePlayerComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  private api = inject(ApiService);

  /** The three newest published videos, or an empty list if the API is down. */
  latestVideos = toSignal(
    this.api.publicVideos().pipe(
      map((v) => v.slice(0, 3)),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  capabilities: Capability[] = [
    {
      title: 'Cloud architecture & migration',
      text: 'On-premise, hybrid and cloud-native architectures, planned for FedRAMP and agency ATO requirements from day one.',
    },
    {
      title: 'Custom software engineering',
      text: 'Agile, DevSecOps-driven delivery of mission applications that adapt as program needs change.',
    },
    {
      title: 'ERP modernization',
      text: 'Integrating and modernizing the enterprise systems that run finance, HR, logistics and acquisition.',
    },
    {
      title: 'Digital transformation consulting',
      text: 'Assessments, roadmaps and acquisition-ready strategies for modernizing how agencies work.',
    },
    {
      title: 'Program & project management',
      text: 'Disciplined PMO support that keeps initiatives on schedule, on budget and audit-ready.',
    },
    {
      title: 'Operations & sustainment',
      text: 'Continuous support, monitoring and O&M that keep critical systems secure and available.',
    },
  ];

  practices = [
    { title: 'Security by design', text: 'Aligned to NIST 800-53 and Zero Trust principles across every layer.' },
    { title: 'DevSecOps pipelines', text: 'Automated testing, scanning and deployment for faster, safer releases.' },
    { title: 'Accessible by default', text: 'Section 508 and WCAG-conformant interfaces for every user.' },
    { title: 'Transparent reporting', text: 'Clear metrics and status reporting your COR and program office can rely on.' },
  ];

  pad(n: number): string {
    return String(n + 1).padStart(2, '0');
  }
}
