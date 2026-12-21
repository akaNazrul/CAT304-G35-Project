import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AppProvider } from '../contexts/AppContext.jsx';
import { submitOpportunity } from '../features/opportunities/opportunityService.js';
import { SubmitOpportunityPage } from './discovery.jsx';

describe('opportunity submission form', () => {
  it('shows field-level validation before accepting a placeholder submission', async () => {
    const user = userEvent.setup();
    render(<AppProvider><SubmitOpportunityPage /></AppProvider>);
    await user.click(screen.getByRole('button', { name: /submit for review/i }));
    expect(screen.getByText('Enter at least 4 characters.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid event URL.')).toBeInTheDocument();
  });

  it('validates direct submitOpportunity calls with the shared Zod schema', async () => {
    await expect(
      submitOpportunity({
        uid: 'student-1',
        values: {
          title: 'Bad',
          organizer: 'Club',
          category: 'Hackathon',
          domainTag: 'Web',
          locationType: 'Remote',
          locationDetail: 'Online',
          costType: 'Free',
          difficulty: 'Beginner',
          deadline: '2027-08-15',
          externalUrl: 'ftp://example.com/bad',
          description: 'Too short',
        },
      }),
    ).rejects.toThrow();
  });
});
