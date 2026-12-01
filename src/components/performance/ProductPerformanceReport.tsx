import { formatMetric, type MetricDef } from "@/lib/performanceMetrics";
import { performanceRevenueEntries, productPerformanceDetail } from "@/lib/productPerformanceDetail";
import type { PerformanceDetailResponse } from "@/lib/performanceApi";

const METRICS: MetricDef[] = [
  { key: "views", label: "Product views", format: "number", group: "Engagement" },
  { key: "uniqueViews", label: "Unique views", format: "number", group: "Engagement" },
  { key: "orders", label: "Total orders", format: "number", group: "Sales" },
  { key: "completedOrders", label: "Completed orders", format: "number", group: "Sales" },
  { key: "cancelledOrders", label: "Cancelled orders", format: "number", group: "Sales" },
  { key: "disputes", label: "Disputes", format: "number", group: "Quality" },
  { key: "averageRating", label: "Approved rating", format: "rating", group: "Quality" },
  { key: "reviewCount", label: "Approved reviews", format: "number", group: "Quality" },
  { key: "conversionRate", label: "Conversion rate", format: "percent", group: "Sales" },
  { key: "lastOrderAt", label: "Last order", format: "date", group: "Sales" },
];

export default function ProductPerformanceReport({ response }: { response: PerformanceDetailResponse }) {
  const report = productPerformanceDetail(response);
  const product = report.product;
  const revenues = performanceRevenueEntries(report.revenueByCurrency);
  const image = typeof product.image === "string" ? product.image : typeof product.imageUrl === "string" ? product.imageUrl : undefined;
  return (
    <div className="mt-5 space-y-6" data-testid="product-performance-report">
      <section className="flex items-start gap-4">
        {image && <img src={image} alt={String(product.name ?? "Product")} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = "/placeholder.svg"; }} className="h-24 w-24 shrink-0 rounded-md border bg-muted object-contain" />}
        <div className="min-w-0">
          <h3 className="font-display text-lg font-semibold break-words">{formatMetric(product.name, "text")}</h3>
          <p className="text-sm text-muted-foreground">{formatMetric(product.artisanName, "text")}</p>
          <p className="text-xs text-muted-foreground">Artisan #{formatMetric(product.providerId, "number")}</p>
          <p className="text-sm text-muted-foreground">{formatMetric(product.category, "text")}</p>
        </div>
      </section>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        {[["Status", product.status], ["Created", formatMetric(product.createdAt, "date")], ["Updated", formatMetric(product.updatedAt, "date")]].map(([label, value]) => (
          <div key={String(label)} className="border-b pb-2"><dt className="text-xs text-muted-foreground">{String(label)}</dt><dd className="break-words font-medium">{formatMetric(value, "text")}</dd></div>
        ))}
      </dl>
      <section>
        <h3 className="mb-3 text-sm font-semibold">Performance summary</h3>
        <dl className="grid grid-cols-2 gap-3">
          {METRICS.map(metric => <div key={metric.key} className="min-w-0 border-b pb-3"><dt className="text-xs text-muted-foreground">{metric.label}</dt><dd className="mt-1 font-semibold tabular-nums">{formatMetric(report.metrics[metric.key], metric.format)}</dd></div>)}
        </dl>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-semibold">Revenue by currency</h3>
        {revenues.length ? <dl className="space-y-2">{revenues.map(({ currency, amount }) => <div key={currency} className="flex justify-between gap-3 border-b pb-2 text-sm"><dt>{currency}</dt><dd className="font-semibold tabular-nums">{amount === null ? "—" : amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</dd></div>)}</dl> : <p className="text-sm text-muted-foreground">No revenue data recorded.</p>}
      </section>
      <section>
        <h3 className="mb-3 text-sm font-semibold">Availability checks</h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          {[
            { label: "Availability", value: report.metrics.availability ?? (typeof product.stockCount === "number" ? (product.stockCount > 0 ? "available" : "out_of_stock") : null), format: "text" as const },
            { label: "Check status", value: report.reviewSchedule.status, format: "text" as const },
            { label: "Last availability check", value: report.reviewSchedule.lastReviewedAt ?? product.lastReviewAt, format: "date" as const },
            { label: "Next availability check", value: report.reviewSchedule.nextReviewAt ?? report.metrics.nextReviewAt ?? product.nextReviewAt, format: "date" as const },
          ].map(field => <div key={field.label} className="border-b pb-2"><dt className="text-xs text-muted-foreground">{field.label}</dt><dd className="mt-1 break-words font-medium">{formatMetric(field.value, field.format)}</dd></div>)}
        </dl>
      </section>
    </div>
  );
}