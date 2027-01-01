import { test, expect, type Page } from "@playwright/test";
import { adminLogin } from "../helpers/authFlows";
import { authenticateOrderUi } from "../helpers/orderUiAuth";

const screenshotPath = (name: string) =>
  `${process.env.ADMIN_SCREENSHOT_DIR ?? "/tmp"}/${name}`;

async function authenticate(page: Page) {
  if (process.env.PLAYWRIGHT_MOCK_AUTH === "1" || process.env.CI === "true") {
    await authenticateOrderUi(page, {
      role: "admin",
      email: "admin@test.local",
      password: "password123",
    });
    return;
  }
  await adminLogin(page);
}

async function expectRedesignedRoute(page: Page, route: string) {
  await page.goto(route, { waitUntil: "domcontentloaded" });
  await expect(page.locator("main").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("[data-admin-redesign='enabled']")).toHaveCount(1);
  await expect(page.locator(".admin-page-redesign")).toHaveCount(1);
}

test.describe("Admin redesign route groups", () => {
  test.describe.configure({ timeout: 60_000 });

  test("dashboard, identity and catalogue routes use the approved redesign", async ({ page }) => {
    await authenticate(page);
    for (const route of [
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
    ]) {
      await expectRedesignedRoute(page, route);
    }
  });

  test("operations, communication and configuration routes use the approved redesign", async ({ page }) => {
    await authenticate(page);
    for (const route of [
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
    ]) {
      await expectRedesignedRoute(page, route);
    }
  });

  test("orders, order details and Finance query/case routes use the approved redesign", async ({ page }) => {
    await authenticate(page);
    for (const route of [
      "/admin/orders",
      "/admin/orders?finance=overview",
      "/admin/orders?finance=pending",
      "/admin/orders?finance=verification",
      "/admin/orders?finance=history",
      "/admin/orders/1",
      "/admin/orders/1?financeCase=1",
    ]) {
      await expectRedesignedRoute(page, route);
    }
  });

  test("flag disabled restores the legacy shell on representative routes", async ({ page }) => {
    test.skip(process.env.ADMIN_REDESIGN_EXPECTED !== "disabled", "Run with VITE_ADMIN_REDESIGN_ENABLED=false");
    await authenticate(page);
    for (const route of [
      "/admin/dashboard",
      "/admin/users",
      "/admin/products/performance",
      "/admin/orders?finance=overview",
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("main").first()).toBeVisible({ timeout: 20_000 });
      await expect(page.locator("[data-admin-redesign='disabled']")).toHaveCount(1);
      await expect(page.locator(".admin-shell-hybrid")).toHaveCount(0);
    }
  });
});

test.describe("Admin redesign screenshot capture", () => {
  test.skip(process.env.CAPTURE_ADMIN_SCREENSHOTS !== "1", "Opt-in evidence capture is separate from functional checks");

  test("captures representative settled views", async ({ page }) => {
    await authenticate(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expectRedesignedRoute(page, "/admin/dashboard");
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-dashboard-desktop.png"), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await expectRedesignedRoute(page, "/admin/users");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-users-mobile.png"), fullPage: true });

    await expectRedesignedRoute(page, "/admin/products/performance");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: screenshotPath("moe-admin-redesign-product-performance-mobile.png"), fullPage: true });
  });
});
