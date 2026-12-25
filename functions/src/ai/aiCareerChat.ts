import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { requireAuth } from '../shared/auth.js';
import { checkAndIncrementRateLimit } from '../shared/rateLimit.js';
import { aiCareerChatRequestSchema } from '../shared/validate.js';
import { fetchCareerGroundingContext } from './grounding.js';
import {
  checkCareerTopicGuardrail,
  MAX_CHAT_HISTORY_TURNS,
  trimChatHistory,
} from './guardrails.js';
import { buildCareerSystemPrompt, CAREER_DISCLAIMER } from './prompt.js';

export const geminiApiKey = defineSecret('GEMINI_API_KEY');

const GEMINI_TIMEOUT_MS = 20_000;
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const getGeminiModel = (): string =>
  String(process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
const GEMINI_MAX_OUTPUT_TOKENS = 400;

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

export interface AiCareerChatResponse {
  reply: string;
  disclaimer: string;
  guardrailBlocked?: boolean;
}

/** Calls the Gemini generateContent REST endpoint with strict timeout and token caps. */
export async function callGeminiCareerChat({
  apiKey,
  systemPrompt,
  history,
  message,
}: GeminiClientParams): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${getGeminiModel()}:generateContent`;
  const trimmedHistory = trimChatHistory(history, MAX_CHAT_HISTORY_TURNS);
  const contents = [
    ...trimmedHistory.map((turn) => ({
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
          maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
          thinkingConfig: { thinkingLevel: 'minimal' },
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

/**
 * Executes the full aiCareerChat workflow:
 * 1) schema validation
 * 2) lightweight scope/length guardrail (saves API tokens)
 * 3) per-user hourly rate limit
 * 4) read-only Firestore grounding (published records only) + profile context
 * 5) Gemini 3.5 Flash-Lite call with trimmed history and token cap
 */
export async function runAiCareerChat(
  db: Firestore,
  uid: string,
  rawData: unknown,
  apiKey: string,
  chatFn = callGeminiCareerChat,
  nowMs = Date.now(),
): Promise<AiCareerChatResponse> {
  const parsed = aiCareerChatRequestSchema.safeParse(rawData);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', parsed.error.issues[0]?.message || 'Invalid chat input.');
  }

  const history = trimChatHistory(parsed.data.history, MAX_CHAT_HISTORY_TURNS);
  const guardrail = checkCareerTopicGuardrail(parsed.data.message, history);
  if (!guardrail.allowed && guardrail.reply) {
    return {
      reply: guardrail.reply,
      disclaimer: CAREER_DISCLAIMER,
      guardrailBlocked: true,
    };
  }

  if (!apiKey) {
    throw new HttpsError('failed-precondition', 'GEMINI_API_KEY secret is not configured.');
  }

  await checkAndIncrementRateLimit(db, uid);

  const userSnap = await db.collection('users').doc(uid).get();
  const profile = userSnap.data() as { interestTags?: string[]; targetCareerSlug?: string } | undefined;
  const grounding = await fetchCareerGroundingContext(db, profile?.targetCareerSlug ?? '', nowMs);

  const systemPrompt = buildCareerSystemPrompt({
    interestTags: profile?.interestTags ?? [],
    targetCareerSlug: profile?.targetCareerSlug ?? '',
    groundingContext: grounding.contextText,
  });

  const reply = await chatFn({
    apiKey,
    systemPrompt,
    history,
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
