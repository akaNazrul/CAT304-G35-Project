// TODO(owner): replace with real authentication logic. Owner: Adam.
export async function placeholderSignIn() {
  return { connected: false, message: 'Sign-in is not connected yet' };
}

// TODO(owner): replace with real opportunity submission logic. Owner: Haris.
export async function placeholderSubmitOpportunity(values) {
  return { status: 'pending_review', id: `sample-${Date.now()}`, values };
}

// TODO(owner): replace with real tracker and roadmap persistence. Owner: Nazrul.
export async function placeholderSaveAction(action, data = {}) {
  return { connected: false, action, data };
}

// TODO(owner): replace with the secure AI chat function. Owner: Adam.
export async function placeholderAskAssistant(message) {
  return {
    reply: `Sample guidance for: ${message}. Start with one beginner project, then verify requirements on official sources.`,
    disclaimer: 'Advice only. Verify deadlines, fees, and requirements on official sources.',
  };
}

// TODO(owner): replace with admin import, moderation, and audit logic. Owner: Haris.
export async function placeholderAdminAction(action, data = {}) {
  return { connected: false, action, data };
}
