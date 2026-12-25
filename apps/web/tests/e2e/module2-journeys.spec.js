import { expect, test } from '@playwright/test';

test('student cannot access add-event form; admin adds draft, publishes it, and student discovers it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => localStorage.setItem('cs-careerprep-role', 'Student'));
  await page.goto('/opportunities', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: /submit an event|submit an opportunity|add event/i })).toHaveCount(0);

  await page.getByLabel('Development role preview').selectOption('Admin');
  await page.goto('/submit-opportunity', { waitUntil: 'domcontentloaded' });

  await page.getByLabel('Opportunity title').fill('E2E Penang Student Hack');
  await page.getByLabel('Organizer').fill('USM E2E Club');
  await page.getByLabel('Category').selectOption('Hackathon');
  await page.getByLabel('Domain').fill('Web');
  await page.getByLabel('Location detail').fill('Penang');
  await page.getByLabel('Deadline').fill('2027-08-15');
  await page.getByLabel('Official URL').fill('https://example.com/e2e-penang-hack');
  await page
    .getByLabel('Description')
    .fill('End-to-end Playwright verification hackathon open to student builders.');

  await page.getByRole('button', { name: /save draft/i }).click();
  await expect(page.getByText('draft', { exact: true })).toBeVisible();

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Admin' }).click();
  await page.locator('.admin-sidebar').getByRole('link', { name: 'Content' }).click();
  await page.getByRole('button', { name: 'Drafts' }).click();

  const draftRow = page.locator('tr', { hasText: 'E2E Penang Student Hack' });
  await expect(draftRow).toBeVisible();
  await draftRow.getByRole('button', { name: 'Publish' }).click();
  await expect(draftRow).toBeHidden();

  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Opportunities' })
    .click();
  await page.getByPlaceholder(/search/i).fill('E2E Penang Student Hack');
  await expect(page.getByText('E2E Penang Student Hack')).toBeVisible();
});

test('admin scrapes draft, edits and publishes it, and verifies audit log', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => localStorage.setItem('cs-careerprep-role', 'Admin'));
  await page.goto('/admin/import', { waitUntil: 'domcontentloaded' });

  await page.getByRole('button', { name: /run uninet my scraper/i }).click();
  await expect(page.getByText('Created: 1')).toBeVisible();

  await page.locator('.admin-sidebar').getByRole('link', { name: 'Content' }).click();
  await page.getByRole('button', { name: 'Drafts' }).click();

  const draftRow = page.locator('tr', { hasText: 'UniNET Sample Campus Hackathon' });
  await expect(draftRow).toBeVisible();
  await draftRow.getByRole('button', { name: /edit/i }).click();

  const dialog = page.getByRole('dialog', { name: 'Edit opportunity' });
  await dialog.getByLabel('Title').fill('UniNET Campus Hackathon Verified');
  await dialog.getByRole('button', { name: /save and publish/i }).click();
  await expect(dialog).toBeHidden();

  await page.locator('.admin-sidebar').getByRole('link', { name: 'Audit log' }).click();
  await expect(page.getByText('SCRAPE_IMPORT').first()).toBeVisible();
  await expect(page.getByText('PUBLISH').first()).toBeVisible();
});
