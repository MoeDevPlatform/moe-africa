export interface ProductPerformanceDetail {
  product: Record<string, unknown>;
  metrics: Record<string, unknown>;
  reviewSchedule: Record<string, unknown>;
  revenueByCurrency: unknown;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** Preserve explicit null/zero; never substitute list-row values into a report. */
export function productPerformanceDetail(response: unknown): ProductPerformanceDetail {
  const root = record(response);
  const metrics = "metrics" in root ? record(root.metrics) : root;
  // The analytics service places identity and all measured values inside metrics.
  const product = "product" in root ? record(root.product) : metrics;
  return {
    product,
    metrics,
    reviewSchedule: record(root.reviewSchedule ?? product.reviewSchedule),
    revenueByCurrency: root.revenueByCurrency ?? metrics.revenueByCurrency,
  };
}

export function performanceRevenueEntries(value: unknown): Array<{ currency: string; amount: number | null }> {
  if (Array.isArray(value)) {
    return value.flatMap(item => {
      const row = record(item);
      return typeof row.currency === "string" ? [{ currency: row.currency, amount: typeof row.amount === "number" ? row.amount : null }] : [];
    });
  }
  return Object.entries(record(value)).map(([currency, amount]) => ({ currency, amount: typeof amount === "number" ? amount : null }));
}