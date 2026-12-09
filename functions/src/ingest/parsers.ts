import * as cheerio from 'cheerio';

export interface ScrapedOpportunityDraft {
  title: string;
  organizer: string;
  category: 'Internship' | 'Hackathon' | 'CTF' | 'Conference' | 'Certification';
  domainTag: string;
  locationType: 'On-Site' | 'Hybrid' | 'Remote';
  locationDetail: string;
  costType: 'Free' | 'Paid';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  deadlineMs: number;
  externalUrl: string;
  description: string;
}

/** Strips HTML tags and normalizes whitespace from untrusted text. */
export function stripHtml(input: string): string {
  const $ = cheerio.load(input);
  return $.text().replace(/\s+/g, ' ').trim();
}

/** Converts an ISO-8601 YouTube duration (e.g. PT1H2M30S) into a readable string. */
export function formatIsoDuration(iso: string): string {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!match) return '0:00';
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  const paddedSeconds = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${paddedSeconds}`;
  }
  return `${minutes}:${paddedSeconds}`;
}

export interface CtftimeApiItem {
  title?: string;
  url?: string;
  ctftime_url?: string;
  description?: string;
  start?: string;
  onsite?: boolean;
  location?: string;
  organizers?: Array<{ name?: string }>;
}

/** Normalizes CTFtime public API events into draft opportunity records. */
export function parseCtftimeEvents(items: CtftimeApiItem[]): ScrapedOpportunityDraft[] {
  const drafts: ScrapedOpportunityDraft[] = [];
  for (const item of items) {
    const title = stripHtml(item.title ?? '');
    const externalUrl = (item.url || item.ctftime_url || '').trim();
    if (!title || !externalUrl.startsWith('http')) continue;

    const parsedDate = item.start ? Date.parse(item.start) : Number.NaN;
    const deadlineMs = Number.isFinite(parsedDate) ? parsedDate : Date.now() + 14 * 86_400_000;
    const organizer = stripHtml(item.organizers?.[0]?.name || 'CTFtime Organizer');
    const description =
      stripHtml(item.description || '') || 'Imported from CTFtime public schedule for admin review.';

    drafts.push({
      title: title.slice(0, 120),
      organizer: organizer.slice(0, 80) || 'CTFtime Organizer',
      category: 'CTF',
      domainTag: 'Cybersecurity',
      locationType: item.onsite ? 'On-Site' : 'Remote',
      locationDetail: item.onsite ? stripHtml(item.location || 'On-Site') : 'Online',
      costType: 'Free',
      difficulty: 'Intermediate',
      deadlineMs,
      externalUrl,
      description: description.slice(0, 1500),
    });
  }
  return drafts;
}

/** Extracts candidate opportunity links/cards from a UniNET MY HTML page. */
export function parseUniNetHtml(html: string, baseUrl = 'https://uninet.my'): ScrapedOpportunityDraft[] {
  const $ = cheerio.load(html);
  const drafts: ScrapedOpportunityDraft[] = [];
  const seenUrls = new Set<string>();

  $('article, .event-card, .opportunity-card, a[href]').each((_, el) => {
    const node = $(el);
    const linkEl = node.is('a') ? node : node.find('a[href]').first();
    const href = linkEl.attr('href')?.trim();
    if (!href) return;

    let resolvedUrl = '';
    try {
      resolvedUrl = new URL(href, baseUrl).toString();
    } catch {
      return;
    }

    if (!resolvedUrl.startsWith('http') || seenUrls.has(resolvedUrl)) return;

    const heading = stripHtml(node.find('h1, h2, h3, h4').first().text() || linkEl.text());
    if (heading.length < 6) return;

    const summary = stripHtml(node.find('p').first().text()) || `Imported public listing: ${heading}`;
    seenUrls.add(resolvedUrl);

    drafts.push({
      title: heading.slice(0, 120),
      organizer: 'UniNET MY',
      category: /intern/i.test(heading) ? 'Internship' : /hack/i.test(heading) ? 'Hackathon' : 'Conference',
      domainTag: /security|ctf|cyber/i.test(heading) ? 'Cybersecurity' : /ai|data/i.test(heading) ? 'AI' : 'Web',
      locationType: 'Hybrid',
      locationDetail: 'Malaysia',
      costType: 'Free',
      difficulty: 'Beginner',
      deadlineMs: Date.now() + 21 * 86_400_000,
      externalUrl: resolvedUrl,
      description: summary.slice(0, 1500),
    });
  });

  return drafts.slice(0, 15);
}
