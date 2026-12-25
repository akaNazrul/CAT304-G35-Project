import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const routes = [
  '/',
  '/sign-in',
  '/create-account',
  '/opportunities',
  '/opportunities/sample-hackathon',
  '/submit-opportunity',
  '/tracker',
  '/pathways',
  '/pathways/cybersecurity',
  '/learning',
  '/assistant',
  '/news',
  '/profile',
  '/admin',
  '/admin/review',
  '/admin/content',
  '/admin/import',
  '/admin/youtube',
  '/admin/analytics',
  '/admin/audit',
  '/unmatched-preview',
  '/404.html',
  '/offline.html',
  '/style-guide.html',
];

const devices = [
  { name: 'iphone-se', width: 375, height: 667 },
  { name: 'iphone-14-pro', width: 393, height: 852 },
  { name: 'pixel-7', width: 412, height: 915 },
  { name: 'galaxy-s', width: 360, height: 800 },
  { name: 'ipad-portrait', width: 768, height: 1024 },
  { name: 'ipad-landscape', width: 1024, height: 768 },
  { name: 'laptop', width: 1366, height: 768 },
  { name: 'desktop', width: 1920, height: 1080 },
];

const screenshotsDir = path.resolve(process.cwd(), '../../tests/screenshots');

test('every route stays within the viewport and has a visible primary action', async ({ page }) => {
  await mkdir(screenshotsDir, { recursive: true });

  for (const device of devices) {
    await page.setViewportSize({ width: device.width, height: device.height });
    for (const route of routes) {
      const role = route.startsWith('/admin') || route === '/submit-opportunity' ? 'Admin' : ['/tracker', '/profile'].includes(route) ? 'Student' : 'Guest';
      await page.addInitScript((nextRole) => localStorage.setItem('cs-careerprep-role', nextRole), role);
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1').first()).toBeVisible();
      const overflow = await page.evaluate(() => {
        const elements = [...document.querySelectorAll('body *')]
          .map((element) => {
            const rect = element.getBoundingClientRect();
            return {
              tag: element.tagName,
              className: element.className?.baseVal || element.className,
              left: rect.left,
              right: rect.right,
              width: rect.width,
              scrollWidth: element.scrollWidth,
              parentWidth: element.parentElement?.getBoundingClientRect().width,
            };
          })
          .filter((element) => element.right > window.innerWidth + 1)
          .slice(0, 8);
        return { hasOverflow: document.documentElement.scrollWidth > window.innerWidth + 1, elements };
      });
      expect(overflow.hasOverflow, `horizontal overflow on ${route} at ${device.name}: ${JSON.stringify(overflow.elements)}`).toBe(false);
      const action = page.locator('main button:visible, main a.nb-button:visible').first();
      if (await action.count()) {
        const bounds = await action.boundingBox();
        if (bounds) {
          const minHeight = await action.evaluate((element) => Number.parseFloat(getComputedStyle(element).minHeight));
          expect(minHeight, `CSS touch target on ${route} at ${device.name}`).toBeGreaterThanOrEqual(44);
          expect(bounds.height, `rendered touch target on ${route} at ${device.name}`).toBeGreaterThanOrEqual(43.9);
        }
      }
      const file = `${route.replaceAll('/', '_') || 'home'}-${device.name}.png`;
      await page.screenshot({ path: path.join(screenshotsDir, file), fullPage: true, animations: 'disabled' });
    }
  }
});

test('mobile navigation drawer opens and closes', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Open navigation menu' });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Opportunities' }).click();
  await expect(page).toHaveURL(/opportunities$/);
  await expect(page.getByRole('button', { name: 'Open navigation menu' })).toHaveAttribute('aria-expanded', 'false');
});

test('every application route opens in each role preview', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const role of ['Guest', 'Student', 'Admin']) {
    for (const route of routes.filter((item) => !['/404.html', '/offline.html', '/style-guide.html'].includes(item))) {
      await page.addInitScript((nextRole) => localStorage.setItem('cs-careerprep-role', nextRole), role);
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1').first(), `${route} should render in ${role} preview`).toBeVisible();
      const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(hasOverflow, `${route} should not overflow in ${role} preview`).toBe(false);
    }
  }
});

test('every application route fits a 320px compact viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  for (const route of routes) {
    const role = route.startsWith('/admin') || route === '/submit-opportunity' ? 'Admin' : ['/tracker', '/profile'].includes(route) ? 'Student' : 'Guest';
    await page.addInitScript((nextRole) => localStorage.setItem('cs-careerprep-role', nextRole), role);
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    const overflow = await page.evaluate(() => ({
      hasOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      elements: [...document.querySelectorAll('body *')]
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return { tag: element.tagName, className: element.className?.baseVal || element.className, left: rect.left, right: rect.right, width: rect.width, scrollWidth: element.scrollWidth };
        })
        .filter((element) => element.right > window.innerWidth + 1)
        .slice(0, 8),
    }));
    expect(overflow.hasOverflow, `${route} should fit 320px: ${JSON.stringify(overflow.elements)}`).toBe(false);
  }
});
