import { httpsCallable } from 'firebase/functions';
import { getFirebaseFunctions } from './client.ts';

export interface ChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export interface YoutubeSearchResult {
  videoId: string;
  title: string;
  channel: string;
  thumbnailUrl: string;
  duration: string;
}

function requireFunctions() {
  const functions = getFirebaseFunctions();
  if (!functions) {
    throw new Error('Firebase Functions is not configured.');
  }
  return functions;
}

/** Invokes the aiCareerChat Cloud Function. */
export async function askCareerAssistant(
  message: string,
  history: ChatHistoryItem[] = [],
): Promise<{ reply: string; disclaimer: string }> {
  const callable = httpsCallable<
    { message: string; history: ChatHistoryItem[] },
    { reply: string; disclaimer: string }
  >(requireFunctions(), 'aiCareerChat');
  const result = await callable({ message, history });
  return result.data;
}

/** Invokes the parseEventFlyerOrCaption admin Cloud Function. */
export async function callParseEventFlyerOrCaption(input: {
  caption?: string;
  imageBase64?: string;
  mimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
}): Promise<{ draftId: string; fields: Record<string, unknown> }> {
  const callable = httpsCallable<
    typeof input,
    { draftId: string; fields: Record<string, unknown> }
  >(requireFunctions(), 'parseEventFlyerOrCaption');
  const result = await callable(input);
  return result.data;
}

/** Invokes the scrapePublicEvents admin Cloud Function. */
export async function callScrapePublicEvents(
  source: 'uninet' | 'ctftime',
): Promise<{ created: number; skipped: number }> {
  const callable = httpsCallable<{ source: 'uninet' | 'ctftime' }, { created: number; skipped: number }>(
    requireFunctions(),
    'scrapePublicEvents',
  );
  const result = await callable({ source });
  return result.data;
}

/** Invokes the youtubeResourceSearch admin Cloud Function. */
export async function callYoutubeResourceSearch(
  query: string,
  maxResults = 5,
): Promise<{ items: YoutubeSearchResult[] }> {
  const callable = httpsCallable<
    { query: string; maxResults: number },
    { items: YoutubeSearchResult[] }
  >(requireFunctions(), 'youtubeResourceSearch');
  const result = await callable({ query, maxResults });
  return result.data;
}
