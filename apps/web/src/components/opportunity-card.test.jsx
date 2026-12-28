import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppProvider } from '../contexts/AppContext.jsx';
import { resetLocalOpportunityStore } from '../features/opportunities/opportunityService.js';
import { opportunities } from '../lib/placeholders/mock/mockData.ts';
import { OpportunityCard } from './domain.jsx';

describe('OpportunityCard', () => {
  beforeEach(() => {
    resetLocalOpportunityStore();
  });

  afterEach(() => {
    cleanup();
    localStorage.removeItem('cs-careerprep-role');
  });

  it('shows opportunity details and an accessible save action', () => {
    render(<MemoryRouter><AppProvider><OpportunityCard opportunity={opportunities[0]} /></AppProvider></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Software Engineering Intern (Backend & Cloud)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Software Engineering Intern (Backend & Cloud)' })).toBeInTheDocument();
  });

  it('toggles saved and unsaved bookmark state for signed-in students', async () => {
    localStorage.setItem('cs-careerprep-role', 'Student');
    const user = userEvent.setup();

    render(<MemoryRouter><AppProvider><OpportunityCard opportunity={opportunities[0]} /></AppProvider></MemoryRouter>);

    const saveButton = screen.getByRole('button', { name: 'Save Software Engineering Intern (Backend & Cloud)' });
    await user.click(saveButton);

    const unsaveButton = await screen.findByRole('button', { name: 'Unsave Software Engineering Intern (Backend & Cloud)' });
    expect(unsaveButton).toHaveAttribute('aria-pressed', 'true');
    expect(unsaveButton).toHaveClass('opportunity-card__bookmark--saved');

    await user.click(unsaveButton);

    const revertedButton = await screen.findByRole('button', { name: 'Save Software Engineering Intern (Backend & Cloud)' });
    expect(revertedButton).toHaveAttribute('aria-pressed', 'false');
    expect(revertedButton).not.toHaveClass('opportunity-card__bookmark--saved');
  });
});
