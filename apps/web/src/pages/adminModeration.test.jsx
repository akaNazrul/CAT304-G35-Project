import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../contexts/AppContext.jsx';
import * as newsOssService from '../features/news-oss/newsOssService.js';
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
    newsOssService.resetLocalNewsAndOssStore();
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

  it('edits a pending submission from the review queue and saves-and-publishes it', async () => {
    const user = userEvent.setup();
    renderAdmin('Review queue');

    const firstRow = (
      await screen.findByText('GDG on Campus USM Cloud Study Jam 2027')
    ).closest('tr');
    await user.click(within(firstRow).getByRole('button', { name: /edit/i }));

    const dialog = screen.getByRole('dialog', { name: 'Edit opportunity' });
    const titleInput = within(dialog).getByLabelText('Title');
    await user.clear(titleInput);
    await user.type(titleInput, 'GDG USM Cloud Study Jam 2027 (Edited)');
    await user.click(within(dialog).getByRole('button', { name: /save and publish/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.queryByText('GDG on Campus USM Cloud Study Jam 2027')).not.toBeInTheDocument();

    const adminData = await opportunityService.fetchAdminOpportunities();
    expect(
      adminData.items.some(
        (item) => item.title === 'GDG USM Cloud Study Jam 2027 (Edited)' && item.status === 'published',
      ),
    ).toBe(true);
  });

  it('creates a manual admin opportunity and enforces Zod validation on updates', async () => {
    const user = userEvent.setup();
    renderAdmin('Content');

    await user.click(await screen.findByRole('button', { name: /new opportunity/i }));
    const dialog = screen.getByRole('dialog', { name: 'New opportunity' });
    await user.click(within(dialog).getByLabelText('Title'));
    await user.paste('Admin Seeded AI Sprint');
    await user.click(within(dialog).getByLabelText('Organizer'));
    await user.paste('CS CareerPrep Admins');
    await user.click(within(dialog).getByLabelText('Location detail'));
    await user.paste('Penang, Malaysia');
    await user.click(within(dialog).getByLabelText('Official URL'));
    await user.paste('https://cs.usm.my/ai-sprint');
    await user.click(within(dialog).getByLabelText('Description'));
    await user.paste('A weekend artificial intelligence sprint curated directly by platform administrators.');
    await user.click(within(dialog).getByRole('button', { name: /create and publish/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Admin Seeded AI Sprint')).toBeInTheDocument();

    await expect(
      opportunityService.updateOpportunityDetails({
        opportunityId: 'draft-scrape-01',
        values: {
          title: 'Bad URL Test',
          organizer: 'Club',
          category: 'Hackathon',
          domainTag: 'X'.repeat(45),
          locationType: 'Remote',
          locationDetail: 'Online',
          costType: 'Free',
          difficulty: 'Beginner',
          deadline: '2027-05-01',
          externalUrl: 'ftp://example.com/bad',
          description: 'A long enough description to reach URL and domain checks.',
        },
      }),
    ).rejects.toThrow();
  });

  it('creates and archives a newsAndOss entry in Content', async () => {
    const user = userEvent.setup();
    renderAdmin('Content');

    await user.click(await screen.findByRole('button', { name: /new entry/i }));
    await user.click(screen.getByLabelText('Entry title'));
    await user.paste('Penang Dev News Roundup');
    await user.click(screen.getByLabelText('Entry URL'));
    await user.paste('https://example.com/penang-roundup');
    await user.click(screen.getByLabelText('Summary'));
    await user.paste('Weekly digest of Malaysian student software engineering talks and workshops.');
    await user.click(screen.getByRole('button', { name: /save entry/i }));

    const newsRow = (await screen.findByText('Penang Dev News Roundup')).closest('tr');
    expect(within(newsRow).getByText('published')).toBeInTheDocument();

    await user.click(within(newsRow).getByRole('button', { name: 'Archive' }));
    await waitFor(() => {
      expect(within(newsRow).getByText('archived')).toBeInTheDocument();
    });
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
