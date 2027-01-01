import { test, expect } from "@playwright/test";
import { authenticateOrderUi } from "../helpers/orderUiAuth";

test.describe("Seller Centre Package A", () => {
  test.beforeEach(async ({ page }) => {
    await page.route(/\/artisans\/me(\/products)?(\?.*)?$/, async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith("/products")) {
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ id: 41, name: "Fixture woven basket", category: "home", status: "approved", images: [] }], pagination: { page: 1, pageSize: 20, totalPages: 1, totalItems: 1 } }) });
        return;
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: 9, userId: 9, businessName: "Phase 4 Studio", status: "approved", verified: true, totalOrders: 4, pendingOrderCount: 1, profileViews: 12, rating: 4.5, images: [] }) });
    });
    await page.route(/\/orders(\?.*)?$/, async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ id: 101, orderNumber: "MOE-101", productName: "Fixture woven basket", productImage: "", price: 12000, currency: "NGN", status: "confirmed", createdAt: new Date().toISOString(), readiness: { workflowStatus: "awaiting_response", msRemaining: 3600000 }, production: null }], total: 1, summary: { all: 1, new: 1, pending: 1, completed: 0 } }) });
    });
    await authenticateOrderUi(page, {
      role: "artisan",
      email: "artisan@fixture.local",
      password: "fixture-password",
    });
  });

  test("renders the operational overview and supported seller navigation", async ({ page }) => {
    await page.goto("/artisan/dashboard", { waitUntil: "commit" });
    await expect(page.getByTestId("seller-centre")).toBeVisible();
    await expect(page.getByTestId("seller-overview")).toBeVisible();
    await expect(page.getByText("Attention required")).toBeVisible();
    await expect(page.getByText("Review a new order")).toBeVisible();
    await page.getByRole("button", { name: "My Products" }).click();
    await expect(page).toHaveURL(/tab=products/);
    await expect(page.getByText("My Products").last()).toBeVisible();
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
});
