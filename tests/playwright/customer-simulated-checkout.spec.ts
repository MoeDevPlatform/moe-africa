import { expect, test } from '@playwright/test';
import { artisanLogin, customerLogin, adminLogin } from '../helpers/authFlows';
import { PLAYWRIGHT_API_URL } from '../helpers/playwrightEnv';

test.describe('customer simulated checkout', () => {
  test('creates an isolated test order visible to customer, artisan and admin', async ({ page, browser }) => {
    test.setTimeout(180_000);
    test.skip(!process.env.PLAYWRIGHT_CUSTOMER_EMAIL, 'Simulator customer credentials are required');

    const failedRequests: string[] = [];
    page.on('requestfailed', (request) => failedRequests.push(`${request.method()} ${request.url()}`));

    await customerLogin(page);
    await page.goto('/marketplace/product/122', { waitUntil: 'networkidle' });
    const addToCart = page.getByTestId('add-to-cart-btn').first();
    await expect(addToCart).toBeVisible();
    await expect(addToCart).toBeEnabled();
    await addToCart.click();
    await expect(page.getByText('Added to cart', { exact: true }).first()).toBeVisible();
    await page.waitForTimeout(500);
    console.log('[checkout-test] cart keys', await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('cart'))));

    await page.getByRole('link', { name: /Shopping cart/i }).click();
    await expect(page.getByText(/Order Summary/i)).toBeVisible();
    await page.getByRole('button', { name: 'Proceed to Checkout' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();
    await expect(page.getByText(/cart is empty/i)).toHaveCount(0);
    await page.locator('#firstname').fill('Test');
    await page.locator('#lastname').fill('Customer');
    await page.locator('#phone').fill('+2348012345678');
    await page.locator('#address').fill('1 Test Street');
    await page.locator('#city').fill('Lagos');
    await page.locator('#country').click();
    await page.getByRole('option', { name: 'Nigeria' }).click();
    await page.locator('#state').click();
    await page.getByRole('option', { name: 'Lagos', exact: true }).click();
    await page.keyboard.press('Escape');

    await expect(page.getByTestId('payment-method-simulated')).toBeVisible();
    await page.locator('#simulated').check();
    const orderResponse = page.waitForResponse(
      (response) => response.url() === `${PLAYWRIGHT_API_URL}/orders` && response.request().method() === 'POST',
    );
    await page.getByTestId('checkout-submit').click();
    const response = await orderResponse;
    expect(response.ok()).toBeTruthy();
    const order = await response.json();
    expect(order.isTestOrder).toBe(true);
    expect(order.paymentMethod).toBe('simulated');
    await expect(page).toHaveURL(/\/marketplace\/order-confirmation\//);
    await expect(page.getByText(/Order Placed Successfully/i)).toBeVisible();

    const customerOrderUrl = page.url();
    await page.goto('/marketplace/orders', { waitUntil: 'networkidle' });
    await expect(page.getByText(order.productName ?? /Test/i)).toBeVisible();

    const artisanPage = await browser.newPage();
    await artisanLogin(artisanPage);
    await artisanPage.goto('/artisan/dashboard?tab=orders&orderView=all', { waitUntil: 'networkidle' });
    await expect(artisanPage.getByText(order.productName ?? /Test/i)).toBeVisible();

    const adminPage = await browser.newPage();
    await adminLogin(adminPage);
    await adminPage.goto('/admin/test-orders', { waitUntil: 'networkidle' });
    await expect(adminPage.getByText('TEST ORDER').first()).toBeVisible();
    await expect(adminPage.getByText(order.productName ?? /Test/i)).toBeVisible();

    expect(failedRequests, `failed requests: ${failedRequests.join(', ')}`).toEqual([]);
    await artisanPage.close();
    await adminPage.close();
    expect(customerOrderUrl).toContain('/marketplace/order-confirmation/');
  });
});
