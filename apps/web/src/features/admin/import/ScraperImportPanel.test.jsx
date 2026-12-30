import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../../../contexts/AppContext.jsx';
import * as opportunityService from '../../opportunities/opportunityService.js';
import { ScraperImportPanel } from './ScraperImportPanel.jsx';

describe('ScraperImportPanel', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    opportunityService.resetLocalOpportunityStore();
    vi.restoreAllMocks();
  });

  it('triggers UniNET MY and CTFtime scrapers and renders created/skipped counts', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AppProvider>
          <ScraperImportPanel />
        </AppProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: /Run UniNET MY scraper/i }));
    await waitFor(() => {
      expect(screen.getByText('Created: 1')).toBeInTheDocument();
      expect(screen.getByText('Skipped: 0')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Run CTFtime scraper/i }));
    await waitFor(() => {
      expect(screen.getAllByText('Created: 1')).toHaveLength(2);
    });

    expect(screen.getByRole('link', { name: /Review drafts in Content/i })).toHaveAttribute(
      'href',
      '/admin/content',
    );
  });

  it('surfaces isolated error alerts if a source scrape fails', async () => {
    vi.spyOn(opportunityService, 'triggerScrapePublicEvents').mockRejectedValueOnce(
      new Error('Network timeout'),
    );
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <AppProvider>
          <ScraperImportPanel />
        </AppProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: /Run UniNET MY scraper/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Network timeout');
  });
});
