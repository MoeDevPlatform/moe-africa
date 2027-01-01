import { test, expect } from "@playwright/test";
import { authenticateOrderUi } from "../helpers/orderUiAuth";

test.describe("Seller Centre Package A", () => {
  test.beforeEach(async ({ page }) => {
    await authenticateOrderUi(page, {
      role: "artisan",
      email: "artisan@fixture.local",
      password: "fixture-password",
    });
    await page.route(/\/artisans\/me\/products\/?(?:\?.*)?$/, async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [
        { id: 41, name: "Fixture woven basket", category: "home", status: "approved", revisionStatus: "pending", images: [] },
        { id: 42, name: "Fixture rejected update", category: "home", status: "approved", revisionStatus: "rejected", images: [] },
        { id: 43, name: "Fixture draft", category: "home", status: "draft", images: [] },
        { id: 44, name: "Fixture awaiting approval", category: "home", status: "pending", images: [] },
      ], pagination: { page: 1, pageSize: 20, totalPages: 1, totalItems: 4 } }) });
    });
    await page.route(/\/orders(?:\?.*)?$/, async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ id: 101, orderNumber: "MOE-101", productName: "Fixture woven basket", productImage: "", price: 12000, currency: "NGN", status: "confirmed", createdAt: new Date().toISOString(), readiness: { workflowStatus: "awaiting_response", msRemaining: 3600000 }, production: null }], total: 1, summary: { all: 1, new: 1, pending: 1, completed: 0 } }) });
    });
    await page.goto("/artisan/dashboard?tab=products", { waitUntil: "commit" });
  });

  test("renders the operational overview and supported seller navigation", async ({ page }) => {
    await page.goto("/artisan/dashboard", { waitUntil: "commit" });
    await expect(page.getByTestId("seller-centre")).toBeVisible();
    await expect(page.getByTestId("seller-overview")).toBeVisible();
    await expect(page.getByText("Attention required")).toBeVisible();
    await expect(page.getByText("Review a new order")).toBeVisible();
    await expect(page.getByRole("link", { name: /Seller Centre dashboard/i })).toHaveAttribute("href", "/artisan/dashboard?tab=overview");
    await expect(page.getByRole("link", { name: "Seller Centre", exact: true })).toHaveAttribute("href", "/artisan/dashboard?tab=overview");
    await page.goto("/artisan/dashboard?tab=products", { waitUntil: "commit" });
    await expect(page).toHaveURL(/tab=products/);
    await expect(page.getByText("My Products").last()).toBeVisible();
    await expect(page.getByText("Approved").first()).toBeVisible();
    await expect(page.getByText("Update under review")).toBeVisible();
    await expect(page.getByText("Update rejected")).toBeVisible();
    await expect(page.getByText("Draft", { exact: true })).toBeVisible();
    await expect(page.getByText("Awaiting approval", { exact: true })).toBeVisible();
    await page.getByText("About this update", { exact: true }).click();
    await expect(page.getByText("Published version remains visible while this update is reviewed.")).toBeVisible();
  });

  test("captures responsive synthetic dashboard and product states", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/artisan/dashboard?tab=overview", { waitUntil: "commit" });
    await expect(page.getByTestId("seller-overview")).toBeVisible();
    await page.screenshot({ path: "/tmp/moe-seller-dashboard-desktop.png", fullPage: true });
    await page.goto("/artisan/dashboard?tab=products", { waitUntil: "commit" });
    await expect(page.getByText("Fixture woven basket")).toBeVisible();
    await page.screenshot({ path: "/tmp/moe-seller-products-desktop.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/artisan/dashboard?tab=overview", { waitUntil: "commit" });
    await expect(page.getByTestId("seller-overview")).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: "/tmp/moe-seller-dashboard-mobile.png", fullPage: true });
    await page.getByRole("button", { name: "Open Seller Centre navigation" }).click();
    await page.getByRole("button", { name: "My Products" }).click();
    await expect(page.getByText("Update under review")).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: "/tmp/moe-seller-products-mobile.png", fullPage: true });
  });

  test("provides an overlay mobile drawer and bottom navigation without body overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/artisan/dashboard?tab=overview", { waitUntil: "commit" });
    await expect(page.getByTestId("seller-centre")).toBeVisible();
    const open = page.getByRole("button", { name: "Open Seller Centre navigation" });
    await open.click();
    await expect(page.getByRole("dialog", { name: "Seller Centre navigation" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Seller Centre navigation" })).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.getByRole("navigation", { name: "Seller Centre mobile navigation" })).toBeVisible();
  });

  test("keeps the shell within the viewport at all acceptance widths", async ({ page }) => {
    test.setTimeout(60_000);
    for (const width of [1440, 1280, 1024, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/artisan/dashboard?tab=overview", { waitUntil: "commit" });
      await expect(page.getByTestId("seller-overview")).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const paddingLeft = await page.locator(".seller-content").evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingLeft));
      expect(paddingLeft).toBeGreaterThanOrEqual(width <= 760 ? 16 : 20);
    }
  });
});
