import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const appContextMocks = vi.hoisted(() => ({
  useApp: vi.fn(),
}));

const careerChatMocks = vi.hoisted(() => ({
  useCareerChat: vi.fn(),
}));

const profileMocks = vi.hoisted(() => ({
  mapAuthError: vi.fn((error) => error?.message || 'Could not save profile.'),
  updateUserProfile: vi.fn(),
}));

const firebaseMocks = vi.hoisted(() => ({
  getFirebaseFunctions: vi.fn(() => null),
  isFirebaseConfigured: vi.fn(() => true),
}));

vi.mock('../contexts/AppContext.jsx', () => appContextMocks);
vi.mock('../features/ai-assistant/useCareerChat.js', () => careerChatMocks);
vi.mock('../lib/firebase/authService.ts', async (importOriginal) => ({
  ...(await importOriginal()),
  ...profileMocks,
}));
vi.mock('../lib/firebase.js', async (importOriginal) => ({
  ...(await importOriginal()),
  ...firebaseMocks,
}));

import { AssistantPage } from './community.jsx';

function renderAssistantPage() {
  return render(
    <MemoryRouter>
      <AssistantPage />
    </MemoryRouter>,
  );
}

function createChatState(overrides = {}) {
  return {
    messages: [],
    message: '',
    setMessage: vi.fn(),
    thinking: false,
    fallback: false,
    setFallback: vi.fn(),
    errorMessage: '',
    disclaimer: 'Advice only.',
    send: vi.fn(),
    sendPrompt: vi.fn(),
    retry: vi.fn(),
    firebaseReady: false,
    requiresSignIn: false,
    dailyQuestionCount: 5,
    dailyLimitReached: false,
    dailyUsageReady: true,
    dailyUsageError: '',
    maxChars: 500,
    quickPrompts: [],
    ...overrides,
  };
}

describe('AssistantPage access and daily usage', () => {
  const setUserProfile = vi.fn();
  const notify = vi.fn();

  beforeEach(() => {
    firebaseMocks.isFirebaseConfigured.mockReturnValue(true);
    profileMocks.updateUserProfile.mockResolvedValue({
      fullName: 'Student',
      interestTags: ['AI', 'Cloud'],
      targetCareerSlug: 'cybersecurity',
    });
    appContextMocks.useApp.mockReturnValue({
      user: { uid: 'user-1' },
      userProfile: {
        fullName: 'Student',
        interestTags: ['AI', 'Cloud'],
        targetCareerSlug: 'cybersecurity',
      },
      setUserProfile,
      authLoading: false,
      notify,
    });
    careerChatMocks.useCareerChat.mockReturnValue(createChatState());
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('persists a changed target career and updates the app profile', async () => {
    const updatedProfile = {
      fullName: 'Student',
      interestTags: ['AI', 'Cloud'],
      targetCareerSlug: 'artificial-intelligence',
    };
    profileMocks.updateUserProfile.mockResolvedValue(updatedProfile);

    const user = userEvent.setup();
    renderAssistantPage();
    await user.selectOptions(screen.getByLabelText('Target career'), 'artificial-intelligence');

    expect(profileMocks.updateUserProfile).toHaveBeenCalledWith('user-1', {
      fullName: 'Student',
      interestTags: ['AI', 'Cloud'],
      targetCareerSlug: 'artificial-intelligence',
    });
    expect(setUserProfile).toHaveBeenCalledWith(updatedProfile);
    expect(screen.getByLabelText('Target career')).toHaveValue('artificial-intelligence');
    expect(screen.getByRole('link', { name: 'Edit interests' })).toHaveAttribute('href', '/profile');
  });

  it('reverts the target career and shows an error when persistence fails', async () => {
    profileMocks.updateUserProfile.mockRejectedValue(new Error('Firestore write failed.'));

    const user = userEvent.setup();
    renderAssistantPage();
    await user.selectOptions(screen.getByLabelText('Target career'), 'artificial-intelligence');

    expect(await screen.findByRole('alert')).toHaveTextContent('Firestore write failed.');
    expect(screen.getByLabelText('Target career')).toHaveValue('cybersecurity');
    expect(setUserProfile).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith('Firestore write failed.', 'error');
  });

  it('shows daily question usage and remaining questions for a signed-in user', () => {
    renderAssistantPage();

    expect(screen.getByText('5 / 20 questions used today')).toBeInTheDocument();
    expect(screen.getByText('15 remaining')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Daily AI question usage' })).toHaveAttribute('aria-valuenow', '5');
  });

  it('disables chat controls and displays the reset message at the daily limit', () => {
    careerChatMocks.useCareerChat.mockReturnValue(createChatState({
      dailyQuestionCount: 20,
      dailyLimitReached: true,
    }));

    renderAssistantPage();

    expect(screen.getByText('Daily limit reached. It resets tomorrow.')).toBeInTheDocument();
    expect(screen.getByText(/used all 20 questions for today/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/ask about internships/i)).toBeDisabled();
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled();
  });

  it('replaces the chat composer with a sign-in prompt for signed-out users', () => {
    appContextMocks.useApp.mockReturnValue({ user: null, userProfile: null, authLoading: false });
    careerChatMocks.useCareerChat.mockReturnValue(createChatState({
      requiresSignIn: true,
    }));

    renderAssistantPage();

    expect(screen.getByRole('heading', { name: 'Sign in to start chatting' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
    expect(screen.queryByLabelText(/ask about internships/i)).not.toBeInTheDocument();
  });
});
