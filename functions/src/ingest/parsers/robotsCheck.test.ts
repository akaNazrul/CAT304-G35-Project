import { describe, expect, it, vi } from 'vitest';
import { checkRobotsAllowed } from './robotsCheck.js';

describe('checkRobotsAllowed', () => {
  it('allows paths permitted by robots.txt and blocks disallowed paths', async () => {
    const httpClient = {
      get: vi.fn().mockResolvedValue({
        status: 200,
        data: 'User-agent: *\nDisallow: /private/\nAllow: /events\n',
      }),
    };

    expect(await checkRobotsAllowed('https://example.com/events', httpClient)).toBe(true);
    expect(await checkRobotsAllowed('https://example.com/private/list', httpClient)).toBe(false);
  });

  it('fails closed when fetching robots.txt throws an error', async () => {
    const httpClient = {
      get: vi.fn().mockRejectedValue(new Error('network timeout')),
    };

    expect(await checkRobotsAllowed('https://example.com/events', httpClient)).toBe(false);
  });
});
