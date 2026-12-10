import { expect, test, type Page } from '@playwright/test';

const adminEmail = process.env.SIM_ADMIN_EMAIL;
const adminPassword = process.env.SIM_ADMIN_PASSWORD;
const recorderEmail = process.env.SIM_RECORDER_EMAIL;
const recorderPassword = process.env.SIM_RECORDER_PASSWORD;
const verifierEmail = process.env.SIM_VERIFIER_EMAIL;
const verifierPassword = process.env.SIM_VERIFIER_PASSWORD;

async function login(page: Page, email: string, password: string) {
  await page.goto('/admin/login', { waitUntil: 'networkidle' });
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/admin/') && url.pathname !== '/admin/login', { timeout: 20_000 });
}

test.describe('local Finance queues', () => {
  test.skip(!adminEmail || !adminPassword || !recorderEmail || !recorderPassword || !verifierEmail || !verifierPassword, 'local simulator credentials are required');

  test('Main Admin can manage Finance staff and view queues', async ({ page }) => {
    await login(page, adminEmail!, adminPassword!);
    await page.goto('/admin/users', { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /Create Finance Staff/i })).toBeVisible();

    await page.getByRole('button', { name: /Create Finance Staff/i }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('input').nth(0).fill(`PW Finance ${Date.now()}`);
    await dialog.locator('input').nth(1).fill(`pw-finance-${Date.now()}@local.test`);
    await dialog.locator('input').nth(2).fill('LocalFinance!234');
    await dialog.getByRole('button', { name: /Create Finance Staff/i }).click();
    await expect(page.getByText(/Finance staff account created/i)).toBeVisible({ timeout: 15_000 });

    await page.goto('/admin/orders?finance=overview', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('finance-queues')).toBeVisible();
    await expect(page.getByText('My Assigned Cases')).toBeVisible();
  });

  test('Finance roles receive only their queue navigation', async ({ browser }) => {
    const recorder = await browser.newPage();
    await login(recorder, recorderEmail!, recorderPassword!);
    await expect(recorder.getByText('Pending Payouts')).toBeVisible();
    await expect(recorder.getByText('Transfers Awaiting Verification')).toHaveCount(0);
    await recorder.close();

    const verifier = await browser.newPage();
    await login(verifier, verifierEmail!, verifierPassword!);
    await expect(verifier.getByText('Transfers Awaiting Verification')).toBeVisible();
    await expect(verifier.getByText('Pending Payouts')).toHaveCount(0);
    await verifier.close();
  });
});
