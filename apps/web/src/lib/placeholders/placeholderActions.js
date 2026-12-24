// TODO(owner): replace with real authentication logic. Owner: Adam.
export async function placeholderSignIn() {
  return { connected: false, message: 'Sign-in is not connected yet' };
}

// TODO(owner): replace with real tracker and roadmap persistence. Owner: Nazrul.
export async function placeholderSaveAction(action, data = {}) {
  return { connected: false, action, data };
}

const SAMPLE_CAREER_SCOPE =
  /\b(intern(ship|ships)?|job(s)?|role(s)?|career(s)?|event(s)?|workshop(s)?|hackathon(s)?|ctf(s)?|conference(s)?|cert(ification|ifications)?|resume|cv|interview(s|ing)?|portfolio|roadmap(s)?|pathway(s)?|track(s)?|resource(s)?|course(s)?|skill(s)?|deadline(s)?|apply)\b/i;

const SAMPLE_OFF_TOPIC_REPLY =
  'I can only help with CS CareerPrep topics such as internships, career events, workshops, resume or interview tips, and platform learning resources. Ask me about upcoming opportunities or how to prepare for your next tech role.';

// TODO(owner): replace with the secure AI chat function. Owner: Adam.
export async function placeholderAskAssistant(message) {
  const text = String(message || '').trim();
  const disclaimer = 'Advice only. Verify deadlines, fees, and requirements on official sources.';
  if (!text || !SAMPLE_CAREER_SCOPE.test(text)) {
    return { reply: SAMPLE_OFF_TOPIC_REPLY, disclaimer };
  }

  return {
    reply: [
      `Sample preview for: ${text}`,
      '• Connect live Firebase (VITE_USE_PLACEHOLDERS=false) to query published Firestore opportunities and events.',
      '• Always verify deadlines, fees, and requirements on official organizer pages.',
    ].join('\n'),
    disclaimer,
  };
}

// TODO(owner): replace with admin import, moderation, and audit logic. Owner: Haris.
export async function placeholderAdminAction(action, data = {}) {
  return { connected: false, action, data };
}
