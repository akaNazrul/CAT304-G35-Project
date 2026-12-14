import { describe, expect, it } from 'vitest';
import { filterDuplicateOpportunities, normalizeUrlKey } from './deduplicate.js';
import { isPathAllowedByRobots } from './parsers/robotsCheck.js';

describe('deduplicate', () => {
  it('strips UTM, fbclid, gclid, and hash fragments while keeping real query parameters', () => {
    expect(
      normalizeUrlKey('https://UniNet.my/events/campus-hack/?utm_source=ig&fbclid=abc123#register'),
    ).toBe('https://uninet.my/events/campus-hack');
    expect(
      normalizeUrlKey('https://example.org/jobs?id=42&utm_medium=social&track=cloud'),
    ).toBe('https://example.org/jobs?id=42&track=cloud');
  });

  it('skips records matching existing externalUrl or title+organizer and intra-batch duplicates', () => {
    const existing = [
      {
        title: 'Campus Hack 2027',
        organizer: 'USM CS Society',
        externalUrl: 'https://uninet.my/events/campus-hack/',
      },
    ];

    const candidates = [
      {
        title: 'Different Title',
        organizer: 'Other Org',
        externalUrl: 'https://uninet.my/events/campus-hack',
      },
      {
        title: '  campus hack 2027 ',
        organizer: 'usm cs society',
        externalUrl: 'https://mirror.example.com/campus-hack',
      },
      {
        title: 'New Cyber CTF',
        organizer: 'CTF Org',
        externalUrl: 'https://ctftime.org/event/555',
      },
      {
        title: 'New Cyber CTF',
        organizer: 'CTF Org',
        externalUrl: 'https://ctftime.org/event/555',
      },
    ];

    const result = filterDuplicateOpportunities(candidates, existing);
    expect(result.unique).toHaveLength(1);
    expect(result.unique[0].title).toBe('New Cyber CTF');
    expect(result.skipped).toBe(3);
  });
});

describe('robotsCheck', () => {
  it('respects User-agent disallow and allow directives', () => {
    const robots = [
      'User-agent: *',
      'Disallow: /private',
      'Allow: /events',
      '',
      'User-agent: CSCareerPrepBot',
      'Disallow: /admin',
    ].join('\n');

    expect(isPathAllowedByRobots(robots, '/events', 'CSCareerPrepBot/1.0')).toBe(true);
    expect(isPathAllowedByRobots(robots, '/admin/panel', 'CSCareerPrepBot/1.0')).toBe(false);
    expect(isPathAllowedByRobots(robots, '/private/secret', 'OtherBot/1.0')).toBe(false);
  });

  it('does not leak Disallow rules from unrelated bots into User-agent *', () => {
    const robots = [
      'User-agent: *',
      'Disallow: /user/',
      '',
      'User-agent: dotbot',
      'Disallow: /',
    ].join('\n');

    expect(isPathAllowedByRobots(robots, '/event/list/upcoming', 'CSCareerPrepBot/1.0')).toBe(true);
    expect(isPathAllowedByRobots(robots, '/user/profile', 'CSCareerPrepBot/1.0')).toBe(false);
    expect(isPathAllowedByRobots(robots, '/event/list/upcoming', 'dotbot/1.0')).toBe(false);
  });
});
