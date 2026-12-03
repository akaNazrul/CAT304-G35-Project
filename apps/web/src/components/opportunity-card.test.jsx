import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppProvider } from '../contexts/AppContext.jsx';
import { opportunities } from '../lib/placeholders/mock/mockData.ts';
import { OpportunityCard } from './domain.jsx';

describe('OpportunityCard', () => {
  it('shows sample opportunity details and an accessible save action', () => {
    render(<MemoryRouter><AppProvider><OpportunityCard opportunity={opportunities[0]} /></AppProvider></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Campus Build Sprint' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Campus Build Sprint' })).toBeInTheDocument();
  });
});
