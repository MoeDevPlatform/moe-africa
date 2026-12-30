import { test, expect } from "@playwright/test";
import { adminLogin } from "../helpers/authFlows";

async function waitForSettled(page: import("@playwright/test").Page) {
  await expect.poll(() => page.locator(".animate-pulse").count(), { timeout: 30_000 }).toBe(0);
}

test.describe("feature-flagged Admin redesign (read-only)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("keeps eligible pages redesigned and held workflows unchanged", async ({ page }) => {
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
      "/admin/categories",
      "/admin/sections",
      "/admin/sections/featured_picks",
      "/admin/behaviour",
      "/admin/messages",
      "/admin/settings",
    ];
    for (const route of eligible) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-admin-redesign='enabled']")).toHaveCount(1);
      await expect(page.locator(".admin-page-redesign")).toHaveCount(1);
    }

    const held = [
      "/admin/orders",
      "/admin/custom-orders",
      "/admin/disputes",
      "/admin/verification",
      "/admin/test-orders",
    ];
    for (const route of held) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-admin-redesign='disabled']")).toHaveCount(1);
      await expect(page.locator(".admin-page-redesign")).toHaveCount(0);
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-dashboard-redesign")).toBeVisible();
    await waitForSettled(page);
    await page.screenshot({ path: "test-results/admin-redesign-dashboard-desktop.png", fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/users", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-users-redesign")).toBeVisible();
    await waitForSettled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: "test-results/admin-redesign-users-mobile.png", fullPage: true });

    await page.goto("/admin/products/performance", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-product-performance-redesign")).toBeVisible();
    await waitForSettled(page);
    await page.screenshot({ path: "test-results/admin-redesign-product-performance-mobile.png", fullPage: true });
  });
});
