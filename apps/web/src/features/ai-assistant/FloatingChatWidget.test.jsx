import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const callableMock = vi.fn();

const firebaseClientMocks = vi.hoisted(() => ({
  isFirebaseConfigured: vi.fn(() => false),
  getFirebaseFunctions: vi.fn(() => ({})),
}));

const authServiceMocks = vi.hoisted(() => ({
  createAccountWithEmail: vi.fn(),
  mapAuthError: vi.fn((error) => error?.message || 'Authentication failed.'),
  sendPasswordReset: vi.fn(),
  signInWithEmail: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOutUser: vi.fn(),
  subscribeToAuthState: vi.fn((callback) => {
    callback({ user: null, profile: null });
    return () => {};
  }),
  updateUserProfile: vi.fn(),
}));

const placeholderConfigMocks = vi.hoisted(() => ({
  USE_PLACEHOLDERS: true,
}));

vi.mock('firebase/functions', () => ({
  httpsCallable: vi.fn(() => callableMock),
}));
vi.mock('../../lib/firebase/client.ts', () => firebaseClientMocks);
vi.mock('../../lib/firebase.js', () => firebaseClientMocks);
vi.mock('../../lib/firebase/authService.ts', () => authServiceMocks);
vi.mock('../../lib/placeholders/config.js', () => placeholderConfigMocks);

import { AppProvider } from '../../contexts/AppContext.jsx';
import { FloatingChatWidget } from './FloatingChatWidget.jsx';

function renderWidget() {
  return render(
    <AppProvider>
      <MemoryRouter>
        <FloatingChatWidget />
      </MemoryRouter>
    </AppProvider>,
  );
}

function signInUser(uid = 'u1') {
  authServiceMocks.subscribeToAuthState.mockImplementation((callback) => {
    callback({ user: { uid, email: 'student@usm.my' }, profile: { role: 'student' } });
    return () => {};
  });
}

function getTodayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

describe('FloatingChatWidget', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.stubEnv('VITE_CHAT_API_URL', '');
    placeholderConfigMocks.USE_PLACEHOLDERS = true;
    firebaseClientMocks.isFirebaseConfigured.mockReturnValue(false);
    authServiceMocks.subscribeToAuthState.mockImplementation((callback) => {
      callback({ user: null, profile: null });
      return () => {};
    });
  });

  it('shows a sign-in prompt and no active composer for signed-out visitors', async () => {
    const user = userEvent.setup();
    renderWidget();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /open ai career assistant/i }));
    expect(screen.getByRole('dialog', { name: /career assistant/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
    expect(screen.queryByLabelText(/ask about internships/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Latest internships' })).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sends quick prompts for signed-in preview users and politely declines off-topic input', async () => {
    firebaseClientMocks.isFirebaseConfigured.mockReturnValue(true);
    signInUser();
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: /open ai career assistant/i }));
    expect(screen.getByRole('button', { name: 'Latest internships' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Latest internships' }));

    await waitFor(() => {
      expect(screen.getByText(/Sample preview for: Latest internships/i)).toBeInTheDocument();
    });

    const input = screen.getByLabelText(/ask about internships/i);
    await user.type(input, 'Give me a pasta recipe');
    await user.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByText(/I can only help with CS CareerPrep topics/i)).toBeInTheDocument();
    });
  });

  it('calls aiCareerChat with at most 6 history turns and displays error retry on failure', async () => {
    placeholderConfigMocks.USE_PLACEHOLDERS = false;
    firebaseClientMocks.isFirebaseConfigured.mockReturnValue(true);
    signInUser();

    callableMock
      .mockResolvedValueOnce({
        data: { reply: 'Reply 1', disclaimer: 'Verify on official sources.' },
      })
      .mockResolvedValueOnce({
        data: { reply: 'Reply 2', disclaimer: 'Verify on official sources.' },
      })
      .mockResolvedValueOnce({
        data: { reply: 'Reply 3', disclaimer: 'Verify on official sources.' },
      })
      .mockResolvedValueOnce({
        data: { reply: 'Reply 4', disclaimer: 'Verify on official sources.' },
      })
      .mockRejectedValueOnce(new Error('Service temporarily unavailable.'));

    const user = userEvent.setup();
    renderWidget();
    await user.click(screen.getByRole('button', { name: /open ai career assistant/i }));

    for (const prompt of ['Latest internships', 'Upcoming career events', 'Resume tips', 'Interview prep']) {
      await user.click(screen.getByRole('button', { name: prompt }));
      await waitFor(() => expect(screen.getByRole('button', { name: prompt })).not.toBeDisabled());
    }

    const lastCallPayload = callableMock.mock.calls[3][0];
    expect(lastCallPayload.history.length).toBeLessThanOrEqual(6);

    const input = screen.getByLabelText(/ask about internships/i);
    await user.type(input, 'Any workshops listed?');
    await user.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Service temporarily unavailable.');
    });

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a sign-in prompt when live Firebase is enabled and user is signed out', async () => {
    placeholderConfigMocks.USE_PLACEHOLDERS = false;
    firebaseClientMocks.isFirebaseConfigured.mockReturnValue(true);

    const user = userEvent.setup();
    renderWidget();
    await user.click(screen.getByRole('button', { name: /open ai career assistant/i }));

    expect(screen.getByText(/sign in to start chatting/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
  });

  it('calls VITE_CHAT_API_URL via POST fetch instead of httpsCallable when configured', async () => {
    placeholderConfigMocks.USE_PLACEHOLDERS = false;
    firebaseClientMocks.isFirebaseConfigured.mockReturnValue(true);
    signInUser();
    vi.stubEnv('VITE_CHAT_API_URL', 'https://demo.vercel.app/api/aiCareerChat');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        reply: '• Listed internship: USM Security Intern',
        disclaimer: 'Advice only. Verify on official sources.',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    renderWidget();
    await user.click(screen.getByRole('button', { name: /open ai career assistant/i }));
    await user.click(screen.getByRole('button', { name: 'Latest internships' }));

    await waitFor(() => {
      expect(screen.getByText(/USM Security Intern/i)).toBeInTheDocument();
    });

    expect(callableMock).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://demo.vercel.app/api/aiCareerChat',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.message).toBe('Latest internships');
    expect(body.history.length).toBeLessThanOrEqual(6);
  });

  it('enforces the shared 20-question daily limit after a successful answer', async () => {
    const uid = 'daily-limit-user';
    firebaseClientMocks.isFirebaseConfigured.mockReturnValue(true);
    signInUser(uid);
    window.localStorage.setItem(`careerAssistantDailyUsage:${uid}:${getTodayKey()}`, '19');

    const user = userEvent.setup();
    renderWidget();
    await user.click(screen.getByRole('button', { name: /open ai career assistant/i }));
    const promptButton = await screen.findByRole('button', { name: 'Latest internships' });
    await user.click(promptButton);

    await waitFor(() => {
      expect(window.localStorage.getItem(`careerAssistantDailyUsage:${uid}:${getTodayKey()}`)).toBe('20');
    });
    expect(await screen.findByText(/your limit resets tomorrow/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/ask about internships/i)).toBeDisabled();
    expect(screen.getByRole('button', { name: /send message/i })).toBeDisabled();
  });
});
