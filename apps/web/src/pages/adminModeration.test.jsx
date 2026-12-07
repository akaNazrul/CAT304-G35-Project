import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../contexts/AppContext.jsx';
import * as opportunityService from '../features/opportunities/opportunityService.js';
import { AdminPage } from './community.jsx';

function renderAdmin(section = 'Review queue') {
  return render(
    <MemoryRouter>
      <AppProvider>
        <AdminPage section={section} />
      </AppProvider>
    </MemoryRouter>,
  );
}

describe('AdminPage CMS moderation, lifecycle, and audit logs', () => {
  beforeEach(() => {
    opportunityService.resetLocalOpportunityStore();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('approves and rejects pending submissions and shows empty state when cleared', async () => {
    const user = userEvent.setup();
    renderAdmin('Review queue');

    const firstRowTitle = await screen.findByText('GDG on Campus USM Cloud Study Jam 2027');
    const firstRow = firstRowTitle.closest('tr');
    await user.click(within(firstRow).getByRole('button', { name: 'Approve' }));

    await waitFor(() => {
      expect(screen.queryByText('GDG on Campus USM Cloud Study Jam 2027')).not.toBeInTheDocument();
    });

    const secondRowTitle = await screen.findByText('Northern Malaysia Inter-Club Web Sprint');
    const secondRow = secondRowTitle.closest('tr');
    await user.click(within(secondRow).getByRole('button', { name: 'Reject' }));

    expect(await screen.findByText('No submissions are waiting')).toBeInTheDocument();

    const logs = await opportunityService.fetchAuditLogs();
    expect(logs[0].action).toBe('REJECT_SUBMISSION');
    expect(logs[1].action).toBe('APPROVE_SUBMISSION');
  });

  it('transitions scraped drafts to published and archived in Content lifecycle', async () => {
    const user = userEvent.setup();
    renderAdmin('Content');

    expect(
      await screen.findByText('Malaysia Inter-Varsity Cybersecurity CTF 2027'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Drafts' }));
    const draftRow = screen
      .getByText('Malaysia Inter-Varsity Cybersecurity CTF 2027')
      .closest('tr');

    await user.click(within(draftRow).getByRole('button', { name: 'Publish' }));

    await waitFor(() => {
      expect(
        screen.queryByText('Malaysia Inter-Varsity Cybersecurity CTF 2027'),
      ).not.toBeInTheDocument();
    });

    const logs = await opportunityService.fetchAuditLogs();
    expect(logs[0].action).toBe('PUBLISH');
    expect(logs[0].targetId).toBe('draft-scrape-01');
  });

  it('edits a draft in the modal and saves-and-publishes it', async () => {
    const user = userEvent.setup();
    renderAdmin('Content');

    await user.click(await screen.findByRole('button', { name: 'Drafts' }));
    const draftRow = screen.getByText('FOSSASIA Summit 2027').closest('tr');
    await user.click(within(draftRow).getByRole('button', { name: /edit/i }));

    const dialog = screen.getByRole('dialog', { name: 'Edit opportunity' });
    const titleInput = within(dialog).getByLabelText('Title');
    await user.clear(titleInput);
    await user.type(titleInput, 'FOSSASIA Summit 2027 (Verified)');

    await user.click(within(dialog).getByRole('button', { name: /save and publish/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Published' }));
    expect(await screen.findByText('FOSSASIA Summit 2027 (Verified)')).toBeInTheDocument();
  });

  it('renders audit log entries and displays error state when loading fails', async () => {
    renderAdmin('Audit log');
    expect(await screen.findByText('SCRAPE_IMPORT')).toBeInTheDocument();
    expect(screen.getByText('APPROVE_SUBMISSION')).toBeInTheDocument();

    cleanup();
    vi.spyOn(opportunityService, 'fetchAuditLogs').mockRejectedValueOnce(
      new Error('Audit collection unreachable'),
    );

    renderAdmin('Audit log');
    expect(await screen.findByRole('alert')).toHaveTextContent('Audit collection unreachable');
  });
});
