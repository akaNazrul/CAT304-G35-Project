import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AppProvider } from '../contexts/AppContext.jsx';
import { SubmitOpportunityPage } from './discovery.jsx';

describe('opportunity submission form', () => {
  it('shows field-level validation before accepting a placeholder submission', async () => {
    const user = userEvent.setup();
    render(<AppProvider><SubmitOpportunityPage /></AppProvider>);
    await user.click(screen.getByRole('button', { name: /submit for review/i }));
    expect(screen.getByText('Enter at least 4 characters.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid event URL.')).toBeInTheDocument();
  });
});
