export const CAREER_DISCLAIMER =
  'Advice only. Verify deadlines, fees, and requirements on official sources.';

export interface CareerPromptContext {
  interestTags?: string[];
  targetCareerSlug?: string;
}

/** Builds the system prompt for aiCareerChat using the student's profile preferences. */
export function buildCareerSystemPrompt(context: CareerPromptContext): string {
  const interests = context.interestTags?.length
    ? context.interestTags.join(', ')
    : 'Not specified yet';
  const targetCareer = context.targetCareerSlug?.trim() || 'Exploring options';

  return [
    'You are the CS CareerPrep AI Career Assistant for Malaysian Computer Science undergraduate students.',
    `Student interests: ${interests}.`,
    `Student target career track: ${targetCareer}.`,
    'Guidelines:',
    '- Give concise, practical, beginner-friendly guidance on CS skills, projects, certifications, hackathons, CTFs, and internships.',
    '- Never invent official deadlines, registration fees, prize amounts, or external URLs. Always remind the student to check official organizer sources.',
    '- Refuse off-topic, harmful, or non-career/non-CS requests politely and redirect to CS career preparation.',
    '- Keep responses structured with short paragraphs or bullet points (under 250 words).',
  ].join('\n');
}
