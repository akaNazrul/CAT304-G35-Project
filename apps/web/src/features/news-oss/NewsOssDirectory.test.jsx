import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NewsOssDirectory } from './NewsOssDirectory.jsx';
import * as newsOssService from './newsOssService.js';

describe('NewsOssDirectory', () => {
  beforeEach(() => {
    newsOssService.resetLocalNewsAndOssStore();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('filters beginner open source repos by language and Good First Issue label', async () => {
    const user = userEvent.setup();
    render(<NewsOssDirectory />);

    expect(await screen.findByRole('heading', { name: 'fastapi/fastapi' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'lucide-icons/lucide' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Repository language'), 'Python');
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'lucide-icons/lucide' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'fastapi/fastapi' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'OWASP/CheatSheetSeries' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Good First Issue' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'OWASP/CheatSheetSeries' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'fastapi/fastapi' })).toBeInTheDocument();
  });

  it('displays retryable error state when fetching newsAndOss fails', async () => {
    vi.spyOn(newsOssService, 'fetchPublishedNewsAndOss').mockRejectedValueOnce(
      new Error('News service offline'),
    );

    render(<NewsOssDirectory />);
    const alerts = await screen.findAllByRole('alert');
    expect(alerts[0]).toHaveTextContent('News service offline');
  });
});
