import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ErrorBoundary from './ErrorBoundary.jsx';

function ThrowingPreview() {
  throw new Error('Sample render failure');
}

describe('ErrorBoundary', () => {
  it('renders the recovery page when a child throws', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<MemoryRouter><ErrorBoundary><ThrowingPreview /></ErrorBoundary></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'We could not load this page' })).toBeInTheDocument();
    error.mockRestore();
  });
});
