import { expect, test, type Page } from "@playwright/test";
import { authenticateOrderUi, skipUnlessLocalOrCiApp } from "../helpers/orderUiAuth";

// All API traffic is fulfilled locally. Never use real customer records.
async function isolatedInbox(page: Page) {
  const appOrigin = new URL(test.info().project.use.baseURL ?? "http://localhost:8080").origin;
  let retry = false;
  const requests: number[][] = [];
  const contactRequests: number[] = [];
  let rows = Array.from({ length: 25 }, (_, i) => ({
    id: i + 1, customerId: i + 100, providerId: 9, providerName: "Isolated Studio",
    customerName: `Isolated customer ${i + 1}`, customerEmail: `user${i + 1}@example.test`,
    artisanId: 9, artisanName: "Isolated Studio", source: "conversation",
    lastMessage: "Disposable test inquiry", status: "unread", unreadCount: 1,
    lastMessageAt: new Date(Date.UTC(2026, 0, 30 - i)).toISOString(),
    lastMessageTime: new Date(Date.UTC(2026, 0, 30 - i)).toISOString(),
  }));
  const contacts = Array.from({ length: 5 }, (_, i) => ({
    id: i + 1, source: "contact_us", senderEmail: `contact${i + 1}@example.test`,
    message: "Disposable Contact Us inquiry", isRead: false, createdAt: "2025-01-01T00:00:00Z",
  }));
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === appOrigin && !["xhr", "fetch"].includes(request.resourceType())) return route.continue();
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname.endsWith("/admin/conversations") && request.method() === "GET") {
      const pageNo = Number(url.searchParams.get("page") || 1);
      return json({ data: rows.slice((pageNo - 1) * 10, pageNo * 10), pagination: { totalPages: Math.ceil(rows.length / 10), totalItems: rows.length } });
    }
    if (url.pathname.endsWith("/admin/messages") && request.method() === "GET") return json({ data: contacts, pagination: { totalPages: 1 } });
    if (url.pathname.endsWith("/admin/conversations/bulk-delete")) {
      const { ids } = request.postDataJSON() as { ids: number[] };
      requests.push(ids);
      const deletedIds = ids.filter(id => retry || id !== 23);
      rows = rows.filter(row => !deletedIds.includes(row.id));
      return json({ success: true, deletedIds, deleted: deletedIds.length });
    }
    if (/\/admin\/messages\/contact\/\d+$/.test(url.pathname)) {
      const id = Number(url.pathname.split("/").at(-1));
      contactRequests.push(id);
      return id === 3 ? json({ message: "Isolated archive unavailable" }, 503) : json({ success: true, id });
    }
    return json({ data: [], count: 0, enabled: false });
  });
  await authenticateOrderUi(page, { role: "admin", email: "isolated.admin@example.test", password: "IsolatedPassword123!" });
  await page.goto("/admin/messages");
  await expect(page.getByTestId("admin-message-row")).toHaveCount(10);
  return { requests, contactRequests, retry: () => { retry = true; } };
}

test.describe("Admin messages all matching pages — isolated API only", () => {
  test.beforeEach(() => {
    test.skip(skipUnlessLocalOrCiApp() || process.env.PLAYWRIGHT_MOCK_AUTH !== "1", "Local app and mocked auth required");
  });

  test("selects 30 across three pages, preserves navigation and excludes just one", async ({ page }) => {
    await isolatedInbox(page);
    await page.getByTestId("admin-messages-select-all").click();
    await expect(page.getByTestId("admin-messages-selected-count")).toHaveText("30 selected");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByTestId("admin-message-select").first()).toBeChecked();
    await page.getByTestId("admin-message-select").first().click();
    await expect(page.getByTestId("admin-messages-selected-count")).toHaveText("29 selected");
    await expect(page.getByTestId("admin-messages-select-all")).toHaveAttribute("data-state", "indeterminate");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByTestId("admin-message-select").last()).toBeChecked();
    await expect(page.getByTestId("admin-messages-selected-count")).toHaveText("29 selected");
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await expect(page.getByTestId("admin-message-select").first()).not.toBeChecked();
  });

  test("filter and search changes clear unrelated selections", async ({ page }) => {
    await isolatedInbox(page);
    await page.getByTestId("admin-messages-select-all").click();
    await page.getByRole("tab", { name: /Contact Us/ }).click();
    await expect(page.getByTestId("admin-messages-selection-bar")).toHaveCount(0);
    await page.getByTestId("admin-messages-select-all").click();
    await expect(page.getByTestId("admin-messages-selected-count")).toHaveText("5 selected");
    await page.getByLabel("Search conversations").fill("contact1");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByTestId("admin-messages-selection-bar")).toHaveCount(0);
    await expect(page.getByTestId("admin-message-row")).toHaveCount(1);
  });

  test("archives all selected pages and sources, retains failures and protects exclusions", async ({ page }) => {
    const state = await isolatedInbox(page);
    await page.getByTestId("admin-messages-select-all").click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByTestId("admin-message-select").first().click(); // Exclude conversation 11.
    await page.getByTestId("admin-messages-bulk-delete").click();
    await page.getByTestId("admin-messages-bulk-delete-confirm").click();
    await expect(page.getByTestId("admin-messages-selected-count")).toHaveText("2 selected");
    expect(state.requests[0]).toHaveLength(24);
    expect(state.requests[0]).toContain(25);
    expect(state.requests[0]).not.toContain(11);
    expect([...state.contactRequests].sort()).toEqual([1, 2, 3, 4, 5]);
    await expect(page.locator('[data-selection-key="conversation:11"] [data-testid="admin-message-select"]')).not.toBeChecked();
    await expect(page.locator('[data-selection-key="conversation:23"] [data-testid="admin-message-select"]')).toBeChecked();
    await expect(page.locator('[data-selection-key="contact_message:3"] [data-testid="admin-message-select"]')).toBeChecked();
    state.retry();
    await page.getByTestId("admin-messages-bulk-delete").click();
    await page.getByTestId("admin-messages-bulk-delete-confirm").click();
    await expect(page.getByTestId("admin-messages-selected-count")).toHaveText("1 selected");
    expect(state.requests[1]).toEqual([23]);
    expect(state.contactRequests.slice(5)).toEqual([3]);
  });
});