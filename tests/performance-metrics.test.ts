import { describe, expect, test } from "bun:test";
import { formatMetric, PRODUCT_METRICS, visibleMetricDefs } from "../src/lib/performanceMetrics";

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
});
