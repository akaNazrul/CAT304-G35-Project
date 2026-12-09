import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { formatIsoDuration } from '../ingest/parsers.js';
import { requireAdmin } from '../shared/auth.js';
import { youtubeSearchRequestSchema } from '../shared/validate.js';

export const youtubeApiKey = defineSecret('YOUTUBE_API_KEY');

export interface YoutubeVideoResult {
  videoId: string;
  title: string;
  channel: string;
  thumbnailUrl: string;
  duration: string;
}

export const youtubeResourceSearch = onCall(
  { secrets: [youtubeApiKey], timeoutSeconds: 20 },
  async (request): Promise<{ items: YoutubeVideoResult[] }> => {
    requireAdmin(request);
    const parsed = youtubeSearchRequestSchema.safeParse(request.data);
    if (!parsed.success) {
      throw new HttpsError('invalid-argument', 'Provide a search query of at least 2 characters.');
    }

    const key = youtubeApiKey.value();
    if (!key) {
      throw new HttpsError('failed-precondition', 'YOUTUBE_API_KEY secret is not configured.');
    }

    const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
    searchUrl.searchParams.set('part', 'snippet');
    searchUrl.searchParams.set('type', 'video');
    searchUrl.searchParams.set('q', parsed.data.query);
    searchUrl.searchParams.set('maxResults', String(parsed.data.maxResults));
    searchUrl.searchParams.set('key', key);

    const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(12_000) });
    if (!searchRes.ok) {
      throw new HttpsError('unavailable', `YouTube search failed (${searchRes.status}).`);
    }

    const searchJson = (await searchRes.json()) as {
      items?: Array<{ id?: { videoId?: string } }>;
    };
    const videoIds = (searchJson.items ?? [])
      .map((item) => item.id?.videoId)
      .filter((id): id is string => Boolean(id));

    if (!videoIds.length) {
      return { items: [] };
    }

    const videosUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    videosUrl.searchParams.set('part', 'snippet,contentDetails');
    videosUrl.searchParams.set('id', videoIds.join(','));
    videosUrl.searchParams.set('key', key);

    const videosRes = await fetch(videosUrl, { signal: AbortSignal.timeout(12_000) });
    if (!videosRes.ok) {
      throw new HttpsError('unavailable', `YouTube videos lookup failed (${videosRes.status}).`);
    }

    const videosJson = (await videosRes.json()) as {
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          channelTitle?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
        };
        contentDetails?: { duration?: string };
      }>;
    };

    const items: YoutubeVideoResult[] = (videosJson.items ?? []).map((video) => ({
      videoId: video.id ?? '',
      title: video.snippet?.title ?? 'Untitled video',
      channel: video.snippet?.channelTitle ?? 'YouTube',
      thumbnailUrl:
        video.snippet?.thumbnails?.medium?.url ?? video.snippet?.thumbnails?.default?.url ?? '',
      duration: formatIsoDuration(video.contentDetails?.duration ?? ''),
    }));

    return { items };
  },
);
