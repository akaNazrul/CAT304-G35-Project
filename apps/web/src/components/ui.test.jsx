import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState, ErrorState, Skeleton } from './ui.jsx';

describe('list state components', () => {
  it('renders distinct empty and error states', () => {
    render(<><EmptyState title="Nothing here">Try another search.</EmptyState><ErrorState>Try again.</ErrorState></>);
    expect(screen.getByRole('status')).toHaveTextContent('Nothing here');
    expect(screen.getByRole('alert')).toHaveTextContent('Try again.');
  });

  it('marks loading skeleton as decorative', () => {
    const { container } = render(<Skeleton />);
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
  });
});
