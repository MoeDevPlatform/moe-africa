import { test, expect } from "@playwright/test";
import { authenticateOrderUi } from "../helpers/orderUiAuth";

test.describe("Admin redesign structural fixtures", () => {
  test.describe.configure({ timeout: 45_000 });

  test.beforeEach(async ({ page }) => {
    await authenticateOrderUi(page, { role: "admin", email: "fixture.admin@test.local", password: "fixture" });

    await page.route(/\/admin\/custom-orders(\/.*)?(\?.*)?$/, async (route) => {
      if (route.request().resourceType() === "document") return route.continue();
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/ranks")) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [{ artisanId: 7, name: "Fixture Artisan", compositeRank: 91, fulfilmentRate: 1, satisfactionScore: 5, avgResponseTimeHrs: 2, isCustomOrderEligible: true }], total: 1 }) });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [{ id: "co-1", artisanId: 7, customerId: 8, description: "Fixture request", status: "in_review", createdAt: new Date().toISOString(), referenceImages: [] }], total: 1 }) });
    });
    await page.route(/\/admin\/disputes(\/.*)?(\?.*)?$/, async (route) => {
      if (route.request().resourceType() === "document") return route.continue();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ id: "d-1", orderId: 1, customerId: 8, issueType: "delivery", status: "open", description: "Fixture dispute", createdAt: new Date().toISOString() }], pagination: { totalItems: 1 } }) });
    });
    await page.route(/\/admin\/events\/summary(\?.*)?$/, async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ totals: { last24h: 2, last7d: 2 }, byEventType: { last24h: [{ eventType: "product_view", count: 2 }], last7d: [{ eventType: "product_view", count: 2 }] }, last24h: [{ eventType: "product_view", entityType: "product", entityId: 4, entityName: "Fixture Product", count: 2 }], last7d: [] }) }));
    await page.route(/\/admin\/orders(\?.*)?$/, async (route) => {
      if (route.request().resourceType() === "document") return route.continue();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ id: 1, orderNumber: "FIX-1", createdAt: new Date().toISOString(), status: "pending", paymentStatus: "paid", totalAmount: 1000, currency: "NGN" }], pagination: { totalItems: 1, totalPages: 1 } }) });
    });
    await page.route(/\/admin\/sections\/featured_picks$/, async (route) => {
      if (route.request().resourceType() === "document") return route.continue();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ sectionKey: "featured_picks", label: "Featured picks", isActive: true, keywords: [], updatedAt: new Date().toISOString(), items: [] }) });
    });
    await page.route(/\/(products|providers)(\?.*)?$/, async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: Array.from({ length: 11 }, (_, i) => ({ id: i + 1, name: `Fixture product ${i + 1}`, images: [], priceRange: { min: 1000 }, artisanName: "Fixture Artisan" })) }) }));
  });

  test("Custom Orders settles with a request and ranking", async ({ page }) => {
    await page.goto("/admin/custom-orders", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-custom-orders-redesign")).toBeVisible();
    await expect(page.getByText("Fixture request").first()).toBeVisible();
    await expect(page.getByText("Fixture Artisan").first()).toBeVisible();
  });

  test("Disputes settles with a case and detail dialog", async ({ page }) => {
    await page.goto("/admin/disputes", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-disputes-redesign")).toBeVisible();
    await expect(page.getByText("Order #1").first()).toBeVisible();
    await page.getByRole("button", { name: "View case" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("Behaviour settles with event summary data", async ({ page }) => {
    await page.goto("/admin/behaviour", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-behaviour-redesign")).toBeVisible();
    await expect(page.getByText("Fixture Product")).toBeVisible();
  });

  test("Section Details exposes page two for the returned catalogue", async ({ page }) => {
    await page.goto("/admin/sections/featured_picks", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-section-detail-redesign")).toBeVisible();
    await page.getByRole("button", { name: "Browse and add items" }).click();
    await expect(page.getByRole("button", { name: "Go to page 2" })).toBeVisible();
    await page.getByRole("button", { name: "Go to page 2" }).click();
    await expect(page.getByText("Displaying 11–11 of 11")).toBeVisible();
  });

  test("Orders settles with separate Payment and Fulfilment columns", async ({ page }) => {
    await page.goto("/admin/orders", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".admin-orders-redesign")).toBeVisible();
    await expect(page.getByText("Payment", { exact: true })).toBeVisible();
    await expect(page.getByText("Fulfilment", { exact: true })).toBeVisible();
    await expect(page.getByText("FIX-1").first()).toBeVisible();
  });
});
