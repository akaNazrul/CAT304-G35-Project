export const MAX_CHAT_MESSAGE_CHARS = 500;
export const MAX_CHAT_HISTORY_TURNS = 6;
export const MAX_HISTORY_TURN_CHARS = 1200;

export const OFF_TOPIC_REPLY =
  'I can only help with CS CareerPrep topics such as internships, career events, workshops, resume or interview tips, and platform learning resources. Ask me about upcoming opportunities or how to prepare for your next tech role.';

export const MESSAGE_TOO_LONG_REPLY = `Please keep your question under ${MAX_CHAT_MESSAGE_CHARS} characters so I can give you a focused answer about internships, career events, workshops, or career prep.`;

export interface GuardrailHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface GuardrailResult {
  allowed: boolean;
  reason?: 'off_topic' | 'too_long';
  reply?: string;
}

const GREETING_PATTERN =
  /^(hi|hello|hey|good\s+(morning|afternoon|evening)|thanks|thank\s+you|ty|ok|okay|help|what\s+can\s+you\s+do|who\s+are\s+you|how\s+does\s+this\s+work)[!.,?\s]*$/i;

const CAREER_SCOPE_PATTERN =
  /\b(intern(ship|ships)?|job(s)?|role(s)?|career(s)?|opening(s)?|hiring|recruit(er|ment|ing)?|apply|application(s)?|deadline(s)?|closing|event(s)?|workshop(s)?|seminar(s)?|talk(s)?|hackathon(s)?|ctf(s)?|conference(s)?|bootcamp(s)?|cert(ification|ifications|ified)?|course(s)?|tutorial(s)?|resource(s)?|learning|roadmap(s)?|pathway(s)?|track(s)?|resume|cv|cover\s+letter|interview(s|ing)?|portfolio|linkedin|github|tracker|skill(s)?|salary|stipend|fresh\s+grad|graduate|entry[- ]level|junior|undergrad|software\s+eng(in(eer|eering))?|data\s+analyt|cybersecurity|cloud\s+comput|front[- ]?end|back[- ]?end|full[- ]?stack|machine\s+learning|devops|ai\s+career|usm|cs\s+careerprep|platform|submit|organizer|listed|available|upcoming|latest|recommend|prepare|prep|project\s+idea|open[- ]?source|oss|news|compTIA|aws|isc2|google\s+data|power\s+bi|get\s+(in|into)|become\s+(a|an)|tech\s+(career|role|track|route|path))\b/i;

const HOMEWORK_OR_CODE_DUMP_PATTERN =
  /(```[\s\S]*```|\b(homework|assignment|quiz|exam\s+answer|final\s+year\s+thesis|essay\s+for\s+me|write\s+my\s+essay|solve\s+this\s+(equation|problem|integral|derivative|code)|debug\s+(this|my)\s+(code|program|script|bug|error)|fix\s+my\s+(code|bug|syntax|error)|implement\s+(a|an|the)\s+(binary\s+tree|linked\s+list|sort|algorithm|class|function)|write\s+(a|an)\s+(python|java|c\+\+|c|js|javascript|sql|html)\s+(code|program|script|function)\s+(to|that|for)|leetcode|hackerrank|time\s+complexity\s+of)\b)/i;

const EXPLICIT_OFF_TOPIC_PATTERN =
  /\b(recipe|cook(ing)?|bake|ingredient|weather|forecast|temperature\s+outside|football|soccer|basketball|nba|fifa|world\s+cup|cricket|f1|formula\s+1|match\s+score|movie(s)?|netflix|anime|manga|k[- ]?drama|celebrity|gossip|lyric(s)?|write\s+(a|me\s+a)\s+(poem|song|story|joke|haiku|essay)|tell\s+(me\s+)?a\s+joke|horoscope|zodiac|astrology|tarot|dating|boyfriend|girlfriend|breakup|relationship\s+advice|marriage|medical\s+advice|diagnos(e|is)|symptom(s)?|prescription|medication|workout\s+plan|diet\s+plan|weight\s+loss|crypto\s+price|bitcoin|stock\s+pick|forex|gambling|betting|capital\s+of|president\s+of|prime\s+minister\s+of|who\s+invented|who\s+won|history\s+of\s+the|translate\s+this|travel\s+itinerary|flight\s+ticket|hotel\s+in|restaurant\s+near)\b/i;

/** Returns only the last `maxTurns` non-empty messages, each capped to `MAX_HISTORY_TURN_CHARS`. */
export function trimChatHistory(
  history: GuardrailHistoryTurn[] | undefined,
  maxTurns = MAX_CHAT_HISTORY_TURNS,
): GuardrailHistoryTurn[] {
  if (!Array.isArray(history) || !history.length) return [];
  return history
    .filter((turn) => turn && (turn.role === 'user' || turn.role === 'assistant') && turn.content.trim().length > 0)
    .slice(-maxTurns)
    .map((turn) => ({
      role: turn.role,
      content: turn.content.trim().slice(0, MAX_HISTORY_TURN_CHARS),
    }));
}

/**
 * Lightweight deterministic pre-check to block overly long or off-topic prompts
 * before invoking Gemini so API tokens are reserved for CS career questions.
 */
export function checkCareerTopicGuardrail(
  rawMessage: string,
  history: GuardrailHistoryTurn[] = [],
): GuardrailResult {
  const message = rawMessage.trim();
  if (!message) {
    return { allowed: false, reason: 'off_topic', reply: OFF_TOPIC_REPLY };
  }

  if (message.length > MAX_CHAT_MESSAGE_CHARS) {
    return { allowed: false, reason: 'too_long', reply: MESSAGE_TOO_LONG_REPLY };
  }

  // Always block fenced code dumps and explicit homework/debug requests even if career words appear.
  if (HOMEWORK_OR_CODE_DUMP_PATTERN.test(message)) {
    return { allowed: false, reason: 'off_topic', reply: OFF_TOPIC_REPLY };
  }

  if (GREETING_PATTERN.test(message)) {
    return { allowed: true };
  }

  const hasCareerKeyword = CAREER_SCOPE_PATTERN.test(message);

  if (EXPLICIT_OFF_TOPIC_PATTERN.test(message)) {
    return { allowed: false, reason: 'off_topic', reply: OFF_TOPIC_REPLY };
  }

  if (hasCareerKeyword) {
    return { allowed: true };
  }

  // Allow short conversational follow-ups (e.g. "Any remote ones?", "Tell me more") when context exists.
  const wordCount = message.split(/\s+/).filter(Boolean).length;
  if (history.length > 0 && wordCount <= 8 && message.length <= 80) {
    return { allowed: true };
  }

  return { allowed: false, reason: 'off_topic', reply: OFF_TOPIC_REPLY };
}
