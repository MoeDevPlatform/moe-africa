import { test, expect } from "@playwright/test";
import { authenticateOrderUi } from "../helpers/orderUiAuth";

const product = { id: 1, name: "Fixture Product", category: "fashion", status: "approved", price: 1000, artisan: "Fixture Artisan", createdAt: new Date().toISOString(), designedFor: ["women"] };
const pageResult = { data: [product], pagination: { page: 1, pageSize: 20, totalPages: 1, totalItems: 1 } };

async function openProducts(page: any, body: unknown, status = 200) {
  await page.route(/\/admin\/products(?:\?.*)?$/, async (route: any) => {
    if (route.request().resourceType() === "document") return route.continue();
    return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
  await authenticateOrderUi(page, { role: "admin", email: "fixture.admin@test.local", password: "fixture" });
  await page.goto("/admin/products", { waitUntil: "domcontentloaded" });
}

test.describe("Products focused states and responsive filters", () => {
  test("populated toolbar uses full search row and mobile filter disclosure", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openProducts(page, pageResult);
    await expect(page.getByTestId("admin-product-search")).toBeVisible();
    await expect(page.getByLabel("Product records").getByText("Fixture Product")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Filters/ })).toHaveText("Filters");
    await expect(page.getByTestId("admin-product-sort-mobile")).toBeVisible();
    await page.getByRole("button", { name: /^Filters/ }).click();
    await expect(page.locator("#admin-products-filter-panel")).toBeVisible();
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.locator("#admin-products-filter-panel")).toBeHidden();
    await page.screenshot({ path: "/tmp/moe-products-final-mobile.png", fullPage: true });
  });

  test("successful empty response is distinct from a failed response", async ({ page }) => {
    await openProducts(page, { data: [], pagination: { page: 1, pageSize: 20, totalPages: 1, totalItems: 0 } });
    await expect(page.getByText("No products are available in the catalogue.").first()).toBeVisible();
    await expect(page.getByText("Unable to load products")).toHaveCount(0);
  });

  test("successful search with no matches has its own empty state", async ({ page }) => {
    await openProducts(page, { data: [], pagination: { page: 1, pageSize: 20, totalPages: 1, totalItems: 0 } });
    await page.getByTestId("admin-product-search").fill("missing product");
    await expect(page.getByText("No products match your search.").first()).toBeVisible();
    await expect(page.getByText("Unable to load products")).toHaveCount(0);
  });

  test("API failure recovers through Retry without retaining the error state", async ({ page }) => {
    let calls = 0;
    await page.route(/\/admin\/products(?:\?.*)?$/, async (route: any) => {
      if (route.request().resourceType() === "document") return route.continue();
      calls += 1;
      return route.fulfill({ status: calls === 1 ? 503 : 200, contentType: "application/json", body: JSON.stringify(calls === 1 ? { message: "Products service unavailable" } : pageResult) });
    });
    await authenticateOrderUi(page, { role: "admin", email: "fixture.admin@test.local", password: "fixture" });
    await page.goto("/admin/products", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("alert")).toContainText("Unable to load products");
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByRole("cell", { name: "Fixture Product", exact: true })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(calls).toBeGreaterThanOrEqual(2);
  });

  test("mobile active-filter count and reset stay in sync", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openProducts(page, pageResult);
    await page.getByRole("button", { name: /^Filters/ }).click();
    await page.getByTestId("admin-product-status").click();
    await page.getByRole("option", { name: "Approved" }).click();
    await expect(page.getByRole("button", { name: "Filters (1)" })).toBeVisible();
    await page.getByTestId("admin-product-clear").click();
    await expect(page.getByRole("button", { name: "Filters" })).toBeVisible();
    await expect(page.getByTestId("admin-product-status")).toContainText("All statuses");
  });

  test("desktop filters remain balanced and search retains full width", async ({ page }) => {
    for (const viewport of [{ width: 1440, columns: 6 }, { width: 1024, columns: 3 }]) {
      await page.setViewportSize({ width: viewport.width, height: 900 });
      await openProducts(page, pageResult);
      const metrics = await page.locator(".admin-products-filter-grid").evaluate((grid: HTMLElement) => ({
        columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
        search: document.querySelector<HTMLInputElement>("[data-testid='admin-product-search']")!.getBoundingClientRect().width,
        row: document.querySelector<HTMLElement>(".admin-products-search-row")!.getBoundingClientRect().width,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      }));
      expect(metrics.columns).toBe(viewport.columns);
      expect(metrics.search).toBeGreaterThanOrEqual(metrics.row - 2);
      expect(metrics.overflow).toBe(0);
    }
  });
});
