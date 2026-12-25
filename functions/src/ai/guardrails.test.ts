import { describe, expect, it } from 'vitest';
import {
  checkCareerTopicGuardrail,
  MAX_CHAT_HISTORY_TURNS,
  MAX_CHAT_MESSAGE_CHARS,
  OFF_TOPIC_REPLY,
  trimChatHistory,
} from './guardrails.js';

describe('AI career chat guardrails', () => {
  it('allows core university career page topics', () => {
    expect(checkCareerTopicGuardrail('Latest internships for CS students?').allowed).toBe(true);
    expect(checkCareerTopicGuardrail('Any upcoming career events or workshops?').allowed).toBe(true);
    expect(checkCareerTopicGuardrail('Resume tips for a software engineering role').allowed).toBe(true);
    expect(checkCareerTopicGuardrail('How to prepare for a technical interview?').allowed).toBe(true);
    expect(checkCareerTopicGuardrail('What certifications match cloud computing?').allowed).toBe(true);
  });

  it('allows general software engineering route questions', () => {
    for (const prompt of [
      'How i want to get in software engineering route',
      'How do I get into cybersecurity?',
      'How can I become a cloud engineer?',
      'Give me a career path roadmap for data',
    ]) {
      expect(checkCareerTopicGuardrail(prompt).allowed).toBe(true);
    }
  });

  it('allows greetings and short follow-ups when conversation history exists', () => {
    expect(checkCareerTopicGuardrail('Hi!').allowed).toBe(true);
    expect(
      checkCareerTopicGuardrail('Any remote ones?', [
        { role: 'user', content: 'Latest internships?' },
        { role: 'assistant', content: 'Here are two internships listed.' },
      ]).allowed,
    ).toBe(true);
  });

  it('blocks off-topic trivia, personal advice, and coding homework dumps', () => {
    for (const prompt of [
      'What is the capital of France?',
      'Give me a quick chocolate cake recipe',
      'Who won the football match last night?',
      'Should I break up with my boyfriend?',
      'Write a python script to reverse a linked list for my homework',
      'Fix my code:\n```js\nconsole.log(x)\n```',
      'Tell me a funny joke about cats',
      'I like cat',
    ]) {
      const result = checkCareerTopicGuardrail(prompt);
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('off_topic');
      expect(result.reply).toBe(OFF_TOPIC_REPLY);
    }
  });

  it('blocks overly long messages before calling Gemini', () => {
    const tooLong = `internship ${'a'.repeat(MAX_CHAT_MESSAGE_CHARS)}`;
    const result = checkCareerTopicGuardrail(tooLong);
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('too_long');
  });

  it('trims conversation history to the last 6 non-empty turns', () => {
    const history = Array.from({ length: 10 }, (_, i) => ({
      role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `Turn ${i + 1}`,
    }));
    const trimmed = trimChatHistory(history);
    expect(trimmed).toHaveLength(MAX_CHAT_HISTORY_TURNS);
    expect(trimmed[0].content).toBe('Turn 5');
    expect(trimmed[5].content).toBe('Turn 10');
  });
});
