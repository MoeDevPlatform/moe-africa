import { describe, expect, test } from "bun:test";
import { formatMetric, PRODUCT_METRICS, visibleMetricDefs, supportedMetricDefs, metricVisibilityDelta, parseMetricVisibility } from "../src/lib/performanceMetrics";
import { productPerformanceDetail, performanceRevenueEntries } from "../src/lib/productPerformanceDetail";

describe("performance metrics", () => {
  test("missing data is shown as unavailable, a real zero stays zero", () => {
    expect(formatMetric(null, "number")).toBe("—");
    expect(formatMetric(undefined, "currency")).toBe("—");
    expect(formatMetric(0, "number")).toBe("0");
    expect(formatMetric(0, "currency")).toBe("₦0");
  });
  test("artisans only see metrics the server marked visible", () => {
    expect(visibleMetricDefs(PRODUCT_METRICS, undefined)).toEqual([]);
    expect(visibleMetricDefs(PRODUCT_METRICS, ["orders", "views", "unknown"]).map((m) => m.key)).toEqual(["views", "orders"]);
    expect(visibleMetricDefs(PRODUCT_METRICS, ["views"]).some((m) => m.key === "revenue")).toBe(false);
  });
  test("only known metrics with boolean server states become supported controls", () => {
    expect(supportedMetricDefs({ uniqueViews: true, reviewCount: false, unknown: true }).map(def => def.key)).toEqual(["uniqueViews", "reviewCount"]);
  });
  test("only changed supported fields are submitted and sensitive defaults are preserved", () => {
    expect(metricVisibilityDelta({ views: true, revenue: false, disputes: false }, { views: false, revenue: false, disputes: false, unknown: true, orders: true })).toEqual({ views: false });
  });
  test("server booleans remain authoritative including revenue and disputes", () => {
    expect(parseMetricVisibility({ metrics: { revenue: true, disputes: false, views: true } }).metrics).toEqual({ revenue: true, disputes: false, views: true });
    expect(() => parseMetricVisibility({ success: true })).toThrow();
  });
  test("detail null metrics never fall back to a list value or an estimated zero", () => {
    const report = productPerformanceDetail({ product: { id: 1, name: "Isolated product" }, metrics: { views: null, orders: 0 } });
    expect(report.metrics.views).toBeNull();
    expect(report.metrics.orders).toBe(0);
    expect(report.metrics.disputes).toBeUndefined();
  });
  test("separate product reports retain their own identities without merging", () => {
    const first = productPerformanceDetail({ product: { id: 1 }, metrics: { views: 15 } });
    const second = productPerformanceDetail({ product: { id: 2 }, metrics: { views: 8 } });
    expect(first.product.id).toBe(1); expect(second.product.id).toBe(2);
    expect(second.metrics.views).toBe(8);
  });
  test("multi-currency revenue stays separated and absent values remain null", () => {
    expect(performanceRevenueEntries({ NGN: 10000, USD: 12, GBP: null })).toEqual([{ currency: "NGN", amount: 10000 }, { currency: "USD", amount: 12 }, { currency: "GBP", amount: null }]);
    expect(performanceRevenueEntries(undefined)).toEqual([]);
  });
  test("uploaded analytics contract maps identity, image, currency and schedule from metrics", () => {
    const report = productPerformanceDetail({ metrics: { id: 101, name: "Ankara dress", imageUrl: "/placeholder.svg", providerId: 9, artisanName: "Studio", views: 51, revenueByCurrency: { NGN: 10000 }, reviewSchedule: { lastReviewedAt: "2026-11-20", nextReviewAt: "2026-12-20", status: "scheduled" } }, trend: [] });
    expect(report.product.id).toBe(101);
    expect(report.product.imageUrl).toBe("/placeholder.svg");
    expect(report.product.artisanName).toBe("Studio");
    expect(report.revenueByCurrency).toEqual({ NGN: 10000 });
    expect(report.reviewSchedule.lastReviewedAt).toBe("2026-11-20");
  });
  test("metric catalogue descriptions returned by GET are retained without adding settings", () => {
    expect(parseMetricVisibility({ metrics: { views: true }, catalogue: { views: "Total product detail views" } })).toEqual({ metrics: { views: true }, catalogue: { views: "Total product detail views" } });
  });
});
