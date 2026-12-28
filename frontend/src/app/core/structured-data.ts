import { Course, CourseSession, Job } from './models';
import { SITE_NAME, SITE_URL } from './seo.service';

const ORGANIZATION = {
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: SITE_NAME,
  sameAs: SITE_URL,
  logo: `${SITE_URL}/case-logo.png`,
};

const EMPLOYMENT_TYPES: Record<string, string> = {
  'full-time': 'FULL_TIME',
  'part-time': 'PART_TIME',
  contract: 'CONTRACTOR',
  contractor: 'CONTRACTOR',
  'contract-to-hire': 'CONTRACTOR',
  temporary: 'TEMPORARY',
  internship: 'INTERN',
  intern: 'INTERN',
};

/** schema.org JobPosting, so openings can appear in Google's job search. */
export function jobPostingData(job: Job): object {
  const location = (job.location || '').trim();
  const remote = /remote|telework/i.test(location);
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: htmlParagraphs([job.summary, job.description].filter(Boolean).join('\n\n')),
    datePosted: job.created_at.slice(0, 10),
    hiringOrganization: ORGANIZATION,
    url: `${SITE_URL}/careers/${job.id}`,
    identifier: { '@type': 'PropertyValue', name: SITE_NAME, value: String(job.id) },
    directApply: false,
  };
  const type = EMPLOYMENT_TYPES[(job.employment_type || '').trim().toLowerCase()];
  if (type) data['employmentType'] = type;
  if (remote) {
    data['jobLocationType'] = 'TELECOMMUTE';
    data['applicantLocationRequirements'] = { '@type': 'Country', name: 'USA' };
  }
  // Physical location: everything except the word "Remote" (e.g. "Hybrid - Arlington, VA").
  const place = location.replace(/\b(remote|telework|hybrid)\b/gi, '').replace(/^[\s,/()-]+|[\s,/()-]+$/g, '');
  if (place) {
    const [locality, region] = place.split(',').map((p) => p.trim());
    data['jobLocation'] = {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressLocality: locality,
        ...(region ? { addressRegion: region } : {}),
        addressCountry: 'US',
      },
    };
  }
  return data;
}

/** schema.org Course with its upcoming dates and prices. */
export function courseData(course: Course, sessionPriceCents: (s: CourseSession) => number | null): object {
  const instances = course.sessions.map((s) => {
    const online = /online|virtual|remote/i.test(`${s.delivery} ${s.location}`);
    const price = sessionPriceCents(s);
    return {
      '@type': 'CourseInstance',
      courseMode: online ? 'Online' : 'Onsite',
      startDate: s.start_date,
      ...(s.end_date ? { endDate: s.end_date } : {}),
      ...(s.location && !online ? { location: { '@type': 'Place', name: s.location, address: s.location } } : {}),
      ...(price !== null
        ? {
            offers: {
              '@type': 'Offer',
              price: (price / 100).toFixed(2),
              priceCurrency: 'USD',
              availability: s.is_full ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
              url: `${SITE_URL}/courses/${course.id}`,
              category: 'Paid',
            },
          }
        : {}),
    };
  });
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: course.summary || course.description || course.title,
    url: `${SITE_URL}/courses/${course.id}`,
    provider: ORGANIZATION,
    ...(course.category ? { about: course.category } : {}),
    ...(instances.length ? { hasCourseInstance: instances } : {}),
  };
}

/** Plain text with blank-line paragraphs -> simple HTML (Google accepts HTML in job descriptions). */
function htmlParagraphs(text: string): string {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}
