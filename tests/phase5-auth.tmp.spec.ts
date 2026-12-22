import { test, expect, type Page } from '@playwright/test';

async function signIn(page: Page) {
  const failures: string[] = [];
  page.on('requestfailed', r => failures.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText ?? 'failed'}`));
  page.on('console', m => { if (m.type() === 'error') console.log(`[browser-console] ${m.text()}`); });
  await page.goto('/auth', { waitUntil: 'domcontentloaded' });
  await page.locator('#signin-email').fill(process.env.PLAYWRIGHT_ADMIN_EMAIL!);
  await page.locator('#signin-password').fill(process.env.PLAYWRIGHT_ADMIN_PASSWORD!);
  const login = page.waitForResponse(r => r.url().includes('/auth/login') && r.request().method() === 'POST', { timeout: 15_000 });
  await page.getByRole('button', { name: /^sign in$/i }).click();
  const response = await login;
  console.log(`[login] ${response.status()} ${response.url()}`);
  if (failures.length) console.log(`[request-failures] ${failures.join(' | ')}`);
  expect(response.ok()).toBeTruthy();
}

test.describe('Phase 5 authenticated read-only checks', () => {
  test.describe.configure({ timeout: 60_000 });
  test('Product Performance search, selection, clear and mobile metrics', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/products/performance', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Product Performance' })).toBeVisible();
    const row = page.locator('tbody tr').filter({ has: page.locator('th') }).first();
    if (await row.count() && await row.isVisible()) {
      const name = (await row.locator('th').innerText()).trim();
      await row.click();
      await expect(page.getByText('Showing performance for')).toBeVisible();
      await page.getByRole('button', { name: /clear selection/i }).click();
      await expect(page.getByText('Showing performance for')).toHaveCount(0);
      const search = page.getByRole('textbox', { name: 'Search products or artisans' });
      await search.fill(name.slice(0, Math.max(3, Math.min(8, name.length)))); await search.press('Enter');
      await expect(page.locator('tbody tr').first()).toBeVisible();
      await search.fill('zzzz-no-product-match'); await search.press('Enter');
      await expect(page.getByText('No products match these filters.')).toBeVisible();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/products/performance', { waitUntil: 'networkidle' });
    await expect(page.locator('.admin-performance-mobile-list').or(page.getByText('No products match these filters.')).first()).toBeVisible();
  });

  test('Artisan Performance search, selection, clear and mobile metrics', async ({ page }) => {
    await signIn(page); await page.goto('/admin/artisans/performance', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Artisan Performance' })).toBeVisible();
    const row = page.locator('tbody tr').filter({ has: page.locator('th') }).first();
    if (await row.count() && await row.isVisible()) { await row.click(); await expect(page.getByText('Showing performance for')).toBeVisible(); await page.getByRole('button', { name: /clear selection/i }).click(); await expect(page.getByText('Showing performance for')).toHaveCount(0); }
    await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/admin/artisans/performance', { waitUntil: 'networkidle' });
    await expect(page.locator('.admin-performance-mobile-list').or(page.getByText('No artisans match these filters.')).first()).toBeVisible();
  });

  test('Artisan Scores pagination and mobile scores', async ({ page }) => {
    await signIn(page); await page.goto('/admin/artisans/scores', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Artisan Scores' })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.admin-scores-mobile-list').or(page.getByText(/No scores yet/)).first()).toBeVisible();
    const pagination = page.getByRole('navigation', { name: /artisan scores pages/i });
    if (await pagination.count()) { await expect(pagination).toBeVisible(); await expect(page.getByLabel('Rows per page')).toBeVisible(); }
  });

  test('Finance Overview route identity and read-only context', async ({ page }) => {
    await signIn(page); await page.goto('/admin/orders?finance=overview', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Finance Overview' })).toBeVisible();
    await expect(page.getByTestId('admin-finance-context')).toContainText('read-only oversight');
  });
});
