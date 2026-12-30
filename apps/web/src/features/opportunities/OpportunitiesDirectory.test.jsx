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

    expect(
      await screen.findByRole('heading', { name: "CODE RUSH '27: National Competitive Programming Competition" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'CTFs' }));
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: "CODE RUSH '27: National Competitive Programming Competition" }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'UofTCTF 2027' })).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Search by title or organizer');
    await user.type(searchInput, 'zzznomatch999');

    await waitFor(
      () => {
        expect(screen.getByText('No opportunities match your active filters')).toBeInTheDocument();
      },
      { timeout: 1500 },
    );

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(
      await screen.findByRole('heading', { name: "CODE RUSH '27: National Competitive Programming Competition" }),
    ).toBeInTheDocument();
  });

  it('loads saved tracker IDs once instead of querying per card', async () => {
    localStorage.setItem('cs-careerprep-role', 'Student');
    const batchSpy = vi
      .spyOn(opportunityService, 'fetchSavedOpportunityIds')
      .mockResolvedValueOnce(new Set(['seed-opp-10']));
    const perCardSpy = vi.spyOn(opportunityService, 'getTrackedItemStatus');

    try {
      render(
        <MemoryRouter>
          <AppProvider>
            <OpportunitiesDirectory />
          </AppProvider>
        </MemoryRouter>,
      );

      expect(
        await screen.findByRole('heading', { name: "CODE RUSH '27: National Competitive Programming Competition" }),
      ).toBeInTheDocument();
      expect(batchSpy).toHaveBeenCalledTimes(1);
      expect(perCardSpy).not.toHaveBeenCalled();
      expect(
        screen.getByRole('button', { name: "Unsave CODE RUSH '27: National Competitive Programming Competition" }),
      ).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    } finally {
      localStorage.removeItem('cs-careerprep-role');
    }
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
