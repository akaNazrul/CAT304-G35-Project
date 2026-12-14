import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../../contexts/AppContext.jsx';
import { OpportunitiesDirectory } from './OpportunitiesDirectory.jsx';
import * as opportunityService from './opportunityService.js';

describe('OpportunitiesDirectory', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    opportunityService.resetLocalOpportunityStore();
    vi.restoreAllMocks();
  });

  it('renders opportunities, filters by category and debounced search, and shows empty state', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AppProvider>
          <OpportunitiesDirectory />
        </AppProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Campus Build Sprint' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'CTFs' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Campus Build Sprint' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Beginner Capture the Flag' })).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Search by title or organizer');
    await user.type(searchInput, 'zzznomatch999');

    await waitFor(
      () => {
        expect(screen.getByText('No opportunities match your active filters')).toBeInTheDocument();
      },
      { timeout: 1500 },
    );

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('heading', { name: 'Campus Build Sprint' })).toBeInTheDocument();
  });

  it('displays error state when fetching fails', async () => {
    vi.spyOn(opportunityService, 'fetchPublishedOpportunities').mockRejectedValueOnce(
      new Error('Firestore unavailable'),
    );

    render(
      <MemoryRouter>
        <AppProvider>
          <OpportunitiesDirectory />
        </AppProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Firestore unavailable');
  });
});
