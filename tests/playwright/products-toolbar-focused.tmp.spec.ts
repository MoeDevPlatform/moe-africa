import { test, expect } from "@playwright/test";
import { authenticateOrderUi } from "../helpers/orderUiAuth";

const product = { id: 1, name: "Fixture Product", category: "fashion", status: "approved", price: 1000, artisan: "Fixture Artisan", createdAt: new Date().toISOString(), designedFor: ["women"] };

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
    await openProducts(page, { data: [product], pagination: { page: 1, pageSize: 20, totalPages: 1, totalItems: 1 } });
    await expect(page.getByTestId("admin-product-search")).toBeVisible();
    await expect(page.getByLabel("Product records").getByText("Fixture Product")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Filters/ })).toBeVisible();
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

  test("API failure shows one retryable error state, not an empty result", async ({ page }) => {
    await openProducts(page, { message: "Products service unavailable" }, 503);
    await expect(page.getByRole("alert")).toContainText("Unable to load products");
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(page.getByText(/No products are available|No products match/)).toHaveCount(0);
    await expect(page.getByText("Products service unavailable")).toHaveCount(1);
  });
});
