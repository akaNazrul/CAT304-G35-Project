import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { requireAuth } from '../shared/auth.js';
import { checkAndIncrementRateLimit } from '../shared/rateLimit.js';
import { aiCareerChatRequestSchema } from '../shared/validate.js';
import { buildCareerSystemPrompt, CAREER_DISCLAIMER } from './prompt.js';

export const geminiApiKey = defineSecret('GEMINI_API_KEY');

const GEMINI_TIMEOUT_MS = 20_000;
const GEMINI_MODEL = 'gemini-2.5-flash';

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface GeminiClientParams {
  apiKey: string;
  systemPrompt: string;
  history: ChatHistoryTurn[];
  message: string;
}

/** Calls the Gemini generateContent REST endpoint with a strict 20-second timeout. */
export async function callGeminiCareerChat({
  apiKey,
  systemPrompt,
  history,
  message,
}: GeminiClientParams): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const contents = [
    ...history.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ];

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          maxOutputTokens: 600,
          temperature: 0.5,
        },
      }),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new HttpsError(
        'deadline-exceeded',
        'The AI assistant took too long to respond. Try again in a moment.',
      );
    }
    throw new HttpsError('unavailable', 'Unable to reach the AI assistant right now.');
  }

  if (!response.ok) {
    throw new HttpsError('unavailable', `AI service returned status ${response.status}.`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const reply = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? '')
    .join('')
    .trim();

  if (!reply) {
    throw new HttpsError('unavailable', 'The AI assistant returned an empty reply.');
  }

  return reply;
}

/** Executes the full aiCareerChat workflow (rate limit, profile injection, Gemini call). */
export async function runAiCareerChat(
  db: Firestore,
  uid: string,
  rawData: unknown,
  apiKey: string,
  chatFn = callGeminiCareerChat,
): Promise<{ reply: string; disclaimer: string }> {
  const parsed = aiCareerChatRequestSchema.safeParse(rawData);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', parsed.error.issues[0]?.message || 'Invalid chat input.');
  }

  if (!apiKey) {
    throw new HttpsError('failed-precondition', 'GEMINI_API_KEY secret is not configured.');
  }

  await checkAndIncrementRateLimit(db, uid);

  const userSnap = await db.collection('users').doc(uid).get();
  const profile = userSnap.data() as { interestTags?: string[]; targetCareerSlug?: string } | undefined;
  const systemPrompt = buildCareerSystemPrompt({
    interestTags: profile?.interestTags ?? [],
    targetCareerSlug: profile?.targetCareerSlug ?? '',
  });

  const reply = await chatFn({
    apiKey,
    systemPrompt,
    history: parsed.data.history ?? [],
    message: parsed.data.message,
  });

  return {
    reply,
    disclaimer: CAREER_DISCLAIMER,
  };
}

export const aiCareerChat = onCall(
  { secrets: [geminiApiKey], timeoutSeconds: 30 },
  async (request) => {
    const { uid } = requireAuth(request);
    return runAiCareerChat(getFirestore(), uid, request.data, geminiApiKey.value());
  },
);
