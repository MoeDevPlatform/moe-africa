/**
 * Performance metric catalogue. Labels and formats only — which metrics an
 * artisan may see always comes from the server (visibleMetrics), never from here.
 */
export type MetricFormat = "number" | "currency" | "percent" | "rating" | "date" | "text";
export type MetricGroup = "Engagement" | "Sales" | "Quality" | "Catalogue";

export interface MetricDef { key: string; label: string; format: MetricFormat; group: MetricGroup; sensitive?: boolean }

export const PRODUCT_METRICS: MetricDef[] = [
  { key: "views", label: "Product views", format: "number", group: "Engagement" },
  { key: "uniqueViews", label: "Unique views", format: "number", group: "Engagement" },
  { key: "orders", label: "Orders", format: "number", group: "Sales" },
  { key: "completedOrders", label: "Completed orders", format: "number", group: "Sales" },
  { key: "cancelledOrders", label: "Cancelled orders", format: "number", group: "Sales" },
  { key: "conversionRate", label: "Conversion rate", format: "percent", group: "Sales" },
  { key: "revenue", label: "Revenue", format: "currency", group: "Sales", sensitive: true },
  { key: "lastOrderAt", label: "Last order", format: "date", group: "Sales" },
  { key: "averageRating", label: "Average rating", format: "rating", group: "Quality" },
  { key: "reviewCount", label: "Approved reviews", format: "number", group: "Quality" },
  { key: "disputes", label: "Disputes", format: "number", group: "Quality", sensitive: true },
  { key: "availability", label: "Availability", format: "text", group: "Catalogue" },
  { key: "nextReviewAt", label: "Next availability check", format: "date", group: "Catalogue" },
];

/** Intersect labels with the actual GET catalogue; never manufacture settings. */
export function supportedMetricDefs(metrics: Record<string, boolean>): MetricDef[] {
  return PRODUCT_METRICS.filter(def => typeof metrics[def.key] === "boolean");
}

export function metricVisibilityDelta(saved: Record<string, boolean>, draft: Record<string, boolean>): Record<string, boolean> {
  return Object.fromEntries(supportedMetricDefs(saved)
    .filter(def => typeof draft[def.key] === "boolean" && draft[def.key] !== saved[def.key])
    .map(def => [def.key, draft[def.key]]));
}

export function parseMetricVisibility(value: unknown): { metrics: Record<string, boolean>; catalogue?: Record<string, string> } {
  if (!value || typeof value !== "object" || !("metrics" in value) || !value.metrics || typeof value.metrics !== "object" || Array.isArray(value.metrics)) {
    throw new Error("The server returned an invalid metric settings response.");
  }
  const metrics = Object.fromEntries(Object.entries(value.metrics).filter(([, enabled]) => typeof enabled === "boolean")) as Record<string, boolean>;
  const catalogue = "catalogue" in value && value.catalogue && typeof value.catalogue === "object" && !Array.isArray(value.catalogue)
    ? Object.fromEntries(Object.entries(value.catalogue).filter(([, label]) => typeof label === "string")) as Record<string, string>
    : undefined;
  return { metrics, ...(catalogue ? { catalogue } : {}) };
}

/** Value is null/undefined when the server has no data — distinct from a real 0. */
export function formatMetric(value: unknown, format: MetricFormat): string {
  if (value === null || value === undefined || value === "") return "—";
  switch (format) {
    case "currency": return typeof value === "number" ? `₦${value.toLocaleString("en-NG", { maximumFractionDigits: 0 })}` : "—";
    case "percent": return typeof value === "number" ? `${(value <= 1 ? value * 100 : value).toFixed(1)}%` : "—";
    case "rating": return typeof value === "number" ? `${value.toFixed(1)} ★` : "—";
    case "date": {
      const d = new Date(String(value));
      return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    }
    case "number": return typeof value === "number" ? value.toLocaleString() : "—";
    default: return String(value).replace(/_/g, " ");
  }
}

/** Keep only metrics the server marked visible, in catalogue order; unknown keys are ignored. */
export function visibleMetricDefs(catalogue: MetricDef[], visibleKeys: string[] | null | undefined): MetricDef[] {
  if (!Array.isArray(visibleKeys)) return [];
  const allowed = new Set(visibleKeys);
  return catalogue.filter((m) => allowed.has(m.key));
}

export const DATE_RANGES = [
  { value: "7d", label: "Last 7 days", days: 7 },
  { value: "30d", label: "Last 30 days", days: 30 },
  { value: "90d", label: "Last 90 days", days: 90 },
  { value: "365d", label: "Last 12 months", days: 365 },
] as const;

export function rangeToDates(range: string, now = new Date()) {
  const days = DATE_RANGES.find((r) => r.value === range)?.days ?? 30;
  const from = new Date(now.getTime() - days * 86_400_000);
  return { from: from.toISOString().slice(0, 10), to: now.toISOString().slice(0, 10) };
}
