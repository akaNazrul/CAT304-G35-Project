import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { useApp } from '../../contexts/AppContext.jsx';
import { getFirebaseFunctions, isFirebaseConfigured } from '../../lib/firebase.js';
import { USE_PLACEHOLDERS } from '../../lib/placeholders/config.js';
import { placeholderAskAssistant } from '../../lib/placeholders/placeholderActions.js';

export const MAX_CHAT_MESSAGE_CHARS = 500;
export const MAX_CHAT_HISTORY_TURNS = 6;
export const MAX_HISTORY_TURN_CHARS = 1200;
export const DAILY_CHAT_QUESTION_LIMIT = 20;

export const DEFAULT_DISCLAIMER =
  'Advice only. Check deadlines, fees and requirements on the organizer official page.';

export const QUICK_PROMPTS = [
  'Latest internships',
  'Upcoming career events',
  'Resume tips',
  'Interview prep',
];

export const INITIAL_ASSISTANT_MESSAGES = [
  {
    role: 'assistant',
    text: 'Hi. I can help with CS CareerPrep internships, upcoming career events, workshops, resume or interview tips, and learning resources. What would you like to ask?',
  },
];

function buildHistoryPayload(messages) {
  return messages
    .slice(-MAX_CHAT_HISTORY_TURNS)
    .map((item) => ({
      role: item.role,
      content: String(item.text || '').trim().slice(0, MAX_HISTORY_TURN_CHARS),
    }))
    .filter((item) => item.content.length > 0);
}

function getLocalDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDailyUsageStorageKey(uid, date) {
  return uid ? `careerAssistantDailyUsage:${uid}:${date}` : '';
}

function readDailyUsage(storageKey) {
  const storedValue = window.localStorage.getItem(storageKey);
  const count = Number(storedValue);
  return Number.isInteger(count) && count >= 0
    ? Math.min(count, DAILY_CHAT_QUESTION_LIMIT)
    : 0;
}

/**
 * Shared state and invocation hook for both the full /assistant page
 * and the floating career chat widget.
 */
export function useCareerChat({ initialMessages = INITIAL_ASSISTANT_MESSAGES } = {}) {
  const { notify, user } = useApp();
  const [today, setToday] = useState(getLocalDateKey);
  const usageStorageKey = getDailyUsageStorageKey(user?.uid, today);
  const [dailyUsage, setDailyUsage] = useState({ storageKey: '', count: 0, error: '' });
  const firebaseReady = isFirebaseConfigured() && !USE_PLACEHOLDERS;
  const chatApiUrl = String(import.meta.env.VITE_CHAT_API_URL || '').trim();
  const useVercelApi = Boolean(firebaseReady && chatApiUrl);
  const requiresSignIn = !user;
  const dailyQuestionCount = dailyUsage.storageKey === usageStorageKey ? dailyUsage.count : 0;
  const dailyUsageError = dailyUsage.storageKey === usageStorageKey ? dailyUsage.error : '';
  const dailyUsageReady = !user || (Boolean(usageStorageKey) && dailyUsage.storageKey === usageStorageKey);
  const dailyLimitReached = dailyQuestionCount >= DAILY_CHAT_QUESTION_LIMIT;

  const [messages, setMessages] = useState(initialMessages);
  const [message, setMessage] = useState('');
  const [thinking, setThinking] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [lastPrompt, setLastPrompt] = useState('');
  const [disclaimer, setDisclaimer] = useState(DEFAULT_DISCLAIMER);

  useEffect(() => {
    const dateTimer = window.setInterval(() => setToday(getLocalDateKey()), 60_000);
    return () => window.clearInterval(dateTimer);
  }, []);

  useEffect(() => {
    if (!usageStorageKey) {
      setDailyUsage({ storageKey: '', count: 0, error: '' });
      return;
    }

    try {
      setDailyUsage({
        storageKey: usageStorageKey,
        count: readDailyUsage(usageStorageKey),
        error: '',
      });
    } catch {
      setDailyUsage({
        storageKey: usageStorageKey,
        count: 0,
        error: "Today's question usage could not be loaded. Refresh the page to try again.",
      });
    }
  }, [usageStorageKey]);

  useEffect(() => {
    if (!usageStorageKey) return undefined;

    const syncDailyUsage = (event) => {
      if (event.key !== usageStorageKey) return;
      try {
        setDailyUsage({
          storageKey: usageStorageKey,
          count: readDailyUsage(usageStorageKey),
          error: '',
        });
      } catch {
        setDailyUsage({
          storageKey: usageStorageKey,
          count: 0,
          error: "Today's question usage could not be loaded. Refresh the page to try again.",
        });
      }
    };

    window.addEventListener('storage', syncDailyUsage);
    return () => window.removeEventListener('storage', syncDailyUsage);
  }, [usageStorageKey]);

  const sendPrompt = useCallback(
    async (rawText, { clearInput = false } = {}) => {
      const text = String(rawText || '').trim();
      if (!text || thinking) return false;

      if (requiresSignIn) {
        notify('Sign in to use the AI Career Assistant', 'info');
        return false;
      }

      if (!dailyUsageReady) {
        notify("Today's question usage is still loading. Try again in a moment.", 'info');
        return false;
      }

      if (dailyUsageError) {
        notify(dailyUsageError, 'error');
        return false;
      }

      if (dailyLimitReached) {
        notify('You have reached the 20-question daily limit. It resets tomorrow.', 'info');
        return false;
      }

      if (text.length > MAX_CHAT_MESSAGE_CHARS) {
        const limitMsg = `Keep your question under ${MAX_CHAT_MESSAGE_CHARS} characters.`;
        setErrorMessage(limitMsg);
        notify(limitMsg, 'error');
        return false;
      }

      const history = buildHistoryPayload(messages);

      setMessages((current) => [...current, { role: 'user', text }]);
      if (clearInput) setMessage('');
      setLastPrompt(text);
      setThinking(true);
      setFallback(false);
      setErrorMessage('');

      try {
        if (useVercelApi) {
          const headers = { 'Content-Type': 'application/json' };
          if (user && typeof user.getIdToken === 'function') {
            const idToken = await user.getIdToken().catch(() => '');
            if (idToken) headers.Authorization = `Bearer ${idToken}`;
          }
          const response = await fetch(chatApiUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({ message: text, history }),
          });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(payload?.error || 'Unable to reach the AI assistant right now.');
          }
          const reply = payload?.reply;
          if (!reply) throw new Error('Empty reply from AI assistant.');
          if (payload?.disclaimer) {
            setDisclaimer(payload.disclaimer);
          }
          setMessages((current) => [...current, { role: 'assistant', text: reply }]);
        } else if (firebaseReady && user) {
          const functions = getFirebaseFunctions();
          if (!functions) throw new Error('Cloud Functions client is not initialized.');
          const callable = httpsCallable(functions, 'aiCareerChat');
          const response = await callable({ message: text, history });
          const reply = response.data?.reply;
          if (!reply) throw new Error('Empty reply from AI assistant.');
          if (response.data?.disclaimer) {
            setDisclaimer(response.data.disclaimer);
          }
          setMessages((current) => [...current, { role: 'assistant', text: reply }]);
        } else {
          const result = await placeholderAskAssistant(text);
          if (result.disclaimer) setDisclaimer(result.disclaimer);
          setMessages((current) => [...current, { role: 'assistant', text: result.reply }]);
        }

        const nextCount = Math.min(dailyQuestionCount + 1, DAILY_CHAT_QUESTION_LIMIT);
        setDailyUsage({ storageKey: usageStorageKey, count: nextCount, error: '' });
        try {
          window.localStorage.setItem(usageStorageKey, String(nextCount));
        } catch {
          const storageError = "Today's question usage could not be saved. Refresh the page to try again.";
          setDailyUsage({ storageKey: usageStorageKey, count: nextCount, error: storageError });
          notify(storageError, 'error');
        }
        return true;
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'Assistant request failed. Try again in a moment.';
        setFallback(true);
        setErrorMessage(msg);
        notify(msg, 'error');
        return false;
      } finally {
        setThinking(false);
      }
    },
    [
      chatApiUrl,
      dailyLimitReached,
      dailyQuestionCount,
      dailyUsageReady,
      dailyUsageError,
      firebaseReady,
      messages,
      notify,
      requiresSignIn,
      thinking,
      usageStorageKey,
      useVercelApi,
      user,
    ],
  );

  const send = useCallback(
    async (event) => {
      if (event?.preventDefault) event.preventDefault();
      return sendPrompt(message, { clearInput: true });
    },
    [message, sendPrompt],
  );

  const retry = useCallback(() => {
    setFallback(false);
    setErrorMessage('');
    if (lastPrompt && !requiresSignIn) {
      setMessage(lastPrompt);
    }
    notify(
      firebaseReady
        ? 'Assistant is ready for another question'
        : 'Sample assistant is ready for another question',
    );
  }, [firebaseReady, lastPrompt, notify, requiresSignIn]);

  return {
    messages,
    message,
    setMessage,
    thinking,
    fallback,
    setFallback,
    errorMessage,
    disclaimer,
    send,
    sendPrompt,
    retry,
    firebaseReady,
    requiresSignIn,
    dailyQuestionCount,
    dailyLimitReached,
    dailyUsageReady,
    dailyUsageError,
    maxChars: MAX_CHAT_MESSAGE_CHARS,
    quickPrompts: QUICK_PROMPTS,
  };
}
