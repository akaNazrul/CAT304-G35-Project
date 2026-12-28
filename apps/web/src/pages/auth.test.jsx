import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const firebaseClientMocks = vi.hoisted(() => ({
  isFirebaseConfigured: vi.fn(() => true),
}));

const authServiceMocks = vi.hoisted(() => ({
  completeGoogleRedirectSignIn: vi.fn().mockResolvedValue(null),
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

vi.mock('../lib/firebase/client.ts', () => firebaseClientMocks);
vi.mock('../lib/firebase/authService.ts', () => authServiceMocks);

import { AppProvider } from '../contexts/AppContext.jsx';
import { AuthPage, ProfilePage } from './discovery.jsx';

function renderWithRoutes(initialEntry = '/sign-in') {
  return render(
    <AppProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/sign-in" element={<AuthPage />} />
          <Route path="/create-account" element={<AuthPage create />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/tracker" element={<h1>Tracker destination</h1>} />
          <Route path="/opportunities" element={<h1>Opportunities destination</h1>} />
        </Routes>
      </MemoryRouter>
    </AppProvider>,
  );
}

describe('AuthPage and ProfilePage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    firebaseClientMocks.isFirebaseConfigured.mockReturnValue(true);
    authServiceMocks.subscribeToAuthState.mockImplementation((callback) => {
      callback({ user: null, profile: null });
      return () => {};
    });
  });

  it('switches tabs and shows field validation before calling Firebase', async () => {
    const user = userEvent.setup();
    renderWithRoutes('/sign-in');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters.')).toBeInTheDocument();
    expect(authServiceMocks.signInWithEmail).not.toHaveBeenCalled();

    await user.click(screen.getByRole('tab', { name: 'Create account' }));
    expect(screen.getByLabelText('Full name')).toBeInTheDocument();
  });

  it('signs in with email and navigates to tracker, or shows auth errors', async () => {
    const user = userEvent.setup();
    authServiceMocks.signInWithEmail.mockRejectedValueOnce(new Error('Invalid login'));
    renderWithRoutes('/sign-in');

    await user.type(screen.getByLabelText('Email'), 'student@usm.my');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid login');

    authServiceMocks.signInWithEmail.mockResolvedValueOnce({
      user: { uid: 'u1', email: 'student@usm.my', displayName: 'Aina' },
      profile: {
        fullName: 'Aina',
        email: 'student@usm.my',
        role: 'student',
        interestTags: ['Python'],
        targetCareerSlug: 'cybersecurity',
      },
    });

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Tracker destination' })).toBeInTheDocument();
  });

  it('creates an account with confirm password validation then shows Step 2 onboarding', async () => {
    const user = userEvent.setup();
    authServiceMocks.createAccountWithEmail.mockResolvedValue({
      user: { uid: 'u2', email: 'adam@usm.my', displayName: 'Adam' },
      profile: {
        fullName: 'Adam',
        email: 'adam@usm.my',
        role: 'student',
        interestTags: [],
        targetCareerSlug: '',
      },
      tokenRole: 'student',
    });
    authServiceMocks.updateUserProfile.mockResolvedValue({
      fullName: 'Adam',
      email: 'adam@usm.my',
      role: 'student',
      interestTags: ['AI'],
      targetCareerSlug: 'artificial-intelligence',
    });

    renderWithRoutes('/create-account');

    await user.type(screen.getByLabelText('Full name'), 'Adam');
    await user.type(screen.getByLabelText('Email'), 'adam@usm.my');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.type(screen.getByLabelText('Confirm password'), 'different123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument();
    expect(authServiceMocks.createAccountWithEmail).not.toHaveBeenCalled();

    const confirmInput = screen.getByLabelText(/^Confirm password/i);
    await user.clear(confirmInput);
    await user.type(confirmInput, 'password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() =>
      expect(authServiceMocks.createAccountWithEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'adam@usm.my',
          fullName: 'Adam',
        }),
      ),
    );

    expect(await screen.findByRole('heading', { name: 'What do you want to get into?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'AI' }));
    await user.selectOptions(screen.getByLabelText('Target career (optional)'), 'artificial-intelligence');
    await user.click(screen.getByRole('button', { name: 'Save and continue' }));

    await waitFor(() =>
      expect(authServiceMocks.updateUserProfile).toHaveBeenCalledWith('u2', {
        fullName: 'Adam',
        interestTags: ['AI'],
        targetCareerSlug: 'artificial-intelligence',
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Opportunities destination' })).toBeInTheDocument();
  });

  it('validates email before password reset and supports Google sign-in', async () => {
    const user = userEvent.setup();
    authServiceMocks.sendPasswordReset.mockResolvedValue(undefined);
    authServiceMocks.signInWithGoogle.mockResolvedValue({
      user: { uid: 'g1', email: 'g@usm.my', displayName: 'Google User' },
      profile: { fullName: 'Google User', email: 'g@usm.my', role: 'student', interestTags: ['React'], targetCareerSlug: 'front-end-development' },
      tokenRole: 'student',
    });

    renderWithRoutes('/sign-in');

    await user.click(screen.getByRole('link', { name: 'Forgot password?' }));
    expect(screen.getByText('Enter your email address first to reset your password.')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Email/i), 'g@usm.my');
    await user.click(screen.getByRole('link', { name: 'Forgot password?' }));
    expect(authServiceMocks.sendPasswordReset).toHaveBeenCalledWith('g@usm.my');

    await user.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByRole('heading', { name: 'Tracker destination' })).toBeInTheDocument();
  });

  it('loads and saves Firestore user profile on ProfilePage', async () => {
    const user = userEvent.setup();
    authServiceMocks.subscribeToAuthState.mockImplementation((callback) => {
      callback({
        user: { uid: 'u1', email: 'aina@usm.my', displayName: 'Aina' },
        profile: {
          fullName: 'Aina',
          email: 'aina@usm.my',
          role: 'student',
          interestTags: ['Python'],
          targetCareerSlug: 'cybersecurity',
        },
      });
      return () => {};
    });
    authServiceMocks.updateUserProfile.mockResolvedValue({
      fullName: 'Aina Rahman',
      email: 'aina@usm.my',
      role: 'student',
      interestTags: ['Python', 'Cloud'],
      targetCareerSlug: 'cloud-computing',
    });

    renderWithRoutes('/profile');

    const nameInput = screen.getByLabelText('Full name');
    expect(nameInput).toHaveValue('Aina');
    expect(screen.getByLabelText('Email')).toHaveValue('aina@usm.my');

    await user.clear(nameInput);
    await user.type(nameInput, 'Aina Rahman');
    await user.click(screen.getByRole('button', { name: 'Cloud' }));
    await user.selectOptions(screen.getByLabelText('Target career'), 'cloud-computing');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(authServiceMocks.updateUserProfile).toHaveBeenCalledWith('u1', {
        fullName: 'Aina Rahman',
        interestTags: ['Python', 'Cloud'],
        targetCareerSlug: 'cloud-computing',
      }),
    );
  });
});
