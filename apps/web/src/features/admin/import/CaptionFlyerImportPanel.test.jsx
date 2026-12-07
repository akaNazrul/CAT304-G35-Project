import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../../../contexts/AppContext.jsx';
import * as opportunityService from '../../opportunities/opportunityService.js';
import { CaptionFlyerImportPanel } from './CaptionFlyerImportPanel.jsx';

describe('CaptionFlyerImportPanel', () => {
  beforeEach(() => {
    opportunityService.resetLocalOpportunityStore();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('validates empty input and parses pasted caption into an ig_ai_import draft', async () => {
    const onImportComplete = vi.fn();
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <AppProvider>
          <CaptionFlyerImportPanel onImportComplete={onImportComplete} />
        </AppProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: /create draft/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Paste an Instagram caption or upload an event flyer image first.',
    );

    await user.type(
      screen.getByLabelText('Pasted caption'),
      'USM AI Buildathon 2027! Join us at USM Penang on 15 April 2027 for a free beginner AI hackathon. Register: https://cs.usm.my/events/ai-buildathon',
    );
    await user.click(screen.getByRole('button', { name: /create draft/i }));

    expect(await screen.findByText(/Draft saved: USM AI Buildathon 2027/i)).toBeInTheDocument();
    expect(onImportComplete).toHaveBeenCalledTimes(1);

    const logs = await opportunityService.fetchAuditLogs();
    expect(logs[0].action).toBe('IG_AI_IMPORT');
  });
});
