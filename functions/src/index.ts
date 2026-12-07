import { getApps, initializeApp } from 'firebase-admin/app';

if (!getApps().length) {
  initializeApp();
}

export { parseEventFlyerOrCaption } from './ingest/parseEventFlyerOrCaption.js';
export { scrapePublicEvents } from './ingest/scrapePublicEvents.js';
