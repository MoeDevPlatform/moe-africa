import { test, expect } from "@playwright/test";
import { adminLogin } from "../helpers/authFlows";
import { authenticateOrderUi } from "../helpers/orderUiAuth";

async function waitForSettled(page: import("@playwright/test").Page) {
  await expect(page.locator("main").first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
}

async function waitForVerificationSettled(page: import("@playwright/test").Page) {
  await expect.poll(async () => (await page.locator(".admin-verification-table tbody tr").count()) + (await page.getByText("Couldn't load documents.").count()), { timeout: 30_000 }).toBeGreaterThan(0);
}

const screenshotPath = (name: string) => `${process.env.ADMIN_SCREENSHOT_DIR ?? "/tmp"}/${name}`;

test.describe("feature-flagged Admin redesign (read-only)", () => {
  test.describe.configure({ timeout: 120_000 });
  const expectedState = process.env.ADMIN_REDESIGN_EXPECTED ?? "enabled";

  test("keeps approved pages redesigned and held workflows unchanged", async ({ page }) => {
    test.skip(expectedState !== "enabled", "Run with the redesign flag enabled");
    await adminLogin(page);

    const eligible = [
      "/admin/dashboard",
      "/admin/users",
      "/admin/users/1",
      "/admin/artisans",
      "/admin/artisans/1",
      "/admin/products",
      "/admin/products/1",
      "/admin/products/performance",
      "/admin/artisans/performance",
      "/admin/artisans/scores",
      "/admin/orders",
      "/admin/orders?finance=overview",
      "/admin/orders?finance=pending",
      "/admin/orders?finance=verification",
      "/admin/orders?finance=history",
      "/admin/orders/1",
      "/admin/orders/1?financeCase=1",
      "/admin/categories",
      "/admin/sections",
      "/admin/sections/featured_picks",
      "/admin/behaviour",
      "/admin/messages",
      "/admin/settings",
      "/admin/verification",
      "/admin/test-orders",
      "/admin/custom-orders",
      "/admin/disputes",
    ];
    for (const route of eligible) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-admin-redesign='enabled']")).toHaveCount(1);
      await expect(page.locator(".admin-page-redesign")).toHaveCount(1);
    }

    const held: string[] = [];
    for (const route of held) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-admin-redesign='disabled']")).toHaveCount(1);
      await expect(page.locator(".admin-page-redesign")).toHaveCount(0);
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-dashboard-redesign")).toBeVisible();
    await waitForSettled(page);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-dashboard-desktop.png"), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/users", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-users-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-users-mobile.png"), fullPage: true });

    await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-dashboard-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await page.goto("/admin/products/performance", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-product-performance-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-product-performance-mobile.png"), fullPage: true });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/admin/users", { waitUntil: "domcontentloaded" });
    await waitForSettled(page);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-users-desktop.png"), fullPage: true });
    await page.goto("/admin/products", { waitUntil: "domcontentloaded" });
    await waitForSettled(page);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-products-desktop.png"), fullPage: true });
    await page.goto("/admin/artisans", { waitUntil: "domcontentloaded" });
    await waitForSettled(page);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-artisans-desktop.png"), fullPage: true });
    await page.goto("/admin/behaviour", { waitUntil: "domcontentloaded" });
    await waitForSettled(page);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-behaviour-desktop.png"), fullPage: true });

    await page.goto("/admin/orders", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-orders-redesign")).toBeVisible();
    await waitForSettled(page);
    await expect(page.locator(".admin-orders-table [aria-label^='Actions for']")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /view order/i }).first()).toBeVisible();
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-orders-desktop.png"), fullPage: true });
    await page.goto("/admin/orders?finance=overview", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-finance-queues-redesign")).toBeVisible();
    await waitForSettled(page);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-finance-overview-desktop.png"), fullPage: true });
    await page.goto("/admin/orders/1", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-order-details-redesign")).toBeVisible();
    await waitForSettled(page);
    await expect(page.locator("pre")).toHaveCount(0);
    await page.getByRole("button", { name: /update fulfilment status/i }).click();
    await expect(page.getByTestId("order-fulfilment-status-dialog")).toBeVisible();
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-update-status-dialog.png"), fullPage: true });
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByTestId("order-fulfilment-status-dialog")).toBeHidden();
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-order-details-desktop.png"), fullPage: true });
    await page.goto("/admin/orders/2", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-order-details-redesign")).toBeVisible();
    await waitForSettled(page);
    await expect(page.locator("pre")).toHaveCount(0);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-order-details-simple-desktop.png"), fullPage: true });
    await page.goto("/admin/orders/1?financeCase=1", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-order-details-redesign")).toBeVisible();
    await waitForSettled(page);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-finance-case-desktop.png"), fullPage: true });
    await page.goto("/admin/test-orders", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-test-orders-redesign")).toBeVisible();
    await waitForSettled(page);
    await expect(page.locator(".admin-test-orders-table")).toBeVisible();
    await expect(page.locator(".admin-test-orders-mobile-list")).toBeHidden();
    await expect(page.locator(".admin-test-orders-table [aria-label^='Simulator controls']")).toHaveCount(0);
    if (await page.locator(".admin-test-orders-table tbody tr[data-testid^='test-order-row-']").count()) {
      await page.getByRole("button", { name: "Manage" }).first().click();
      await expect(page.getByTestId("test-order-management-drawer")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("test-order-management-drawer")).toBeHidden();
    }
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-test-orders-desktop.png"), fullPage: true });
    const createTestOrder = page.getByTestId("open-create-test-order");
    if (await createTestOrder.isEnabled()) {
      await createTestOrder.click();
      await expect(page.getByTestId("create-test-order-dialog")).toBeVisible();
      await page.screenshot({ path: screenshotPath("moe-admin-redesign-test-order-create.png"), fullPage: true });
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByTestId("create-test-order-dialog")).toBeHidden();
    }
    await page.goto("/admin/verification", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-verification-redesign")).toBeVisible();
    await waitForVerificationSettled(page);
    await expect(page.locator(".admin-verification-table")).toBeVisible();
    await expect(page.locator(".admin-verification-mobile-list")).toBeHidden();
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-verification-desktop.png"), fullPage: true });
    const reviewButton = page.getByRole("button", { name: "Review" }).first();
    if (await reviewButton.count()) {
      await reviewButton.click();
      await expect(page.getByTestId("verification-review-sheet")).toBeVisible();
      await page.screenshot({ path: screenshotPath("moe-admin-redesign-verification-review.png"), fullPage: true });
      await page.route("**/admin/artisans/*/documents/*/file", (route) => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ message: "Not found" }) }));
      const fullSize = page.getByRole("button", { name: "Full size" });
      if (await fullSize.count()) {
        await fullSize.click();
        await expect(page.getByRole("alert")).toContainText(/stored document file is unavailable/i);
        await page.screenshot({ path: screenshotPath("moe-admin-redesign-verification-missing-file.png"), fullPage: true });
      }
      await page.unroute("**/admin/artisans/*/documents/*/file");
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("verification-review-sheet")).toBeHidden();
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/custom-orders", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-custom-orders-redesign")).toBeVisible();
    await waitForSettled(page);
    await expect(page.locator(".admin-custom-orders-redesign").locator("table")).toHaveCount(1);
    await page.goto("/admin/disputes", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-disputes-redesign")).toBeVisible();
    await waitForSettled(page);
    await expect(page.getByTestId("admin-disputes-search")).toBeVisible();
    await page.goto("/admin/behaviour", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-behaviour-redesign")).toBeVisible();
    await waitForSettled(page);
    await expect(page.getByText("Events by type")).toBeVisible();

    await page.goto("/admin/users/1", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-user-detail-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-user-detail-mobile.png"), fullPage: true });

    await page.goto("/admin/sections/featured_picks", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-section-detail-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await page.goto("/admin/orders", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-orders-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-orders-mobile.png"), fullPage: true });
    await page.goto("/admin/orders?finance=overview", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-finance-queues-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-finance-overview-mobile.png"), fullPage: true });
    await page.goto("/admin/orders/1", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-order-details-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-order-details-mobile.png"), fullPage: true });
    await page.goto("/admin/orders/1?financeCase=1", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-order-details-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-finance-case-mobile.png"), fullPage: true });
    await page.goto("/admin/test-orders", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-test-orders-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.locator(".admin-test-orders-table")).toBeHidden();
    await expect(page.locator(".admin-test-orders-mobile-list")).toBeVisible();
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-test-orders-mobile.png"), fullPage: true });
    await page.goto("/admin/verification", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-verification-redesign")).toBeVisible();
    await waitForVerificationSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.locator(".admin-verification-table")).toBeHidden();
    await expect(page.locator(".admin-verification-mobile-list")).toBeVisible();
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-verification-mobile.png"), fullPage: true });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-dashboard-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test("flag disabled restores the existing shell", async ({ page }) => {
    test.skip(expectedState !== "disabled", "Run with VITE_ADMIN_REDESIGN_ENABLED=false");
    if (process.env.PLAYWRIGHT_MOCK_AUTH === "1" || process.env.CI === "true") {
      await authenticateOrderUi(page, { role: "admin", email: "admin@test.local", password: "password123" });
    } else {
      await adminLogin(page);
    }
    for (const route of ["/admin/dashboard", "/admin/users", "/admin/products/performance", "/admin/orders?finance=overview"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-admin-redesign='disabled']")).toHaveCount(1);
      await expect(page.locator(".admin-shell-hybrid")).toHaveCount(0);
    }
  });
});
